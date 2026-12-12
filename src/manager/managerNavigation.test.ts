import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canAccessManagerPath,
  formatManagerRoleLabel,
  getVisibleManagerNavGroups,
  isManagerRole,
  normalizeManagerPath,
  resolveManagerBreadcrumb,
} from './managerNavigation';

test('isManagerRole strictly denies viewers and external advertiser/partner accounts', () => {
  assert.equal(isManagerRole('viewer'), false);
  assert.equal(isManagerRole('advertiser'), false);
  assert.equal(isManagerRole('strategic_partner'), false);

  assert.equal(isManagerRole('super_admin'), true);
  assert.equal(isManagerRole('studio_admin'), true);
  assert.equal(isManagerRole('finance_admin'), true);
  assert.equal(isManagerRole('ad_manager'), true);
  assert.equal(isManagerRole('content_manager'), true);
  assert.equal(isManagerRole('studio_uploader'), true);
  assert.equal(isManagerRole('auditor'), true);
});

test('super_admin receives all 5 management groups (Command Center, Video CMS, Ads, Revenue, ERP)', () => {
  const groups = getVisibleManagerNavGroups('super_admin');
  assert.deepEqual(
    groups.map((g) => g.id),
    ['overview', 'videos', 'ads', 'revenue', 'erp']
  );
  const allPaths = groups.flatMap((g) => g.items.map((i) => i.path));
  assert.ok(allPaths.includes('/videos/movies'));
  assert.ok(allPaths.includes('/ads/campaigns'));
  assert.ok(allPaths.includes('/ads/breaks'));
  assert.ok(allPaths.includes('/revenue/engine'));
  assert.ok(allPaths.includes('/erp/withdrawals'));
  assert.ok(allPaths.includes('/erp/roles'));
});

test('scoped operational roles only receive permitted domains and cannot access RBAC administration', () => {
  assert.equal(canAccessManagerPath('viewer', '/'), false);
  assert.equal(canAccessManagerPath('viewer', '/videos/movies'), false);

  assert.equal(canAccessManagerPath('ad_manager', '/ads/campaigns'), true);
  assert.equal(canAccessManagerPath('ad_manager', '/ads/breaks'), true);
  assert.equal(canAccessManagerPath('ad_manager', '/erp/withdrawals'), false);
  assert.equal(canAccessManagerPath('ad_manager', '/erp/roles'), false);

  assert.equal(canAccessManagerPath('studio_uploader', '/videos/library'), true);
  assert.equal(canAccessManagerPath('studio_uploader', '/revenue/engine'), false);

  assert.equal(canAccessManagerPath('finance_manager', '/revenue/engine'), true);
  assert.equal(canAccessManagerPath('finance_manager', '/erp/withdrawals'), true);
  assert.equal(canAccessManagerPath('finance_manager', '/erp/roles'), false);
});

test('normalizeManagerPath and resolveManagerBreadcrumb resolve nested routes deterministically', () => {
  assert.equal(normalizeManagerPath('/manager'), '/');
  assert.equal(normalizeManagerPath('/manager/videos/movies/'), '/videos/movies');
  assert.equal(normalizeManagerPath('/revenue/engine'), '/revenue/engine');

  const crumb = resolveManagerBreadcrumb('/manager/ads/breaks');
  assert.equal(crumb.groupLabel, 'Ads & Monetization');
  assert.equal(crumb.pageLabel, 'Video Ad Breaks');

  assert.equal(formatManagerRoleLabel('super_admin'), 'Super Admin');
  assert.equal(formatManagerRoleLabel('viewer'), 'Viewer (No Admin Access)');
});
