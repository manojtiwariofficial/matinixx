import { Router } from 'express';
import { adBreakManagerController } from '../controllers/adBreakManagerController';
import { adFinanceController } from '../controllers/adFinanceController';
import { analyticsNotificationController } from '../controllers/analyticsNotificationController';
import { catalogController } from '../controllers/catalogController';
import { playbackController } from '../controllers/playbackController';
import { studioController } from '../controllers/studioController';
import { userController } from '../controllers/userController';
import { watchEarnController } from '../controllers/watchEarnController';
import { optionalAuth, requireAuth, requireRole } from '../middleware/authMiddleware';
import { createRateLimiter } from '../middleware/rateLimit';
import { createFinancialRouter } from './financialRouter';

export function createV1Router(): Router {
  const router = Router();
  const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 180 });
  const studioLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 60 });
  const financeLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30 });

  router.use(limiter);
  router.use('/finance-engine', createFinancialRouter());

  // Integration & Health Status
  router.get('/system/status', catalogController.getSystemStatus);

  // Public Read-Only Catalogue Routes (published & media-ready only)
  router.get('/movies', optionalAuth, catalogController.listMovies);
  router.get('/movies/:id', optionalAuth, catalogController.getMovie);
  router.get('/series', optionalAuth, catalogController.listSeries);
  router.get('/series/:id', optionalAuth, catalogController.getSeries);
  router.get('/seasons/:id', optionalAuth, catalogController.getSeason);
  router.get('/episodes/:id', optionalAuth, catalogController.getEpisode);
  router.get('/categories', catalogController.listCategories);
  router.get('/genres', catalogController.listGenres);
  router.get('/languages', catalogController.listLanguages);
  router.get('/banners', catalogController.listBanners);
  router.get('/search', optionalAuth, catalogController.search);
  router.get('/recommendations', optionalAuth, catalogController.recommendations);
  router.get('/live-channels', optionalAuth, catalogController.listLiveChannels);

  // Secure Playback Session Authorization (enforces certification & server signing)
  router.post('/playback/session', optionalAuth, playbackController.createSessionV1);

  // Step 04 & 05: Watch & Earn Program Overview + Verified Playback Tracking API
  router.get('/watch-and-earn/overview', optionalAuth, watchEarnController.getProgramOverview);
  router.post('/playback/tracking/start', requireAuth, watchEarnController.startWatchSession);
  router.post('/playback/tracking/event', requireAuth, watchEarnController.recordPlaybackEvent);

  // Step 06: Viewer Cash Wallet & Withdrawal API (Server-Managed Ledger Only)
  router.get('/wallet', requireAuth, watchEarnController.getMyWallet);
  router.post('/wallet/withdrawals', financeLimiter, requireAuth, watchEarnController.createWithdrawalRequest);

  // Live Ad Serving & Idempotent Ad Telemetry API (Home Banner + Player Pre-Roll / Mid-Roll / Post-Roll)
  router.get('/playback/ad-schedule/:contentId', optionalAuth, adBreakManagerController.getPublishedPlaybackSchedule);
  router.post('/ads/serve', optionalAuth, adFinanceController.serveAd);
  router.post('/ads/events', optionalAuth, adFinanceController.recordAdEvent);

  // Step 07: Advertiser Portal API
  router.get('/advertiser/overview', optionalAuth, watchEarnController.getAdvertiserOverview);
  router.post('/advertiser/register', requireAuth, watchEarnController.registerAdvertiser);
  router.post('/advertiser/campaigns', requireAuth, watchEarnController.createCampaign);

  // Step 08: Strategic Ad Partner & Equity Portal API
  router.get('/partner/overview', optionalAuth, watchEarnController.getPartnerOverview);
  router.post('/partner/proposals', requireAuth, watchEarnController.submitPartnerProposal);

  // Support Tickets API
  router.get('/support/tickets', requireAuth, watchEarnController.listMyTickets);
  router.post('/support/tickets', requireAuth, watchEarnController.createTicket);

  // Step 09: Super Admin ERP & Finance / Support Governance APIs (Strictly Role-Guarded)
  router.get(
    '/admin/dashboard',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager', 'support_manager', 'content_manager'),
    watchEarnController.getAdminDashboard
  );
  router.post(
    '/admin/rewards/budget',
    financeLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager'),
    watchEarnController.previewOrSaveRewardBudget
  );
  router.post(
    '/admin/rewards/publish',
    financeLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager'),
    watchEarnController.approvePublishAndDistributeMonth
  );
  router.patch(
    '/admin/withdrawals/:id',
    financeLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager'),
    watchEarnController.reviewWithdrawal
  );
  router.post(
    '/admin/payouts/:id/reconcile',
    financeLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager'),
    watchEarnController.reconcilePayout
  );
  router.patch(
    '/admin/advertisers/:id',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin'),
    watchEarnController.reviewAdvertiser
  );
  router.patch(
    '/admin/campaigns/:id',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin'),
    watchEarnController.reviewCampaign
  );
  router.patch(
    '/admin/equity/:id',
    financeLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager'),
    watchEarnController.updateEquityRecord
  );
  router.patch(
    '/admin/tickets/:id',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'support_manager'),
    watchEarnController.updateSupportTicket
  );
  router.get(
    '/admin/export/:dataset',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager'),
    watchEarnController.exportAdminCsv
  );

  // Admin Ad Manager, Monthly Operating Expenses & Strategic Partner Dividends (RBAC Guarded)
  router.get(
    '/admin/ads/summary',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager'),
    adFinanceController.getAdManagerSummary
  );
  router.post(
    '/admin/ads/campaigns',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin'),
    adFinanceController.createAdminDirectCampaign
  );
  router.get(
    '/admin/expenses',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager'),
    adFinanceController.listOperatingExpenses
  );
  router.post(
    '/admin/expenses',
    financeLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager'),
    adFinanceController.upsertOperatingExpense
  );
  router.delete(
    '/admin/expenses/:id',
    financeLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager'),
    adFinanceController.deleteOperatingExpense
  );
  router.get(
    '/admin/dividends',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager'),
    adFinanceController.listDividends
  );
  router.post(
    '/admin/dividends',
    financeLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager'),
    adFinanceController.recordDividend
  );

  // Advanced Video Ad Break Manager APIs (STEP 01–10: Strict RBAC — Advertisers & Viewers Blocked)
  router.get(
    '/admin/ad-breaks/global',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager', 'finance_manager'),
    adBreakManagerController.getGlobalSettings
  );
  router.put(
    '/admin/ad-breaks/global',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin'),
    adBreakManagerController.updateGlobalSettings
  );
  router.post(
    '/admin/ad-breaks/global/apply',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin'),
    adBreakManagerController.applyGlobalDefaults
  );
  router.get(
    '/admin/ad-breaks/catalog',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager', 'finance_manager'),
    adBreakManagerController.listCatalog
  );
  router.get(
    '/admin/ad-breaks/content/:contentId',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager'),
    adBreakManagerController.getContentWorkspace
  );
  router.put(
    '/admin/ad-breaks/content/:contentId/settings',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager'),
    adBreakManagerController.updateContentSettings
  );
  router.post(
    '/admin/ad-breaks/content/:contentId/breaks',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager'),
    adBreakManagerController.createCustomBreak
  );
  router.patch(
    '/admin/ad-breaks/breaks/:breakId',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager'),
    adBreakManagerController.updateCustomBreak
  );
  router.delete(
    '/admin/ad-breaks/breaks/:breakId',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager'),
    adBreakManagerController.deleteCustomBreak
  );
  router.post(
    '/admin/ad-breaks/content/:contentId/publish',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager'),
    adBreakManagerController.publishSchedule
  );
  router.post(
    '/admin/ad-breaks/breaks/:breakId/assignments',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager'),
    adBreakManagerController.assignCampaign
  );
  router.delete(
    '/admin/ad-breaks/assignments/:assignmentId',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager'),
    adBreakManagerController.removeCampaignAssignment
  );
  router.get(
    '/admin/ad-breaks/analytics',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager', 'content_manager'),
    adBreakManagerController.getAnalytics
  );
  router.get(
    '/admin/ad-breaks/analytics/export',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager'),
    adBreakManagerController.exportAnalytics
  );

  // Step 11: Viewer & Admin Analytics, Date-Range Reports, CSV/Excel/PDF Exports & Truthful Notifications
  router.get('/analytics/viewer', requireAuth, analyticsNotificationController.getViewerAnalytics);
  router.get(
    '/admin/analytics/report',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager', 'support_manager', 'content_manager'),
    analyticsNotificationController.getAdminAnalyticsReport
  );
  router.get(
    '/admin/reports/export',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_manager'),
    analyticsNotificationController.exportAdminReport
  );
  router.get('/notifications/feed', optionalAuth, analyticsNotificationController.getNotificationsFeed);
  router.patch('/notifications/:id/read', requireAuth, analyticsNotificationController.markNotificationRead);
  router.post('/notifications/read-all', requireAuth, analyticsNotificationController.markAllNotificationsRead);
  router.post(
    '/admin/notifications/broadcast',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager'),
    analyticsNotificationController.broadcastNotification
  );

  // Strictly Authenticated User Account & Profile Routes (Firebase ID Token Required)
  router.get('/profiles', requireAuth, userController.getProfiles);
  router.get('/watchlist', requireAuth, userController.getWatchlist);
  router.post('/watchlist', requireAuth, userController.addWatchlist);
  router.delete('/watchlist/:id', requireAuth, userController.removeWatchlist);
  router.post('/watch-progress', requireAuth, userController.upsertWatchProgress);
  router.get('/continue-watching', requireAuth, userController.getContinueWatching);
  router.get('/notifications', requireAuth, userController.getNotifications);

  // Server-Verified Subscription Payment Contract (kept for backward API compatibility)
  router.post('/subscriptions/verify', requireAuth, studioController.verifySubscriptionPayment);

  // Bunny Stream Encoding Webhook (HMAC-SHA256 verified)
  router.post('/webhooks/bunny-stream', studioController.handleBunnyWebhook);

  // Payment Provider Payout Webhook (HMAC-SHA256 + Anti-Replay Timestamp & Event-ID Verified)
  router.post('/webhooks/payouts', analyticsNotificationController.handlePayoutWebhook);

  // MATINIXX STUDIO Protected Video Infrastructure Routes (Server-Side Bunny Stream)
  router.get(
    '/studio/status',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager', 'studio_editor', 'studio_uploader'),
    studioController.getStatus
  );
  router.get(
    '/studio/bunny/videos',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager', 'studio_editor', 'studio_uploader'),
    studioController.listBunnyVideos
  );
  router.post(
    '/studio/bunny/upload-init',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager', 'studio_editor', 'studio_uploader'),
    studioController.initBunnyUpload
  );
  router.get(
    '/studio/bunny/videos/:videoId',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager', 'studio_editor', 'studio_uploader'),
    studioController.getBunnyVideoStatus
  );
  router.delete(
    '/studio/bunny/videos/:videoId',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin'),
    studioController.deleteBunnyVideo
  );
  router.post(
    '/studio/storage/upload',
    studioLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'content_manager', 'studio_editor', 'studio_uploader'),
    studioController.uploadBunnyStorageAsset
  );

  return router;
}
