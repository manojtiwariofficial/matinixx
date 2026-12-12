import type { NextFunction, Request, Response } from 'express';
import type { ApiErrorResponse } from '../../shared/contracts';
import { AppHttpError } from '../types/express';

export function apiNotFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(new AppHttpError(404, 'NOT_FOUND', 'The requested MATINIXX API endpoint does not exist.'));
}

export function centralizedErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppHttpError) {
    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
      timestamp: new Date().toISOString(),
    };
    res.status(err.statusCode).json(payload);
    return;
  }

  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred while processing the request.',
    },
    timestamp: new Date().toISOString(),
  };
  res.status(500).json(payload);
}
