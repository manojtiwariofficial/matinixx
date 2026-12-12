import type { NextFunction, Response } from 'express';
import type {
  PlatformNotificationType,
  ReportExportFormat,
  ReportPeriodType,
} from '../../shared/contracts';
import { notificationService } from '../services/notificationService';
import {
  payoutWebhookService,
  verifyPayoutWebhookSignature,
  type PayoutWebhookPayload,
} from '../services/payoutWebhookService';
import { platformModulesService } from '../services/platformModulesService';
import {
  exportAdminReportCsv,
  exportAdminReportPdfBuffer,
  reportingService,
  resolveReportDateRange,
} from '../services/reportingService';
import { AppHttpError, type AuthenticatedRequest } from '../types/express';

const ADMIN_BROADCAST_ALLOWED_TYPES: ReadonlySet<PlatformNotificationType> = new Set([
  'new_content',
  'new_episode',
  'policy_changes',
  'account_verification',
]);

function respondOk<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({
    success: true,
    data,
    meta: {
      dataSource: 'firestore_studio',
      timestamp: new Date().toISOString(),
    },
  });
}

export const analyticsNotificationController = {
  getViewerAnalytics(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const uid = req.actor!.uid;
      const analytics = reportingService.buildViewerAnalytics(uid);
      respondOk(res, analytics);
    } catch (err) {
      next(err);
    }
  },

  getAdminAnalyticsReport(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const period = (String(req.query.period || 'monthly') as ReportPeriodType);
      const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
      const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;
      const range = resolveReportDateRange({ period, startDate, endDate });
      const report = reportingService.buildAdminAnalyticsReport(range);
      respondOk(res, report);
    } catch (err) {
      next(err);
    }
  },

  exportAdminReport(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const period = (String(req.query.period || 'monthly') as ReportPeriodType);
      const format = (String(req.query.format || 'csv') as ReportExportFormat);
      const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
      const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;

      if (format !== 'csv' && format !== 'excel_csv' && format !== 'pdf') {
        throw new AppHttpError(
          400,
          'VALIDATION_ERROR',
          'Unsupported export format. Supported formats: csv, excel_csv, pdf.'
        );
      }

      const range = resolveReportDateRange({ period, startDate, endDate });
      const report = reportingService.buildAdminAnalyticsReport(range);
      const safeFileBase = `matinixx-report-${range.period}-${range.startDate}_to_${range.endDate}`;

      platformModulesService.logAudit({
        actorUid: req.actor!.uid,
        actorEmail: req.actor!.email || req.actor!.uid,
        actorRole: req.actor!.role,
        action: 'admin_report_exported',
        resourceType: 'analytics_report',
        resourceId: safeFileBase,
        summary: `Exported ${format.toUpperCase()} analytics report for ${range.label}.`,
      });

      if (format === 'pdf') {
        const pdfBuffer = exportAdminReportPdfBuffer(report);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${safeFileBase}.pdf"`);
        res.status(200).send(pdfBuffer);
        return;
      }

      const csv = exportAdminReportCsv(report, { excelCompatible: format === 'excel_csv' });
      res.setHeader(
        'Content-Type',
        format === 'excel_csv'
          ? 'application/vnd.ms-excel; charset=utf-8'
          : 'text/csv; charset=utf-8'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeFileBase}${format === 'excel_csv' ? '-excel' : ''}.csv"`
      );
      res.status(200).send(csv);
    } catch (err) {
      next(err);
    }
  },

  getNotificationsFeed(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const uid = req.actor?.uid || null;
      const items = notificationService.listForUser(uid, 100);
      const unreadCount = items.filter((n) => !n.isRead).length;
      respondOk(res, {
        notifications: items,
        unreadCount,
        truthfulnessNotice:
          'Payout completion alerts are strictly emitted only after verified payment provider confirmation.',
      });
    } catch (err) {
      next(err);
    }
  },

  markNotificationRead(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const id = String(req.params.id || '').trim();
      const updated = notificationService.markRead(id, req.actor!.uid);
      if (!updated) {
        throw new AppHttpError(404, 'NOT_FOUND', 'Notification not found.');
      }
      respondOk(res, { notification: updated });
    } catch (err) {
      next(err);
    }
  },

  markAllNotificationsRead(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const updatedCount = notificationService.markAllRead(req.actor!.uid);
      respondOk(res, { updatedCount });
    } catch (err) {
      next(err);
    }
  },

  async broadcastNotification(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const type = String(body.type || '').trim() as PlatformNotificationType;
      if (!ADMIN_BROADCAST_ALLOWED_TYPES.has(type)) {
        throw new AppHttpError(
          400,
          'VALIDATION_ERROR',
          'Admin announcements only allow new_content, new_episode, policy_changes, or account_verification. Payout/reward alerts are strictly system-generated.'
        );
      }

      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      const targetUserId =
        typeof body.targetUserId === 'string' && body.targetUserId.trim()
          ? body.targetUserId.trim().slice(0, 128)
          : null;
      const actionUrl = typeof body.actionUrl === 'string' ? body.actionUrl.trim() : undefined;

      const notification = await notificationService.emitNotification({
        userId: targetUserId,
        type,
        title,
        message,
        actionUrl,
        isSandbox: false,
      });

      platformModulesService.logAudit({
        actorUid: req.actor!.uid,
        actorEmail: req.actor!.email || req.actor!.uid,
        actorRole: req.actor!.role,
        action: 'notification_broadcast_sent',
        resourceType: 'notification',
        resourceId: notification.id,
        summary: `Sent ${type} notification "${notification.title}" (${targetUserId ? `user ${targetUserId}` : 'all viewers'}).`,
      });

      respondOk(res, { notification }, 201);
    } catch (err) {
      next(err);
    }
  },

  async handlePayoutWebhook(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const rawBody = req.rawBody ?? JSON.stringify(req.body || {});
      verifyPayoutWebhookSignature({
        rawBody,
        signatureHeader: req.header('x-matinixx-payout-signature') || req.header('x-razorpay-signature'),
        timestampHeader: req.header('x-matinixx-payout-timestamp'),
      });

      const body = (req.body || {}) as Partial<PayoutWebhookPayload>;
      if (!body.eventId || !body.eventType || !body.withdrawalRequestId) {
        throw new AppHttpError(
          400,
          'VALIDATION_ERROR',
          'Payout webhook requires eventId, eventType, and withdrawalRequestId.'
        );
      }

      const result = await payoutWebhookService.processVerifiedWebhook({
        eventId: String(body.eventId),
        eventType: body.eventType,
        withdrawalRequestId: String(body.withdrawalRequestId),
        providerReference: String(body.providerReference || ''),
        timestampSeconds: Number(body.timestampSeconds || Math.floor(Date.now() / 1000)),
        reason: typeof body.reason === 'string' ? body.reason : undefined,
      });

      respondOk(res, result);
    } catch (err) {
      next(err);
    }
  },
};
