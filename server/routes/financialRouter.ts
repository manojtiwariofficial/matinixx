import { Router } from 'express';
import { financialEngineController } from '../controllers/financialEngineController';
import { requireAuth, requireRole } from '../middleware/authMiddleware';
import { createRateLimiter } from '../middleware/rateLimit';

/**
 * Canonical MATINIXX Financial Engine REST Router
 * Mounted under both `/api` (exact prompt endpoints like `/api/admin/dashboard`, `/api/wallet/balance`)
 * and `/api/v1/finance-engine` (unified versioned API namespace).
 */
export function createFinancialRouter(): Router {
  const router = Router();
  const financeLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 60 });
  const payoutLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25 });

  const ALL_ADMIN_READ = [
    'super_admin',
    'studio_admin',
    'finance_admin',
    'finance_manager',
    'ad_manager',
    'reward_manager',
    'payout_manager',
    'content_manager',
    'support_manager',
    'auditor',
  ] as const;

  const FINANCE_WRITE = ['super_admin', 'studio_admin', 'finance_admin', 'finance_manager'] as const;
  const REWARD_WRITE = ['super_admin', 'studio_admin', 'reward_manager', 'finance_admin', 'finance_manager'] as const;
  const AD_WRITE = ['super_admin', 'studio_admin', 'ad_manager', 'content_manager'] as const;
  const PAYOUT_READ = ['super_admin', 'studio_admin', 'payout_manager', 'finance_admin', 'finance_manager', 'auditor'] as const;
  const FRAUD_WRITE = ['super_admin', 'studio_admin', 'finance_admin', 'finance_manager', 'payout_manager', 'support_manager'] as const;

  // Admin Financial Dashboard
  router.get(
    '/admin/dashboard',
    financeLimiter,
    requireAuth,
    requireRole(...ALL_ADMIN_READ),
    financialEngineController.getDashboard
  );

  // Revenue Reports & Reconciliation
  router.get(
    '/admin/finance/revenue',
    financeLimiter,
    requireAuth,
    requireRole(...ALL_ADMIN_READ),
    financialEngineController.listRevenue
  );
  router.post(
    '/admin/finance/revenue',
    financeLimiter,
    requireAuth,
    requireRole(...FINANCE_WRITE),
    financialEngineController.recordRevenue
  );
  router.patch(
    '/admin/finance/revenue/:id/status',
    financeLimiter,
    requireAuth,
    requireRole(...FINANCE_WRITE),
    financialEngineController.updateRevenueStatus
  );

  // Expenses & 6-Bucket Allocations
  router.get(
    '/admin/finance/expenses',
    financeLimiter,
    requireAuth,
    requireRole(...ALL_ADMIN_READ),
    financialEngineController.listExpenses
  );
  router.post(
    '/admin/finance/expenses',
    financeLimiter,
    requireAuth,
    requireRole(...FINANCE_WRITE),
    financialEngineController.recordExpense
  );
  router.get(
    '/admin/finance/allocations',
    financeLimiter,
    requireAuth,
    requireRole(...ALL_ADMIN_READ),
    financialEngineController.getAllocations
  );

  // Advertisement Campaigns & Video Ad Timelines
  router.post(
    '/admin/ads/campaigns',
    financeLimiter,
    requireAuth,
    requireRole(...AD_WRITE),
    financialEngineController.createCampaignAlias
  );
  router.put(
    '/admin/ads/timeline',
    financeLimiter,
    requireAuth,
    requireRole(...AD_WRITE),
    financialEngineController.updateAdTimeline
  );

  // Reward Policies (Versioned + MFA Approval), Dynamic Reward Calculation & Locked Rates
  router.get(
    '/admin/rewards/policy',
    financeLimiter,
    requireAuth,
    requireRole(...ALL_ADMIN_READ),
    financialEngineController.getPolicy
  );
  router.put(
    '/admin/rewards/policy',
    financeLimiter,
    requireAuth,
    requireRole(...REWARD_WRITE),
    financialEngineController.updatePolicy
  );
  router.post(
    '/admin/rewards/policy/:id/approve',
    financeLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin'),
    financialEngineController.approvePolicy
  );
  router.post(
    '/admin/rewards/calculate',
    payoutLimiter,
    requireAuth,
    requireRole(...REWARD_WRITE),
    financialEngineController.calculateRewards
  );
  router.get(
    '/admin/rewards/rates',
    financeLimiter,
    requireAuth,
    requireRole(...ALL_ADMIN_READ),
    financialEngineController.listRewardRates
  );

  // Viewer Dual Wallet & Idempotent Withdrawals
  router.get('/wallet/balance', financeLimiter, requireAuth, financialEngineController.getWalletBalance);
  router.get('/wallet/history', financeLimiter, requireAuth, financialEngineController.getWalletHistory);
  router.post('/wallet/withdraw', payoutLimiter, requireAuth, financialEngineController.requestWithdrawal);

  // Payouts Management & Profit/Loss Reports
  router.get(
    '/admin/payouts',
    financeLimiter,
    requireAuth,
    requireRole(...PAYOUT_READ),
    financialEngineController.listPayouts
  );
  router.get(
    '/admin/reports/profit-loss',
    financeLimiter,
    requireAuth,
    requireRole(...ALL_ADMIN_READ),
    financialEngineController.getProfitAndLoss
  );
  router.get(
    '/admin/reports/profit-loss/export',
    financeLimiter,
    requireAuth,
    requireRole(...ALL_ADMIN_READ),
    financialEngineController.exportProfitAndLoss
  );

  // Fraud Risk Review & Appeal Workflow
  router.get(
    '/admin/fraud',
    financeLimiter,
    requireAuth,
    requireRole(...ALL_ADMIN_READ),
    financialEngineController.listFraud
  );
  router.post(
    '/admin/fraud',
    financeLimiter,
    requireAuth,
    requireRole(...FRAUD_WRITE),
    financialEngineController.flagFraud
  );
  router.post(
    '/admin/fraud/:id/decision',
    financeLimiter,
    requireAuth,
    requireRole(...FRAUD_WRITE),
    financialEngineController.reviewFraudCase
  );
  router.post(
    '/admin/fraud/:id/appeal',
    financeLimiter,
    requireAuth,
    financialEngineController.submitFraudAppeal
  );

  // Background Automation Jobs & Backup/Restore Verification
  router.post(
    '/admin/jobs/run',
    financeLimiter,
    requireAuth,
    requireRole(...FINANCE_WRITE, 'reward_manager'),
    financialEngineController.runAutomationJob
  );
  router.post(
    '/admin/backup/snapshot',
    financeLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_admin', 'finance_manager', 'auditor'),
    financialEngineController.createBackup
  );
  router.post(
    '/admin/backup/verify-restore',
    financeLimiter,
    requireAuth,
    requireRole('super_admin', 'studio_admin', 'finance_admin', 'finance_manager'),
    financialEngineController.verifyBackupRestore
  );

  return router;
}
