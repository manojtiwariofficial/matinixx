import type { User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import type { UserRole } from '../../shared/contracts';
import { db } from '../database/firebase';

export const BOOTSTRAPPED_OWNER_EMAIL = 'writeme.manoj@gmail.com';
export const BOOTSTRAPPED_OWNER_UID = 'EmACynd4BEYiJDKAxvKQArHWt4P2';
/** @deprecated Alias kept for backward compatibility; owner resolves to super_admin. */
export const BOOTSTRAPPED_STUDIO_ADMIN_EMAIL = BOOTSTRAPPED_OWNER_EMAIL;

const VALID_PLATFORM_ROLES: ReadonlySet<UserRole> = new Set([
  'viewer',
  'content_manager',
  'advertiser',
  'strategic_partner',
  'finance_manager',
  'finance_admin',
  'ad_manager',
  'reward_manager',
  'payout_manager',
  'support_manager',
  'auditor',
  'super_admin',
  'studio_admin',
  'studio_editor',
  'studio_uploader',
]);

/**
 * Resolves the authenticated user's verified MATINIXX platform role.
 * SECURITY:
 * - Never reads roles from localStorage or unverified email strings.
 * - Requires Firebase Auth emailVerified === true AND exact owner UID + email pair for bootstrapped super_admin.
 * - Checks server/admin-managed /user_roles/{uid} and /studioRoles/{uid} documents in Firestore.
 */
export async function resolveStudioRoleForUser(user: User | null): Promise<UserRole> {
  if (!user || !user.emailVerified) return 'viewer';

  const normalizedEmail = (user.email || '').trim().toLowerCase();
  if (user.uid === BOOTSTRAPPED_OWNER_UID && normalizedEmail === BOOTSTRAPPED_OWNER_EMAIL) {
    return 'super_admin';
  }

  for (const col of ['user_roles', 'studioRoles'] as const) {
    try {
      const snap = await getDoc(doc(db, col, user.uid));
      if (!snap.exists()) continue;
      const data = snap.data() as { role?: unknown; active?: unknown };
      if (data.active === true && typeof data.role === 'string' && VALID_PLATFORM_ROLES.has(data.role as UserRole)) {
        return data.role as UserRole;
      }
    } catch {
      // Permission denied or offline -> continue safely
    }
  }

  return 'viewer';
}

export function isPlatformSuperAdminRole(role: UserRole): boolean {
  return role === 'super_admin' || role === 'studio_admin';
}

export function isStudioStaffRole(role: UserRole): boolean {
  return (
    role === 'super_admin' ||
    role === 'studio_admin' ||
    role === 'content_manager' ||
    role === 'studio_editor' ||
    role === 'studio_uploader'
  );
}

export function isAdminErpRole(role: UserRole): boolean {
  return (
    role === 'super_admin' ||
    role === 'studio_admin' ||
    role === 'finance_manager' ||
    role === 'finance_admin' ||
    role === 'ad_manager' ||
    role === 'reward_manager' ||
    role === 'payout_manager' ||
    role === 'support_manager' ||
    role === 'content_manager' ||
    role === 'auditor'
  );
}
