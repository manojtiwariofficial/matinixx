/**
 * MATINIXX Content Publishing Workflow & Visibility Rules
 * Shared between MATINIXX VIEWER and MATINIXX STUDIO.
 *
 * Publishing Lifecycle:
 *   draft -> uploading -> processing -> ready -> published -> unpublished -> archived
 *                                  \-> failed -> uploading / draft
 */

import type { VideoProcessingStatus } from './media';

export type ContentStatus =
  | 'draft'
  | 'uploading'
  | 'processing'
  | 'ready'
  | 'published'
  | 'unpublished'
  | 'archived'
  | 'failed';

export type UserRole =
  | 'viewer'
  | 'content_manager'
  | 'advertiser'
  | 'strategic_partner'
  | 'finance_manager'
  | 'finance_admin'
  | 'ad_manager'
  | 'reward_manager'
  | 'payout_manager'
  | 'support_manager'
  | 'auditor'
  | 'super_admin'
  | 'studio_admin'
  | 'studio_editor'
  | 'studio_uploader';

export type PlatformAction =
  | 'upload'
  | 'edit_metadata'
  | 'publish'
  | 'delete'
  | 'manage_roles'
  | 'manage_rewards'
  | 'approve_withdrawals'
  | 'reconcile_payouts'
  | 'manage_advertisers'
  | 'manage_campaigns'
  | 'manage_partners'
  | 'manage_equity'
  | 'manage_support'
  | 'view_audit_logs'
  | 'view_admin_erp';

export const ALLOWED_STATUS_TRANSITIONS: Record<ContentStatus, readonly ContentStatus[]> = {
  draft: ['uploading', 'ready', 'archived'],
  uploading: ['processing', 'failed', 'draft'],
  processing: ['ready', 'failed'],
  ready: ['published', 'draft', 'archived'],
  published: ['unpublished', 'archived'],
  unpublished: ['published', 'draft', 'archived'],
  archived: ['draft'],
  failed: ['draft', 'uploading', 'archived'],
};

export interface PublishReadinessInput {
  status: ContentStatus;
  processingStatus: VideoProcessingStatus;
  hasValidPlaybackConfig: boolean;
  isDeleted?: boolean;
}

export interface PublishValidationResult {
  allowed: boolean;
  reasons: string[];
}

/**
 * Checks whether a status transition is allowed by the shared MATINIXX workflow.
 */
export function canTransitionContentStatus(from: ContentStatus, to: ContentStatus): boolean {
  if (from === to) return true;
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}

/**
 * Enforces that content CANNOT be published until video processing succeeded
 * and playback configuration is valid.
 */
export function canPublishContent(input: PublishReadinessInput): PublishValidationResult {
  const reasons: string[] = [];

  if (input.isDeleted) {
    reasons.push('Deleted content cannot be published.');
  }
  if (input.processingStatus !== 'ready') {
    reasons.push(`Media processing must be "ready" before publishing (current: "${input.processingStatus}").`);
  }
  if (!input.hasValidPlaybackConfig) {
    reasons.push('Playback configuration (video provider ID and HLS playlist path) is incomplete.');
  }
  if (input.status !== 'ready' && input.status !== 'unpublished' && input.status !== 'published') {
    reasons.push(`Content in "${input.status}" state cannot transition directly to "published".`);
  }

  return {
    allowed: reasons.length === 0,
    reasons,
  };
}

/**
 * Single source of truth for Viewer visibility:
 * Only published, media-ready, non-deleted content may appear in Viewer browsing or search.
 */
export function isVisibleToViewer(item: {
  status: ContentStatus;
  processingStatus?: VideoProcessingStatus;
  isDeleted?: boolean;
}): boolean {
  if (item.isDeleted) return false;
  if (item.status !== 'published') return false;
  if (item.processingStatus && item.processingStatus !== 'ready') return false;
  return true;
}

/**
 * Unified 7-role RBAC permission matrix (backward compatible with legacy Studio roles).
 */
export function hasPlatformPermission(role: UserRole, action: PlatformAction): boolean {
  if (role === 'super_admin' || role === 'studio_admin') {
    return true;
  }

  switch (role) {
    case 'content_manager':
    case 'studio_editor':
      return action === 'upload' || action === 'edit_metadata' || action === 'publish';
    case 'studio_uploader':
      return action === 'upload';
    case 'finance_manager':
      return (
        action === 'manage_rewards' ||
        action === 'approve_withdrawals' ||
        action === 'reconcile_payouts' ||
        action === 'manage_equity' ||
        action === 'view_audit_logs' ||
        action === 'view_admin_erp'
      );
    case 'support_manager':
      return action === 'manage_support' || action === 'view_admin_erp';
    case 'advertiser':
      return action === 'manage_campaigns';
    case 'strategic_partner':
      return false;
    case 'viewer':
    default:
      return false;
  }
}

/**
 * Studio RBAC permission helper (backward compatible).
 */
export function hasStudioPermission(
  role: UserRole,
  action: 'upload' | 'edit_metadata' | 'publish' | 'delete' | 'manage_roles'
): boolean {
  return hasPlatformPermission(role, action);
}
