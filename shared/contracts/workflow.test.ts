import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canPublishContent,
  canTransitionContentStatus,
  hasStudioPermission,
  isVisibleToViewer,
} from './workflow';

test('content workflow enforces valid lifecycle state transitions', () => {
  assert.equal(canTransitionContentStatus('draft', 'uploading'), true);
  assert.equal(canTransitionContentStatus('uploading', 'processing'), true);
  assert.equal(canTransitionContentStatus('processing', 'ready'), true);
  assert.equal(canTransitionContentStatus('ready', 'published'), true);
  assert.equal(canTransitionContentStatus('published', 'unpublished'), true);
  assert.equal(canTransitionContentStatus('unpublished', 'archived'), true);
  // Cannot jump directly from draft or processing to published
  assert.equal(canTransitionContentStatus('draft', 'published'), false);
  assert.equal(canTransitionContentStatus('processing', 'published'), false);
  assert.equal(canTransitionContentStatus('failed', 'published'), false);
});

test('cannot publish content until media processing is ready and playback config is valid', () => {
  const blockedProcessing = canPublishContent({
    status: 'ready',
    processingStatus: 'processing',
    hasValidPlaybackConfig: true,
  });
  assert.equal(blockedProcessing.allowed, false);
  assert.ok(blockedProcessing.reasons.some((r) => r.includes('ready')));

  const blockedPlayback = canPublishContent({
    status: 'ready',
    processingStatus: 'ready',
    hasValidPlaybackConfig: false,
  });
  assert.equal(blockedPlayback.allowed, false);

  const valid = canPublishContent({
    status: 'ready',
    processingStatus: 'ready',
    hasValidPlaybackConfig: true,
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.reasons.length, 0);
});

test('Viewer visibility strictly requires published, ready, and non-deleted content', () => {
  assert.equal(isVisibleToViewer({ status: 'published', processingStatus: 'ready' }), true);
  assert.equal(isVisibleToViewer({ status: 'published', processingStatus: 'processing' }), false);
  assert.equal(isVisibleToViewer({ status: 'unpublished', processingStatus: 'ready' }), false);
  assert.equal(isVisibleToViewer({ status: 'draft', processingStatus: 'ready' }), false);
  assert.equal(isVisibleToViewer({ status: 'archived', processingStatus: 'ready' }), false);
  assert.equal(isVisibleToViewer({ status: 'published', processingStatus: 'ready', isDeleted: true }), false);
});

test('Studio RBAC strictly denies Viewer write/publish capabilities', () => {
  assert.equal(hasStudioPermission('viewer', 'upload'), false);
  assert.equal(hasStudioPermission('viewer', 'edit_metadata'), false);
  assert.equal(hasStudioPermission('viewer', 'publish'), false);
  assert.equal(hasStudioPermission('viewer', 'delete'), false);
  assert.equal(hasStudioPermission('viewer', 'manage_roles'), false);

  assert.equal(hasStudioPermission('studio_uploader', 'upload'), true);
  assert.equal(hasStudioPermission('studio_uploader', 'publish'), false);

  assert.equal(hasStudioPermission('studio_editor', 'publish'), true);
  assert.equal(hasStudioPermission('studio_editor', 'delete'), false);

  assert.equal(hasStudioPermission('studio_admin', 'delete'), true);
  assert.equal(hasStudioPermission('studio_admin', 'manage_roles'), true);
});
