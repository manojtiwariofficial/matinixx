import type { Request } from 'express';
import type { ApiErrorResponse, UserRole } from '../../shared/contracts';

export interface ActorContext {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: UserRole;
  tokenIssuedAt: number;
}

export interface AuthenticatedRequest extends Request {
  actor?: ActorContext;
  rawBody?: string;
}

export class AppHttpError extends Error {
  readonly statusCode: number;
  readonly code: ApiErrorResponse['error']['code'];
  readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: ApiErrorResponse['error']['code'],
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'AppHttpError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}
