import type { NextFunction, Response } from 'express';
import type { UserRole } from '../../shared/contracts';
import { serverConfig } from '../config/env';
import { verifyFirebaseIdToken } from '../config/firebaseAdmin';
import { AppHttpError, type AuthenticatedRequest } from '../types/express';

const ALLOWED_PLATFORM_ROLES: ReadonlySet<UserRole> = new Set([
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

function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader || typeof authHeader !== 'string') return null;
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 20 ? token : null;
}

export function resolveVerifiedRole(decodedClaims: Record<string, unknown>): UserRole {
  // Never trust client-supplied body/header role flags or email domains.
  const uid =
    typeof decodedClaims.uid === 'string'
      ? decodedClaims.uid.trim()
      : typeof decodedClaims.sub === 'string'
        ? decodedClaims.sub.trim()
        : '';
  const email = typeof decodedClaims.email === 'string' ? decodedClaims.email.trim().toLowerCase() : '';
  const emailVerified = decodedClaims.email_verified === true;

  // 1. Exact bootstrapped Super Admin owner identity: BOTH UID and verified Email must match.
  if (
    emailVerified &&
    uid === serverConfig.ownerIdentity.uid &&
    email === serverConfig.ownerIdentity.email
  ) {
    return 'super_admin';
  }

  // 2. Optional explicitly configured server env admins: require BOTH UID and exact verified Email match.
  if (
    emailVerified &&
    uid &&
    email &&
    serverConfig.studioAdminEmails.length > 0 &&
    serverConfig.studioAdminUids.includes(uid) &&
    serverConfig.studioAdminEmails.includes(email)
  ) {
    return 'super_admin';
  }

  // 3. Cryptographically signed Firebase custom claim if present (requires verified email for privileged roles).
  const claimRole = decodedClaims.matinixxRole;
  if (typeof claimRole === 'string' && ALLOWED_PLATFORM_ROLES.has(claimRole as UserRole)) {
    if (claimRole !== 'viewer' && !emailVerified) {
      return 'viewer';
    }
    return claimRole as UserRole;
  }

  return 'viewer';
}

/**
 * Attaches verified Firebase Auth actor if an Authorization Bearer ID token is present.
 * Invalid tokens on optional endpoints fail safely without trusting spoofed headers.
 */
export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    return next();
  }
  try {
    const decoded = await verifyFirebaseIdToken(token);
    req.actor = {
      uid: decoded.uid,
      email: decoded.email || '',
      emailVerified: Boolean(decoded.email_verified),
      role: resolveVerifiedRole(decoded as Record<string, unknown>),
      tokenIssuedAt: decoded.iat,
    };
    return next();
  } catch {
    return next(
      new AppHttpError(401, 'UNAUTHORIZED', 'Invalid or expired Firebase authentication token.')
    );
  }
}

/**
 * Strictly requires a verified Firebase ID token.
 */
export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    return next(
      new AppHttpError(
        401,
        'UNAUTHORIZED',
        'Authentication required. Provide a valid Firebase ID token via Authorization: Bearer <token>.'
      )
    );
  }
  try {
    const decoded = await verifyFirebaseIdToken(token);
    req.actor = {
      uid: decoded.uid,
      email: decoded.email || '',
      emailVerified: Boolean(decoded.email_verified),
      role: resolveVerifiedRole(decoded as Record<string, unknown>),
      tokenIssuedAt: decoded.iat,
    };
    return next();
  } catch {
    return next(
      new AppHttpError(401, 'UNAUTHORIZED', 'Invalid or expired Firebase authentication token.')
    );
  }
}

/**
 * Enforces 7-role RBAC on server routes (super_admin & studio_admin automatically satisfy admin-level checks).
 * Public Viewer clients can NEVER self-assign privileged roles.
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.actor) {
      return next(new AppHttpError(401, 'UNAUTHORIZED', 'Authentication required.'));
    }
    const actorRole = req.actor.role;
    const isAdminEquivalent = actorRole === 'super_admin' || actorRole === 'studio_admin';
    const contentManagerMatch =
      actorRole === 'content_manager' &&
      (allowedRoles.includes('studio_editor') || allowedRoles.includes('studio_uploader'));

    if (isAdminEquivalent || contentManagerMatch || allowedRoles.includes(actorRole)) {
      return next();
    }

    return next(
      new AppHttpError(
        403,
        'FORBIDDEN',
        `Insufficient permissions. Required role: ${allowedRoles.join(' or ')}.`
      )
    );
  };
}
