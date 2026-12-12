import type { UserRole } from '../../shared/contracts';

export type ManagerDomainId = 'overview' | 'videos' | 'ads' | 'revenue' | 'erp';

export interface ManagerNavItem {
  id: string;
  label: string;
  path: string;
  domain: ManagerDomainId;
  description: string;
  allowedRoles: readonly UserRole[];
  end?: boolean;
}

export interface ManagerNavGroup {
  id: ManagerDomainId;
  label: string;
  items: ManagerNavItem[];
}

const ALL_MANAGER_STAFF: readonly UserRole[] = [
  'super_admin',
  'studio_admin',
  'finance_admin',
  'finance_manager',
  'ad_manager',
  'reward_manager',
  'payout_manager',
  'content_manager',
  'studio_editor',
  'studio_uploader',
  'support_manager',
  'auditor',
];

const VIDEO_CMS_ROLES: readonly UserRole[] = [
  'super_admin',
  'studio_admin',
  'content_manager',
  'studio_editor',
  'studio_uploader',
  'auditor',
];

const ADS_ROLES: readonly UserRole[] = [
  'super_admin',
  'studio_admin',
  'ad_manager',
  'content_manager',
  'finance_admin',
  'finance_manager',
  'auditor',
];

const REVENUE_ROLES: readonly UserRole[] = [
  'super_admin',
  'studio_admin',
  'finance_admin',
  'finance_manager',
  'reward_manager',
  'auditor',
];

const PAYOUT_ROLES: readonly UserRole[] = [
  'super_admin',
  'studio_admin',
  'payout_manager',
  'finance_admin',
  'finance_manager',
  'auditor',
];

const PARTNER_ROLES: readonly UserRole[] = [
  'super_admin',
  'studio_admin',
  'finance_admin',
  'finance_manager',
  'auditor',
];

const OPERATIONS_ROLES: readonly UserRole[] = [
  'super_admin',
  'studio_admin',
  'support_manager',
  'finance_admin',
  'finance_manager',
  'payout_manager',
  'auditor',
];

const RBAC_ROLES: readonly UserRole[] = ['super_admin', 'studio_admin'];

export const MANAGER_NAV_GROUPS: readonly ManagerNavGroup[] = [
  {
    id: 'overview',
    label: 'Command Center',
    items: [
      {
        id: 'dashboard',
        label: 'Executive Overview',
        path: '/',
        domain: 'overview',
        description: 'Unified live status across Videos, Ads, Revenue Engine, and ERP governance.',
        allowedRoles: ALL_MANAGER_STAFF,
        end: true,
      },
    ],
  },
  {
    id: 'videos',
    label: 'Video & OTT CMS',
    items: [
      {
        id: 'movies',
        label: 'Movies & Catalogue',
        path: '/videos/movies',
        domain: 'videos',
        description: 'Publish movies, trailers, posters, age certifications, and Bunny video IDs.',
        allowedRoles: VIDEO_CMS_ROLES,
      },
      {
        id: 'series',
        label: 'Web Series & Episodes',
        path: '/videos/series',
        domain: 'videos',
        description: 'Manage series metadata, seasons, episode ordering, and HLS stream status.',
        allowedRoles: VIDEO_CMS_ROLES,
      },
      {
        id: 'banners',
        label: 'Hero Banners',
        path: '/videos/banners',
        domain: 'videos',
        description: 'Control homepage featured banners, artwork framing, and slot order.',
        allowedRoles: VIDEO_CMS_ROLES,
      },
      {
        id: 'live-tv',
        label: 'Live TV & Channels',
        path: '/videos/live-tv',
        domain: 'videos',
        description: 'Configure 24x7 live HLS streams, channel logos, and availability.',
        allowedRoles: VIDEO_CMS_ROLES,
      },
      {
        id: 'library',
        label: 'Video Library (Bunny)',
        path: '/videos/library',
        domain: 'videos',
        description: 'Upload direct TUS video assets, inspect encoding state, and test signed URLs.',
        allowedRoles: VIDEO_CMS_ROLES,
      },
    ],
  },
  {
    id: 'ads',
    label: 'Ads & Monetization',
    items: [
      {
        id: 'campaigns',
        label: 'Ad Campaigns',
        path: '/ads/campaigns',
        domain: 'ads',
        description: 'Create direct campaigns, approve advertiser submissions, and track CPM pacing.',
        allowedRoles: ADS_ROLES,
      },
      {
        id: 'breaks',
        label: 'Video Ad Breaks',
        path: '/ads/breaks',
        domain: 'ads',
        description: 'Manage global 10-minute default ad intervals and per-title mid-roll timelines.',
        allowedRoles: ADS_ROLES,
      },
      {
        id: 'analytics',
        label: 'Ad Reports & Alerts',
        path: '/ads/analytics',
        domain: 'ads',
        description: 'Inspect daily/monthly/FY impression analytics, exports, and viewer broadcasts.',
        allowedRoles: ADS_ROLES,
      },
    ],
  },
  {
    id: 'revenue',
    label: 'Revenue & Rewards',
    items: [
      {
        id: 'financial-engine',
        label: 'Revenue & P&L Engine',
        path: '/revenue/engine',
        domain: 'revenue',
        description: 'Reconcile ad revenue, 25/30/15/10/15/5 allocations, expenses, and daily reward cycles.',
        allowedRoles: REVENUE_ROLES,
      },
      {
        id: 'reward-pools',
        label: 'Reward Pools & Planner',
        path: '/revenue/rewards',
        domain: 'revenue',
        description: 'Preview, approve, and publish immutable monthly viewer reward rates and projections.',
        allowedRoles: REVENUE_ROLES,
      },
    ],
  },
  {
    id: 'erp',
    label: 'ERP & Governance',
    items: [
      {
        id: 'withdrawals',
        label: 'Withdrawals & Payouts',
        path: '/erp/withdrawals',
        domain: 'erp',
        description: 'Approve viewer withdrawal requests, dispatch payouts, and reconcile settlements.',
        allowedRoles: PAYOUT_ROLES,
      },
      {
        id: 'partners',
        label: 'Partners & Equity',
        path: '/erp/partners',
        domain: 'erp',
        description: 'Manage strategic partner equity allotments and board-declared dividend registers.',
        allowedRoles: PARTNER_ROLES,
      },
      {
        id: 'operations',
        label: 'Support, Fraud & Audit',
        path: '/erp/operations',
        domain: 'erp',
        description: 'Resolve support tickets, review fraud alerts, and export immutable audit trails.',
        allowedRoles: OPERATIONS_ROLES,
      },
      {
        id: 'roles',
        label: 'Staff Access & Roles',
        path: '/erp/roles',
        domain: 'erp',
        description: 'Grant or revoke MATINIXX MANAGER roles with strict Firestore RBAC enforcement.',
        allowedRoles: RBAC_ROLES,
      },
    ],
  },
];

const MANAGER_ROLE_SET: ReadonlySet<UserRole> = new Set(ALL_MANAGER_STAFF);

export function isManagerRole(role: UserRole): boolean {
  return MANAGER_ROLE_SET.has(role);
}

export function canAccessManagerItem(role: UserRole, item: ManagerNavItem): boolean {
  if (!isManagerRole(role)) return false;
  if (role === 'super_admin' || role === 'studio_admin') return true;
  return item.allowedRoles.includes(role);
}

export function canAccessManagerPath(role: UserRole, pathname: string): boolean {
  if (!isManagerRole(role)) return false;
  const normalized = normalizeManagerPath(pathname);
  const allItems = MANAGER_NAV_GROUPS.flatMap((g) => g.items);
  const matched = allItems.find((item) => item.path === normalized);
  if (!matched) return true; // fallback routes redirect to overview
  return canAccessManagerItem(role, matched);
}

export function getVisibleManagerNavGroups(role: UserRole): ManagerNavGroup[] {
  if (!isManagerRole(role)) return [];
  return MANAGER_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canAccessManagerItem(role, item)),
  })).filter((group) => group.items.length > 0);
}

export function normalizeManagerPath(pathname: string): string {
  const withoutBase = pathname.startsWith('/manager')
    ? pathname.slice('/manager'.length) || '/'
    : pathname || '/';
  const clean = withoutBase.replace(/\/+$/, '');
  return clean === '' ? '/' : clean;
}

export function resolveManagerBreadcrumb(pathname: string): {
  groupLabel: string;
  pageLabel: string;
  description: string;
} {
  const normalized = normalizeManagerPath(pathname);
  for (const group of MANAGER_NAV_GROUPS) {
    const found = group.items.find((item) => item.path === normalized);
    if (found) {
      return {
        groupLabel: group.label,
        pageLabel: found.label,
        description: found.description,
      };
    }
  }
  return {
    groupLabel: 'Command Center',
    pageLabel: 'Executive Overview',
    description: 'Unified live status across Videos, Ads, Revenue Engine, and ERP governance.',
  };
}

export function formatManagerRoleLabel(role: UserRole): string {
  const labels: Record<UserRole, string> = {
    viewer: 'Viewer (No Admin Access)',
    advertiser: 'External Advertiser',
    strategic_partner: 'Strategic Partner',
    super_admin: 'Super Admin',
    studio_admin: 'Studio Admin',
    finance_admin: 'Finance Admin',
    finance_manager: 'Finance Manager',
    ad_manager: 'Ad Operations Manager',
    reward_manager: 'Reward Engine Manager',
    payout_manager: 'Payout Manager',
    content_manager: 'Content Manager',
    studio_editor: 'Video Editor',
    studio_uploader: 'Video Uploader',
    support_manager: 'Support Manager',
    auditor: 'Read-Only Auditor',
  };
  return labels[role] || role;
}
