import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesText = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

test('firestore.rules starts with global default-deny safety net', () => {
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('all 26 blueprint collections including studioRoles and videoAssets are explicitly matched in firestore.rules', () => {
  const expectedMatches = [
    'match /users/{userId}',
    'match /profiles/{profileId}',
    'match /watchlists/{itemId}',
    'match /continueWatching/{entryId}',
    'match /watchHistory/{entryId}',
    'match /ratings/{ratingId}',
    'match /notifications/{notificationId}',
    'match /subscriptions/{subscriptionId}',
    'match /playbackSessions/{sessionId}',
    'match /devices/{deviceId}',
    'match /paymentTransactions/{transactionId}',
    'match /studioRoles/{uid}',
    'match /videoAssets/{videoId}',
    'match /movies/{movieId}',
    'match /series/{seriesId}',
    'match /seasons/{seasonId}',
    'match /episodes/{episodeId}',
    'match /categories/{categoryId}',
    'match /genres/{genreId}',
    'match /languages/{languageId}',
    'match /banners/{bannerId}',
    'match /liveChannels/{channelId}',
    'match /appSettings/{settingId}',
    'match /contentCollections/{collectionId}',
    'match /persons/{personId}',
    'match /reviews/{reviewId}',
    'match /global_ad_settings/{settingId}',
    'match /content_ad_settings/{contentId}',
    'match /video_ad_breaks/{breakId}',
    'match /ad_campaign_assignments/{assignmentId}',
    'match /ad_delivery_events/{eventId}',
    'match /ad_schedule_versions/{versionId}',
  ];
  for (const m of expectedMatches) {
    assert.ok(rulesText.includes(m), `Missing match block: ${m}`);
  }
  assert.equal(Object.keys(blueprint.firestore).length, 32);
});

test('PII isolation, verified email/phone enforcement, and Studio RBAC anti-escalation', () => {
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /request\.auth\.token\.phone_number is string/);
  assert.match(
    rulesText,
    /function isBootstrappedSuperAdmin\(\)[\s\S]*?isVerifiedEmailUser\(\)\s*&&\s*request\.auth\.uid == 'EmACynd4BEYiJDKAxvKQArHWt4P2'\s*&&\s*request\.auth\.token\.email == 'writeme\.manoj@gmail\.com'/
  );
  assert.match(rulesText, /match \/users\/\{userId\}[\s\S]*?allow list: if false;/);
  assert.match(rulesText, /match \/studioRoles\/\{uid\}[\s\S]*?allow create: if isValidId\(uid\) && (isStudioAdmin|isSuperAdmin)\(\)/);
  assert.match(rulesText, /match \/paymentTransactions\/\{transactionId\}[\s\S]*?allow create, update, delete: if false;/);
});

test('Catalogue enforces published + ready gate for Viewers and strict Studio Editor/Admin RBAC for writes', () => {
  assert.match(rulesText, /function isPublishedAndReady\(data\)/);
  assert.match(rulesText, /\(data\.status != 'published' \|\| data\.processingStatus == 'ready'\)/);
  assert.match(rulesText, /match \/movies\/\{movieId\}[\s\S]*?isPublishedAndReady\(existing\(\)\) \|\| isStudioStaff\(\)[\s\S]*?isStudioEditor\(\)[\s\S]*?isValidStudioTitleDoc/);
  assert.match(rulesText, /match \/episodes\/\{episodeId\}[\s\S]*?isPublishedAndReady\(existing\(\)\) \|\| isStudioStaff\(\)[\s\S]*?isStudioEditor\(\)[\s\S]*?isValidStudioEpisodeDoc/);
  assert.match(rulesText, /match \/seasons\/\{seasonId\}[\s\S]*?exists\(\/databases\/\$\(database\)\/documents\/series\/\$\(incoming\(\)\.seriesId\)\)/);
  assert.match(rulesText, /match \/subscriptions\/\{subscriptionId\}[\s\S]*?allow create, update, delete: if false;/);
});

test('videoAssets collection restricts access to Studio staff and validates updatedBy ownership', () => {
  assert.match(rulesText, /function isValidVideoAssetDoc\(data, videoId\)/);
  assert.match(rulesText, /data\.updatedBy == request\.auth\.uid/);
  assert.match(
    rulesText,
    /match \/videoAssets\/\{videoId\}[\s\S]*?allow get: if isValidId\(videoId\) && isStudioStaff\(\);[\s\S]*?allow list: if isStudioStaff\(\);[\s\S]*?allow delete: if isValidId\(videoId\) && isStudioAdmin\(\);/
  );
});

test('Strict schema keys, device validation, ID guards, and immutable server timestamps', () => {
  assert.match(rulesText, /function isValidDevice\(data, userId, deviceId\)/);
  assert.match(rulesText, /function isValidStudioTitleDoc\(data, docId\)/);
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rulesText, /existing\(\)\.isMain == false/);
});

test('Watch & Earn, Wallet, Equity, and Audit collections forbid all direct client writes', () => {
  const serverOnlyCollections = [
    'match /user_roles/{uid}',
    'match /watch_sessions/{sessionId}',
    'match /playback_events/{eventId}',
    'match /eligible_watch_minutes/{recordId}',
    'match /reward_budgets/{budgetId}',
    'match /monthly_reward_rates/{rateId}',
    'match /reward_ledger/{entryId}',
    'match /wallet_balances/{userId}',
    'match /withdrawal_requests/{requestId}',
    'match /payout_transactions/{payoutId}',
    'match /strategic_partners/{partnerId}',
    'match /equity_records/{recordId}',
    'match /audit_logs/{logId}',
  ];
  for (const col of serverOnlyCollections) {
    assert.ok(rulesText.includes(col), `Missing security rule block: ${col}`);
  }
  assert.match(rulesText, /match \/wallet_balances\/\{userId\}[\s\S]*?allow write: if false;/);
  assert.match(rulesText, /match \/monthly_reward_rates\/\{rateId\}[\s\S]*?allow write: if false;/);
  assert.match(rulesText, /match \/reward_ledger\/\{entryId\}[\s\S]*?allow write: if false;/);
  assert.match(rulesText, /match \/equity_records\/\{recordId\}[\s\S]*?allow write: if false;/);
  assert.match(rulesText, /match \/audit_logs\/\{logId\}[\s\S]*?allow write: if false;/);
});

test('Advanced Video Ad Break Manager collections restrict access to Admin/Content Manager and block client writes', () => {
  assert.match(
    rulesText,
    /match \/global_ad_settings\/\{settingId\}[\s\S]*?allow get: if isValidId\(settingId\) && isSuperAdmin\(\);[\s\S]*?allow write: if false;/
  );
  assert.match(
    rulesText,
    /match \/content_ad_settings\/\{contentId\}[\s\S]*?allow get: if isValidId\(contentId\) && isStudioEditor\(\);[\s\S]*?allow write: if false;/
  );
  assert.match(
    rulesText,
    /match \/video_ad_breaks\/\{breakId\}[\s\S]*?allow get: if isValidId\(breakId\) && isStudioEditor\(\);[\s\S]*?allow write: if false;/
  );
  assert.match(
    rulesText,
    /match \/ad_campaign_assignments\/\{assignmentId\}[\s\S]*?allow get: if isValidId\(assignmentId\) && isStudioEditor\(\);[\s\S]*?allow write: if false;/
  );
  assert.match(
    rulesText,
    /match \/ad_delivery_events\/\{eventId\}[\s\S]*?allow get: if isValidId\(eventId\) && isFinanceManager\(\);[\s\S]*?allow write: if false;/
  );
  assert.match(
    rulesText,
    /match \/ad_schedule_versions\/\{versionId\}[\s\S]*?allow get: if isValidId\(versionId\) && isStudioEditor\(\);[\s\S]*?allow write: if false;/
  );
});
