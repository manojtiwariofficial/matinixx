import type { NextFunction, Response } from 'express';
import type {
  AdRevenueReportEntry,
  AutomationJobRunRecord,
  FinancialExpenseCategory,
  FraudReviewStatus,
  FraudSignalCode,
  PayoutMethod,
  RevenueSettlementStatus,
} from '../../shared/contracts';
import { adBreakManagerService } from '../services/adBreakManagerService';
import {
  financialEngineService,
  type DatabaseBackupSnapshot,
} from '../services/financialEngineService';
import { platformModulesService } from '../services/platformModulesService';
import { playbackTrackingService, getMonthKey } from '../services/playbackTrackingService';
import { walletLedgerService } from '../services/walletLedgerService';
import { AppHttpError, type AuthenticatedRequest } from '../types/express';

function csvEscape(v: unknown): string {
  const raw = String(v ?? '');
  return `"${raw.replace(/"/g, '""')}"`;
}

function buildSimplePdfBuffer(title: string, lines: string[]): Buffer {
  const safeText = (s: string) => s.replace(/[^\x20-\x7E]/g, ' ').replace(/[()\\]/g, '\\$&');
  const streamLines = [
    'BT',
    '/F1 14 Tf',
    '48 770 Td',
    `(${safeText(title)}) Tj`,
    '/F1 10 Tf',
    '0 -22 Td',
    ...lines.slice(0, 44).flatMap((l) => [`(${safeText(l)}) Tj`, '0 -15 Td']),
    'ET',
  ].join('\n');

  const objects: string[] = [];
  objects.push('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj');
  objects.push('2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj');
  objects.push(
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj'
  );
  objects.push('4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj');
  objects.push(`5 0 obj << /Length ${Buffer.byteLength(streamLines, 'utf8')} >> stream\n${streamLines}\nendstream endobj`);

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${obj}\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, 'utf8');
}

function assertNotAuditor(req: AuthenticatedRequest): void {
  if (req.actor?.role === 'auditor') {
    throw new AppHttpError(403, 'FORBIDDEN', 'Auditor role has read-only access and cannot modify financial state.');
  }
}

export const financialEngineController = {
  getDashboard(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const period = typeof req.query.period === 'string' ? req.query.period.trim() : undefined;
      const data = financialEngineService.getFinancialDashboard(period);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  listRevenue(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';
      let reports = financialEngineService.listRevenueReports();
      if (statusFilter) {
        reports = reports.filter((r) => r.settlementStatus === statusFilter);
      }
      const profitAndLoss = financialEngineService.computeProfitAndLoss();
      res.json({ success: true, data: { reports, profitAndLoss } });
    } catch (err) {
      next(err);
    }
  },

  recordRevenue(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      assertNotAuditor(req);
      if (!req.actor) throw new AppHttpError(401, 'UNAUTHORIZED', 'Authentication required.');
      const body = req.body as Record<string, unknown>;
      const allowedStatus: RevenueSettlementStatus[] = ['estimated', 'reported', 'reconciled', 'settled'];
      const settlementStatus = String(body.settlementStatus || 'estimated') as RevenueSettlementStatus;
      if (!allowedStatus.includes(settlementStatus)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Invalid settlementStatus.');
      }

      const sourceType = (String(body.sourceType || 'direct_brand') as AdRevenueReportEntry['sourceType']);
      const record = financialEngineService.recordAdRevenueReport({
        periodKey: typeof body.periodKey === 'string' ? body.periodKey : undefined,
        sourceName: String(body.sourceName || ''),
        sourceType,
        advertiserId: typeof body.advertiserId === 'string' ? body.advertiserId : undefined,
        campaignId: typeof body.campaignId === 'string' ? body.campaignId : undefined,
        grossRevenuePaise: Number(body.grossRevenuePaise),
        applicableTaxesPaise: Number(body.applicableTaxesPaise || 0),
        networkFeesPaise: Number(body.networkFeesPaise || 0),
        refundsAndIvtAdjustmentsPaise: Number(body.refundsAndIvtAdjustmentsPaise || 0),
        directDeliveryCostsPaise: Number(body.directDeliveryCostsPaise || 0),
        settlementStatus,
        paymentReference: typeof body.paymentReference === 'string' ? body.paymentReference : undefined,
        invoiceReference: typeof body.invoiceReference === 'string' ? body.invoiceReference : undefined,
        actorUid: req.actor.uid,
        actorEmail: req.actor.email,
        actorRole: req.actor.role,
      });

      res.status(201).json({ success: true, data: { report: record } });
    } catch (err) {
      next(err);
    }
  },

  updateRevenueStatus(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      assertNotAuditor(req);
      if (!req.actor) throw new AppHttpError(401, 'UNAUTHORIZED', 'Authentication required.');
      const body = req.body as Record<string, unknown>;
      const allowedStatus: RevenueSettlementStatus[] = ['estimated', 'reported', 'reconciled', 'settled'];
      const nextStatus = String(body.settlementStatus || '') as RevenueSettlementStatus;
      if (!allowedStatus.includes(nextStatus)) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Valid settlementStatus is required.');
      }

      const updated = financialEngineService.updateRevenueSettlementStatus({
        revenueId: String(req.params.id || ''),
        nextStatus,
        paymentReference: typeof body.paymentReference === 'string' ? body.paymentReference : undefined,
        actorUid: req.actor.uid,
        actorEmail: req.actor.email,
        actorRole: req.actor.role,
      });
      res.json({ success: true, data: { report: updated } });
    } catch (err) {
      next(err);
    }
  },

  listExpenses(_req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      res.json({
        success: true,
        data: {
          expenses: financialEngineService.listExpenses(),
          profitAndLoss: financialEngineService.computeProfitAndLoss(),
        },
      });
    } catch (err) {
      next(err);
    }
  },

  recordExpense(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      assertNotAuditor(req);
      if (!req.actor) throw new AppHttpError(401, 'UNAUTHORIZED', 'Authentication required.');
      const body = req.body as Record<string, unknown>;
      const entry = financialEngineService.recordExpense({
        periodKey: typeof body.periodKey === 'string' ? body.periodKey : undefined,
        category: String(body.category || '') as FinancialExpenseCategory,
        vendorName: String(body.vendorName || ''),
        invoiceReference: typeof body.invoiceReference === 'string' ? body.invoiceReference : undefined,
        amountPaise: Number(body.amountPaise),
        paymentStatus: (body.paymentStatus as 'pending' | 'approved' | 'paid') || 'approved',
        notes: typeof body.notes === 'string' ? body.notes : undefined,
        actorUid: req.actor.uid,
        actorEmail: req.actor.email,
        actorRole: req.actor.role,
      });
      res.status(201).json({ success: true, data: { expense: entry } });
    } catch (err) {
      next(err);
    }
  },

  getAllocations(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const period = typeof req.query.period === 'string' ? req.query.period : undefined;
      const pnl = financialEngineService.computeProfitAndLoss(period);
      res.json({
        success: true,
        data: {
          periodLabel: pnl.periodLabel,
          fundedContributionRevenuePaise: pnl.fundedContributionRevenuePaise,
          totalAllocationBps: pnl.totalAllocationBps,
          allocations: pnl.allocations,
          hasBudgetOverrun: pnl.hasBudgetOverrun,
          budgetOverrunTotalPaise: pnl.budgetOverrunTotalPaise,
        },
      });
    } catch (err) {
      next(err);
    }
  },

  getPolicy(_req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      res.json({
        success: true,
        data: {
          activePolicy: financialEngineService.getActivePolicy(),
          versions: financialEngineService.listPolicyVersions(),
        },
      });
    } catch (err) {
      next(err);
    }
  },

  async updatePolicy(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      assertNotAuditor(req);
      if (!req.actor) throw new AppHttpError(401, 'UNAUTHORIZED', 'Authentication required.');
      const body = req.body as Record<string, unknown>;
      const policy = await financialEngineService.proposeOrUpdatePolicy({
        viewerPoolPercentBps: Number(body.viewerPoolPercentBps),
        companyOperationsPercentBps: Number(body.companyOperationsPercentBps),
        contentAcquisitionPercentBps: Number(body.contentAcquisitionPercentBps),
        technologyDevelopmentPercentBps: Number(body.technologyDevelopmentPercentBps),
        companyProfitTargetPercentBps: Number(body.companyProfitTargetPercentBps),
        emergencyReservePercentBps: Number(body.emergencyReservePercentBps),
        defaultAdIntervalSeconds: Number(body.defaultAdIntervalSeconds ?? 600),
        dailyCashLimitPaise: Number(body.dailyCashLimitPaise ?? 10_000),
        minimumWithdrawalPaise: Number(body.minimumWithdrawalPaise ?? 10_000),
        maximumWithdrawalPaise:
          body.maximumWithdrawalPaise !== undefined ? Number(body.maximumWithdrawalPaise) : undefined,
        dailyWithdrawalLimitPaise:
          body.dailyWithdrawalLimitPaise !== undefined ? Number(body.dailyWithdrawalLimitPaise) : undefined,
        changeReason: String(body.changeReason || 'Admin financial policy update'),
        mfaCode: typeof body.mfaCode === 'string' ? body.mfaCode : undefined,
        autoActivate: Boolean(body.autoActivate),
        actorUid: req.actor.uid,
        actorEmail: req.actor.email,
        actorRole: req.actor.role,
      });
      res.json({ success: true, data: { policy } });
    } catch (err) {
      next(err);
    }
  },

  approvePolicy(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      assertNotAuditor(req);
      if (!req.actor) throw new AppHttpError(401, 'UNAUTHORIZED', 'Authentication required.');
      const body = req.body as Record<string, unknown>;
      const policy = financialEngineService.approvePolicyVersion({
        policyId: String(req.params.id || ''),
        mfaCode: String(body.mfaCode || ''),
        actorUid: req.actor.uid,
        actorEmail: req.actor.email,
        actorRole: req.actor.role,
      });
      res.json({ success: true, data: { policy } });
    } catch (err) {
      next(err);
    }
  },

  async calculateRewards(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      assertNotAuditor(req);
      if (!req.actor) throw new AppHttpError(401, 'UNAUTHORIZED', 'Authentication required.');
      const body = req.body as Record<string, unknown>;
      const cycleDate = String(body.cycleDate || new Date().toISOString().slice(0, 10));

      let viewerMinutes: Array<{ userId: string; eligibleMinutes: number }> = [];
      if (Array.isArray(body.viewerMinutes) && body.viewerMinutes.length > 0) {
        viewerMinutes = body.viewerMinutes.map((item) => {
          const rec = item as Record<string, unknown>;
          return {
            userId: String(rec.userId || ''),
            eligibleMinutes: Math.max(0, Math.trunc(Number(rec.eligibleMinutes || 0))),
          };
        });
      } else {
        // Pull verified server-tracked eligible watch minutes
        const monthMinutes = playbackTrackingService.listMonthEligibleMinutes(cycleDate.slice(0, 7));
        viewerMinutes = monthMinutes.map((m) => ({
          userId: m.userId,
          eligibleMinutes: m.eligibleMinutes,
        }));
      }

      const result = await financialEngineService.runDailyRewardCycle({
        cycleDate,
        fundedContributionRevenuePaise:
          body.fundedContributionRevenuePaise !== undefined
            ? Number(body.fundedContributionRevenuePaise)
            : undefined,
        viewerMinutes,
        creditWallets: body.creditWallets !== false,
        actorUid: req.actor.uid,
        actorEmail: req.actor.email,
        actorRole: req.actor.role,
      });

      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },

  listRewardRates(_req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      res.json({
        success: true,
        data: {
          activePolicy: financialEngineService.getActivePolicy(),
          cycles: financialEngineService.listDailyRewardCycles(),
          recentTransactions: financialEngineService.listRecentRewardTransactions(50),
        },
      });
    } catch (err) {
      next(err);
    }
  },

  // Dual Wallet APIs (/api/wallet/balance, /api/wallet/history, /api/wallet/withdraw)
  getWalletBalance(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      if (!req.actor) throw new AppHttpError(401, 'UNAUTHORIZED', 'Authentication required.');
      const policy = financialEngineService.getActivePolicy();
      const cashWallet = walletLedgerService.getWallet(req.actor.uid);
      const promo = financialEngineService.getPromotionalWallet(req.actor.uid);
      const todayEarnedPaise = financialEngineService.getUserDailyEarnedPaise(req.actor.uid);
      const reconciliation = walletLedgerService.reconcileWalletLedger(req.actor.uid);
      const currentMonthWatch = playbackTrackingService.getUserMonthSummary(
        req.actor.uid,
        getMonthKey()
      );

      res.json({
        success: true,
        data: {
          cashWallet,
          promotionalWallet: promo.wallet,
          dailyCashLimitPaise: policy.dailyCashLimitPaise,
          todayEarnedPaise,
          dailyRemainingPaise: Math.max(0, policy.dailyCashLimitPaise - todayEarnedPaise),
          withdrawalLimits: {
            minimumPaise: policy.minimumWithdrawalPaise,
            maximumPaise: policy.maximumWithdrawalPaise,
            dailyLimitPaise: policy.dailyWithdrawalLimitPaise,
          },
          reconciliation,
          currentMonthWatch,
        },
      });
    } catch (err) {
      next(err);
    }
  },

  getWalletHistory(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      if (!req.actor) throw new AppHttpError(401, 'UNAUTHORIZED', 'Authentication required.');
      const promo = financialEngineService.getPromotionalWallet(req.actor.uid);
      res.json({
        success: true,
        data: {
          cashLedger: walletLedgerService.listUserLedger(req.actor.uid, 100),
          promotionalHistory: promo.transactions,
          withdrawals: walletLedgerService.listUserWithdrawals(req.actor.uid),
        },
      });
    } catch (err) {
      next(err);
    }
  },

  async requestWithdrawal(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.actor) throw new AppHttpError(401, 'UNAUTHORIZED', 'Authentication required.');
      const body = req.body as Record<string, unknown>;
      const policy = financialEngineService.getActivePolicy();
      const result = await walletLedgerService.createWithdrawalRequest({
        userId: req.actor.uid,
        amountPaise: Number(body.amountPaise),
        method: String(body.method || 'upi') as PayoutMethod,
        upiId: typeof body.upiId === 'string' ? body.upiId : undefined,
        bankAccountHolder: typeof body.bankAccountHolder === 'string' ? body.bankAccountHolder : undefined,
        bankAccountNumber: typeof body.bankAccountNumber === 'string' ? body.bankAccountNumber : undefined,
        bankIfsc: typeof body.bankIfsc === 'string' ? body.bankIfsc : undefined,
        idempotencyKey: String(body.idempotencyKey || ''),
        minWithdrawalPaise: policy.minimumWithdrawalPaise,
        maxWithdrawalPaise: policy.maximumWithdrawalPaise,
        dailyWithdrawalLimitPaise: policy.dailyWithdrawalLimitPaise,
      });
      res.status(result.duplicate ? 200 : 201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },

  listPayouts(_req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      res.json({
        success: true,
        data: {
          withdrawals: walletLedgerService.listAllWithdrawals(),
          payouts: walletLedgerService.listAllPayouts(),
          policy: financialEngineService.getActivePolicy(),
        },
      });
    } catch (err) {
      next(err);
    }
  },

  async updateAdTimeline(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      assertNotAuditor(req);
      if (!req.actor) throw new AppHttpError(401, 'UNAUTHORIZED', 'Authentication required.');
      const body = req.body as Record<string, unknown>;
      const contentId = String(body.contentId || '').trim();
      if (!contentId) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'contentId is required to update a video ad timeline.');
      }

      const actor = {
        uid: req.actor.uid,
        email: req.actor.email,
        role: req.actor.role,
      };

      if (body.placement_mode || body.custom_interval_seconds !== undefined) {
        adBreakManagerService.updateContentSettings(
          contentId,
          {
            placement_mode: body.placement_mode as 'automatic' | 'custom' | 'hybrid' | undefined,
            custom_interval_seconds:
              body.custom_interval_seconds !== undefined ? Number(body.custom_interval_seconds) : undefined,
          },
          actor
        );
      }

      if (body.addBreak && typeof body.addBreak === 'object') {
        const b = body.addBreak as Record<string, unknown>;
        adBreakManagerService.createCustomBreak(
          contentId,
          {
            timestamp_seconds: Number(b.timestamp_seconds || 0),
            placement_type: (b.placement_type as 'pre_roll' | 'mid_roll' | 'post_roll') || 'mid_roll',
            maximum_ads: Number(b.maximum_ads || 1),
            maximum_duration_seconds: Number(b.maximum_duration_seconds || 30),
            enabled: b.enabled !== false,
          },
          actor
        );
      }

      const published = adBreakManagerService.publishScheduleVersion(contentId, actor);
      res.json({ success: true, data: { published } });
    } catch (err) {
      next(err);
    }
  },

  getProfitAndLoss(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const period = typeof req.query.period === 'string' ? req.query.period : undefined;
      const profitAndLoss = financialEngineService.computeProfitAndLoss(period);
      res.json({ success: true, data: profitAndLoss });
    } catch (err) {
      next(err);
    }
  },

  exportProfitAndLoss(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const format = String(req.query.format || 'csv').toLowerCase();
      const period = typeof req.query.period === 'string' ? req.query.period : undefined;
      const pnl = financialEngineService.computeProfitAndLoss(period);

      if (format === 'pdf') {
        const lines = [
          `Period: ${pnl.periodLabel}   Generated: ${new Date().toISOString()}`,
          `Estimated Gross Ad Revenue (Excluded): INR ${(pnl.estimatedGrossAdRevenuePaise / 100).toFixed(2)}`,
          `Reported Gross Ad Revenue (Excluded):  INR ${(pnl.reportedGrossAdRevenuePaise / 100).toFixed(2)}`,
          `Reconciled & Settled Gross Revenue:    INR ${(pnl.reconciledAndSettledGrossPaise / 100).toFixed(2)}`,
          `Less Taxes & Deductions:               INR ${(pnl.totalTaxesAndDeductionsPaise / 100).toFixed(2)}`,
          `Less Ad Network Fees:                  INR ${(pnl.totalNetworkFeesPaise / 100).toFixed(2)}`,
          `Less Refunds & IVT Adjustments:        INR ${(pnl.totalRefundsAndIvtPaise / 100).toFixed(2)}`,
          `Less Direct Delivery / CDN Costs:      INR ${(pnl.totalDirectDeliveryCostsPaise / 100).toFixed(2)}`,
          `FUNDED CONTRIBUTION REVENUE:           INR ${(pnl.fundedContributionRevenuePaise / 100).toFixed(2)}`,
          '----------------------------------------------------------------------',
          'SIX-BUCKET ALLOCATION WATERFALL (TOTAL 100.00%):',
          ...pnl.allocations.map(
            (a) =>
              `- ${a.label} (${(a.percentageBps / 100).toFixed(2)}%): Allocated INR ${(a.allocatedPaise / 100).toFixed(2)} | Actual INR ${(a.actualExpensePaise / 100).toFixed(2)} ${a.isOverrun ? '[OVERRUN]' : '[OK]'}`
          ),
          '----------------------------------------------------------------------',
          `Target Company Profit Allocation (15%): INR ${(pnl.targetProfitAllocationPaise / 100).toFixed(2)}`,
          `ACTUAL COMPANY PROFIT:                  INR ${(pnl.actualCompanyProfitPaise / 100).toFixed(2)} (${pnl.actualProfitMarginPercent}%)`,
          `Pending Withdrawals:                    INR ${(pnl.pendingWithdrawalsPaise / 100).toFixed(2)}`,
          `Emergency Reserve Balance:              INR ${(pnl.emergencyReserveBalancePaise / 100).toFixed(2)}`,
          `Wallet Ledger Reconciled:               ${pnl.ledgerBalanced ? 'VERIFIED BALANCED' : 'VARIANCE DETECTED'}`,
        ];
        const pdfBuffer = buildSimplePdfBuffer('MATINIXX Financial Profit & Loss Statement', lines);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="matinixx-pnl-${pnl.periodLabel}.pdf"`);
        res.send(pdfBuffer);
        return;
      }

      const headers = ['Category', 'Allocation %', 'Allocated (INR)', 'Actual Expense / Accrued (INR)', 'Variance (INR)', 'Budget Status'];
      const rows = pnl.allocations.map((a) => [
        a.label,
        (a.percentageBps / 100).toFixed(2),
        (a.allocatedPaise / 100).toFixed(2),
        (a.actualExpensePaise / 100).toFixed(2),
        (a.variancePaise / 100).toFixed(2),
        a.isOverrun ? 'OVERRUN' : 'WITHIN_BUDGET',
      ]);
      rows.push([
        'ACTUAL COMPANY PROFIT',
        `${pnl.actualProfitMarginPercent}%`,
        (pnl.targetProfitAllocationPaise / 100).toFixed(2),
        (pnl.totalOperatingExpensesPaise / 100).toFixed(2),
        (pnl.actualCompanyProfitPaise / 100).toFixed(2),
        pnl.actualCompanyProfitPaise >= 0 ? 'PROFITABLE' : 'NET_LOSS',
      ]);

      const csvBody = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))].join('\n');
      const prefix = format === 'excel_csv' || format === 'excel' ? '\uFEFF' : '';
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="matinixx-pnl-${pnl.periodLabel}${format === 'excel_csv' ? '-excel' : ''}.csv"`
      );
      res.send(prefix + csvBody);
    } catch (err) {
      next(err);
    }
  },

  // Fraud & Appeal Endpoints
  listFraud(_req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      res.json({ success: true, data: { cases: financialEngineService.listFraudCases() } });
    } catch (err) {
      next(err);
    }
  },

  flagFraud(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      assertNotAuditor(req);
      const body = req.body as Record<string, unknown>;
      const rec = financialEngineService.flagFraudSignal({
        userId: String(body.userId || ''),
        userEmail: typeof body.userEmail === 'string' ? body.userEmail : undefined,
        signalCode: String(body.signalCode || 'suspicious_watch_session') as FraudSignalCode,
        riskScore: Number(body.riskScore ?? 55),
        summary: String(body.summary || 'Automated risk signal captured.'),
        signalCount: Number(body.signalCount ?? 1),
      });
      res.status(201).json({ success: true, data: { fraudCase: rec } });
    } catch (err) {
      next(err);
    }
  },

  reviewFraudCase(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      assertNotAuditor(req);
      if (!req.actor) throw new AppHttpError(401, 'UNAUTHORIZED', 'Authentication required.');
      const body = req.body as Record<string, unknown>;
      const updated = financialEngineService.reviewFraudCase({
        caseId: String(req.params.id || ''),
        decision: String(body.decision || 'under_review') as Exclude<FraudReviewStatus, 'open' | 'appeal_pending'>,
        decisionReason: String(body.decisionReason || ''),
        actorUid: req.actor.uid,
        actorEmail: req.actor.email,
        actorRole: req.actor.role,
      });
      res.json({ success: true, data: { fraudCase: updated } });
    } catch (err) {
      next(err);
    }
  },

  submitFraudAppeal(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      if (!req.actor) throw new AppHttpError(401, 'UNAUTHORIZED', 'Authentication required.');
      const body = req.body as Record<string, unknown>;
      const updated = financialEngineService.submitFraudAppeal({
        caseId: String(req.params.id || ''),
        appealMessage: String(body.appealMessage || ''),
        actorUid: req.actor.uid,
      });
      res.json({ success: true, data: { fraudCase: updated } });
    } catch (err) {
      next(err);
    }
  },

  // Automation Jobs & Backup/Restore Verification
  runAutomationJob(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      assertNotAuditor(req);
      if (!req.actor) throw new AppHttpError(401, 'UNAUTHORIZED', 'Authentication required.');
      const body = req.body as Record<string, unknown>;
      const run = financialEngineService.runAutomationJob({
        jobKey: String(body.jobKey || 'ad_revenue_reconciliation') as AutomationJobRunRecord['jobKey'],
        idempotencyKey: typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined,
        actorUid: req.actor.uid,
        actorEmail: req.actor.email,
        actorRole: req.actor.role,
      });
      res.json({ success: true, data: { run } });
    } catch (err) {
      next(err);
    }
  },

  createBackup(_req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const snapshot = financialEngineService.createDatabaseBackupSnapshot();
      res.json({ success: true, data: { snapshot } });
    } catch (err) {
      next(err);
    }
  },

  verifyBackupRestore(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      assertNotAuditor(req);
      const body = req.body as { snapshot?: DatabaseBackupSnapshot; applyToLiveStore?: boolean };
      const snapshot = body.snapshot || financialEngineService.createDatabaseBackupSnapshot();
      const result = financialEngineService.verifyAndRestoreBackupSnapshot(
        snapshot,
        Boolean(body.applyToLiveStore)
      );
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },

  // Direct Admin Campaign Creation alias
  async createCampaignAlias(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      assertNotAuditor(req);
      if (!req.actor) throw new AppHttpError(401, 'UNAUTHORIZED', 'Authentication required.');
      const body = (req.body || {}) as Record<string, unknown>;
      const advertisers = platformModulesService.listAdvertisers();
      const advertiserId =
        typeof body.advertiserId === 'string' && body.advertiserId.trim()
          ? body.advertiserId.trim()
          : advertisers[0]?.id;
      if (!advertiserId) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'advertiserId is required to create a campaign.');
      }
      const created = await platformModulesService.createCampaign({
        advertiserId,
        name: String(body.name || ''),
        placementType:
          (body.placementType as 'pre_roll' | 'mid_roll' | 'post_roll' | 'banner' | 'sponsored_content') ||
          'pre_roll',
        adSource: (body.adSource as 'direct' | 'ad_network') || 'direct',
        budgetPaise: Number(body.budgetPaise || 1_000_000),
        cpmPaise: Number(body.cpmPaise || 6_000),
        startDate: String(body.startDate || new Date().toISOString().slice(0, 10)),
        endDate: String(body.endDate || '2027-12-31'),
        targetLanguages: Array.isArray(body.targetLanguages) ? body.targetLanguages.map(String) : ['Hindi', 'English'],
        targetGenres: Array.isArray(body.targetGenres) ? body.targetGenres.map(String) : ['Drama', 'Thriller'],
        targetRegions: Array.isArray(body.targetRegions) ? body.targetRegions.map(String) : ['India'],
        autoActivate: body.autoActivate !== false,
        actorUid: req.actor.uid,
      });
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  },
};
