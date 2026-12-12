import crypto from 'node:crypto';
import type {
  EligibleWatchMinuteRecord,
  FraudAlertRecord,
  PlaybackEventRecord,
  PlaybackEventType,
  WatchSessionRecord,
} from '../../shared/contracts';
import { getFirestoreAdmin } from '../config/firebaseAdmin';
import { AppHttpError } from '../types/express';

const MAX_HEARTBEAT_DELTA_SECONDS = 35; // 15-30s expected cadence with 5s jitter tolerance
const MIN_HEARTBEAT_INTERVAL_SECONDS = 5;

const sessionsStore = new Map<string, WatchSessionRecord>();
const eventsStore = new Map<string, PlaybackEventRecord>();
const dedupeKeys = new Set<string>();
const eligibleMinutesStore = new Map<string, EligibleWatchMinuteRecord>();
const fraudAlertsStore: FraudAlertRecord[] = [];

export function getMonthKey(date = new Date()): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export interface HeartbeatValidationInput {
  eventType: PlaybackEventType;
  previousPositionSeconds: number;
  currentPositionSeconds: number;
  wallClockDeltaSeconds: number;
  isForeground: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  wasForeground: boolean;
  wasBuffering: boolean;
}

export interface HeartbeatValidationResult {
  acceptedSeconds: number;
  rejectedSeconds: number;
  rejectionReason?: string;
  fraudFlag?: string;
}

/**
 * Pure server-side verified watch-time evaluator.
 * Strictly excludes:
 *  - paused intervals
 *  - buffering intervals
 *  - backgrounded/hidden tab intervals
 *  - seek jumps / fast-forward skipping
 *  - tampered deltas exceeding server wall-clock elapsed time
 */
export function evaluatePlaybackDelta(input: HeartbeatValidationInput): HeartbeatValidationResult {
  const positionDelta = Math.max(0, Math.floor(input.currentPositionSeconds - input.previousPositionSeconds));
  const wallDelta = Math.max(0, Math.floor(input.wallClockDeltaSeconds));

  if (input.eventType === 'start' || input.eventType === 'resume' || input.eventType === 'foreground' || input.eventType === 'buffer_end') {
    return { acceptedSeconds: 0, rejectedSeconds: 0 };
  }

  if (input.eventType === 'seek') {
    return {
      acceptedSeconds: 0,
      rejectedSeconds: positionDelta,
      rejectionReason: 'Seek/skip intervals are excluded from eligible watch time.',
    };
  }

  if (!input.isForeground || !input.wasForeground || input.eventType === 'background') {
    return {
      acceptedSeconds: 0,
      rejectedSeconds: Math.max(positionDelta, wallDelta),
      rejectionReason: 'Background playback is excluded from eligible watch time.',
    };
  }

  if (input.isBuffering || input.wasBuffering || input.eventType === 'buffer_start') {
    return {
      acceptedSeconds: 0,
      rejectedSeconds: wallDelta,
      rejectionReason: 'Buffering time is excluded from eligible watch time.',
    };
  }

  if (!input.isPlaying && input.eventType !== 'pause' && input.eventType !== 'end') {
    return {
      acceptedSeconds: 0,
      rejectedSeconds: wallDelta,
      rejectionReason: 'Paused playback is excluded from eligible watch time.',
    };
  }

  if (wallDelta < MIN_HEARTBEAT_INTERVAL_SECONDS && input.eventType === 'heartbeat') {
    return {
      acceptedSeconds: 0,
      rejectedSeconds: positionDelta,
      rejectionReason: 'Heartbeat interval too frequent; ignored for anti-abuse protection.',
      fraudFlag: 'duplicate_heartbeats',
    };
  }

  // Detect seek jump / speed tampering: playback advanced significantly faster than real wall clock
  const maxAllowedProgression = Math.min(MAX_HEARTBEAT_DELTA_SECONDS, Math.ceil(wallDelta * 1.5) + 3);
  if (positionDelta > maxAllowedProgression) {
    return {
      acceptedSeconds: 0,
      rejectedSeconds: positionDelta,
      rejectionReason: 'Playback jump exceeded verified wall-clock elapsed time (skip excluded).',
      fraudFlag: 'seek_abuse',
    };
  }

  if (positionDelta <= 0) {
    return {
      acceptedSeconds: 0,
      rejectedSeconds: 0,
      rejectionReason: 'No forward video playback progression detected.',
    };
  }

  const acceptedSeconds = Math.min(positionDelta, wallDelta + 2, MAX_HEARTBEAT_DELTA_SECONDS);
  return {
    acceptedSeconds,
    rejectedSeconds: Math.max(0, positionDelta - acceptedSeconds),
  };
}

function recordFraudAlert(alert: Omit<FraudAlertRecord, 'id' | 'createdAt' | 'status'>): void {
  const entry: FraudAlertRecord = {
    ...alert,
    id: `frd_${crypto.randomBytes(6).toString('hex')}`,
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  fraudAlertsStore.unshift(entry);
  if (fraudAlertsStore.length > 250) fraudAlertsStore.pop();
  const db = getFirestoreAdmin();
  if (db) {
    db.collection('fraud_alerts').doc(entry.id).set(entry).catch(() => {});
  }
}

export const playbackTrackingService = {
  async startSession(input: {
    userId: string;
    profileId: string;
    contentId: string;
    episodeId?: string;
    contentType: string;
    deviceId?: string;
    initialPositionSeconds?: number;
    durationSeconds?: number;
    now?: Date;
  }): Promise<WatchSessionRecord> {
    const nowDate = input.now ?? new Date();
    const nowIso = nowDate.toISOString();
    const monthKey = getMonthKey(nowDate);
    const deviceId = (input.deviceId || 'web_browser').slice(0, 80);

    // Concurrent playback abuse prevention: flag & close active sessions on another device
    const fraudFlags: string[] = [];
    for (const existing of sessionsStore.values()) {
      if (existing.userId === input.userId && existing.status === 'active') {
        const lastMs = Date.parse(existing.lastEventAt);
        const ageSec = (nowDate.getTime() - lastMs) / 1000;
        if (ageSec < 90 && existing.deviceId !== deviceId) {
          existing.status = 'flagged';
          existing.endedAt = nowIso;
          existing.fraudFlags.push('concurrent_sessions');
          fraudFlags.push('concurrent_sessions');
          recordFraudAlert({
            userId: input.userId,
            category: 'concurrent_sessions',
            severity: 'high',
            summary: `Concurrent playback detected across devices (${existing.deviceId} and ${deviceId}); prior session terminated.`,
            sessionId: existing.id,
          });
        } else {
          existing.status = 'ended';
          existing.endedAt = nowIso;
        }
      }
    }

    const session: WatchSessionRecord = {
      id: `ws_${crypto.randomBytes(10).toString('hex')}`,
      userId: input.userId,
      profileId: input.profileId,
      contentId: input.contentId,
      episodeId: input.episodeId,
      contentType: input.contentType,
      deviceId,
      status: 'active',
      startedAt: nowIso,
      lastEventAt: nowIso,
      lastPositionSeconds: Math.max(0, Math.floor(input.initialPositionSeconds ?? 0)),
      durationSeconds: Math.max(1, Math.floor(input.durationSeconds ?? 1800)),
      eligibleSecondsAccrued: 0,
      rejectedSeconds: 0,
      isForeground: true,
      isBuffering: false,
      heartbeatCount: 0,
      fraudFlags,
      monthKey,
    };

    sessionsStore.set(session.id, session);

    const db = getFirestoreAdmin();
    if (db) {
      await db.collection('watch_sessions').doc(session.id).set(session).catch(() => {});
    }

    return session;
  },

  async recordEvent(input: {
    sessionId: string;
    userId: string;
    eventType: PlaybackEventType;
    clientEventId: string;
    positionSeconds: number;
    durationSeconds?: number;
    isForeground: boolean;
    isPlaying: boolean;
    isBuffering: boolean;
    now?: Date;
  }): Promise<{
    duplicate: boolean;
    session: WatchSessionRecord;
    event?: PlaybackEventRecord;
    eligibleMonthSummary: EligibleWatchMinuteRecord;
  }> {
    const session = sessionsStore.get(input.sessionId);
    if (!session) {
      throw new AppHttpError(404, 'NOT_FOUND', 'Playback tracking session not found.');
    }
    if (session.userId !== input.userId) {
      throw new AppHttpError(403, 'FORBIDDEN', 'You cannot submit playback events for another viewer session.');
    }
    if (session.status === 'ended' || session.status === 'flagged') {
      throw new AppHttpError(409, 'VALIDATION_ERROR', `Session is already ${session.status}. Start a new session.`);
    }

    const dedupeKey = `${session.id}:${input.clientEventId}`;
    if (dedupeKeys.has(dedupeKey)) {
      return {
        duplicate: true,
        session,
        eligibleMonthSummary: this.getUserMonthSummary(session.userId, session.monthKey),
      };
    }
    dedupeKeys.add(dedupeKey);

    const nowDate = input.now ?? new Date();
    const nowIso = nowDate.toISOString();
    const wallClockDeltaSeconds = Math.max(0, (nowDate.getTime() - Date.parse(session.lastEventAt)) / 1000);
    const clampedPos = Math.max(0, Math.min(input.durationSeconds || session.durationSeconds || 86_400, input.positionSeconds));

    const evaluation = evaluatePlaybackDelta({
      eventType: input.eventType,
      previousPositionSeconds: session.lastPositionSeconds,
      currentPositionSeconds: clampedPos,
      wallClockDeltaSeconds,
      isForeground: input.isForeground,
      isPlaying: input.isPlaying,
      isBuffering: input.isBuffering,
      wasForeground: session.isForeground,
      wasBuffering: session.isBuffering,
    });

    if (evaluation.fraudFlag) {
      session.fraudFlags.push(evaluation.fraudFlag);
      recordFraudAlert({
        userId: session.userId,
        category: evaluation.fraudFlag === 'seek_abuse' ? 'seek_abuse' : 'duplicate_heartbeats',
        severity: evaluation.fraudFlag === 'seek_abuse' ? 'medium' : 'low',
        summary: `${evaluation.rejectionReason} (session ${session.id})`,
        sessionId: session.id,
      });
    }

    session.eligibleSecondsAccrued += evaluation.acceptedSeconds;
    session.rejectedSeconds += evaluation.rejectedSeconds;
    session.lastPositionSeconds = clampedPos;
    if (input.durationSeconds && input.durationSeconds > 0) {
      session.durationSeconds = Math.floor(input.durationSeconds);
    }
    session.lastEventAt = nowIso;
    session.isForeground = input.isForeground;
    session.isBuffering = input.isBuffering;
    if (input.eventType === 'heartbeat') {
      session.heartbeatCount += 1;
    }
    if (input.eventType === 'pause') {
      session.status = 'paused';
    } else if (input.eventType === 'resume' || input.eventType === 'heartbeat') {
      session.status = 'active';
    } else if (input.eventType === 'end') {
      session.status = 'ended';
      session.endedAt = nowIso;
    }

    const eventRecord: PlaybackEventRecord = {
      id: `pe_${crypto.randomBytes(8).toString('hex')}`,
      sessionId: session.id,
      userId: session.userId,
      contentId: session.contentId,
      eventType: input.eventType,
      clientEventId: input.clientEventId,
      positionSeconds: clampedPos,
      serverTimestamp: nowIso,
      deltaSecondsAccepted: evaluation.acceptedSeconds,
      deltaSecondsRejected: evaluation.rejectedSeconds,
      rejectionReason: evaluation.rejectionReason,
      isForeground: input.isForeground,
      isPlaying: input.isPlaying,
      isBuffering: input.isBuffering,
    };
    eventsStore.set(eventRecord.id, eventRecord);

    // Update monthly eligible watch minutes aggregate
    const summaryId = `${session.monthKey}_${session.userId}`;
    const existingSummary = eligibleMinutesStore.get(summaryId) || {
      id: summaryId,
      userId: session.userId,
      monthKey: session.monthKey,
      eligibleSeconds: 0,
      eligibleMinutes: 0,
      sessionCount: 0,
      flaggedSessionCount: 0,
      updatedAt: nowIso,
    };

    const nextSeconds = existingSummary.eligibleSeconds + evaluation.acceptedSeconds;
    const updatedSummary: EligibleWatchMinuteRecord = {
      ...existingSummary,
      eligibleSeconds: nextSeconds,
      eligibleMinutes: Math.floor(nextSeconds / 60),
      sessionCount: Math.max(1, existingSummary.sessionCount),
      flaggedSessionCount: existingSummary.flaggedSessionCount + (evaluation.fraudFlag ? 1 : 0),
      updatedAt: nowIso,
    };
    eligibleMinutesStore.set(summaryId, updatedSummary);

    const db = getFirestoreAdmin();
    if (db) {
      await Promise.all([
        db.collection('watch_sessions').doc(session.id).set(session, { merge: true }).catch(() => {}),
        db.collection('playback_events').doc(eventRecord.id).set(eventRecord).catch(() => {}),
        db.collection('eligible_watch_minutes').doc(updatedSummary.id).set(updatedSummary, { merge: true }).catch(() => {}),
      ]);
    }

    return {
      duplicate: false,
      session,
      event: eventRecord,
      eligibleMonthSummary: updatedSummary,
    };
  },

  getUserMonthSummary(userId: string, monthKey = getMonthKey()): EligibleWatchMinuteRecord {
    const id = `${monthKey}_${userId}`;
    return (
      eligibleMinutesStore.get(id) || {
        id,
        userId,
        monthKey,
        eligibleSeconds: 0,
        eligibleMinutes: 0,
        sessionCount: 0,
        flaggedSessionCount: 0,
        updatedAt: new Date().toISOString(),
      }
    );
  },

  listMonthEligibleMinutes(monthKey = getMonthKey()): EligibleWatchMinuteRecord[] {
    return Array.from(eligibleMinutesStore.values()).filter((r) => r.monthKey === monthKey);
  },

  getTotalEligibleMinutesForMonth(monthKey = getMonthKey()): number {
    return this.listMonthEligibleMinutes(monthKey).reduce((sum, r) => sum + r.eligibleMinutes, 0);
  },

  listUserSessions(userId: string, limit = 25): WatchSessionRecord[] {
    return Array.from(sessionsStore.values())
      .filter((s) => s.userId === userId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, limit);
  },

  listAllRecentSessions(limit = 50): WatchSessionRecord[] {
    return Array.from(sessionsStore.values())
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, limit);
  },

  listFraudAlerts(): FraudAlertRecord[] {
    return [...fraudAlertsStore];
  },

  updateFraudAlertStatus(id: string, status: FraudAlertRecord['status']): FraudAlertRecord | null {
    const target = fraudAlertsStore.find((f) => f.id === id);
    if (!target) return null;
    target.status = status;
    return target;
  },

  /** Seed synthetic eligible watch minutes strictly for automated tests */
  __seedEligibleMinutesForTest(userId: string, monthKey: string, eligibleMinutes: number): void {
    const id = `${monthKey}_${userId}`;
    eligibleMinutesStore.set(id, {
      id,
      userId,
      monthKey,
      eligibleSeconds: eligibleMinutes * 60,
      eligibleMinutes,
      sessionCount: 1,
      flaggedSessionCount: 0,
      updatedAt: new Date().toISOString(),
    });
  },

  __resetForTests(): void {
    sessionsStore.clear();
    eventsStore.clear();
    dedupeKeys.clear();
    eligibleMinutesStore.clear();
    fraudAlertsStore.length = 0;
  },
};
