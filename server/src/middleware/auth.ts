import type { NextFunction, Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { findUserById, verifyAuthToken } from '../services/authService.js';
import type { User } from '../types/domain.js';
import { AppError } from '../utils/errors.js';

export const AUTH_COOKIE_NAME = 'ryadom_session';

declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

export function createAuthMiddleware(db: DatabaseSync, jwtSecret: string) {
  return function requireAuth(req: Request, _res: Response, next: NextFunction): void {
    const token = req.cookies?.[AUTH_COOKIE_NAME] as string | undefined;
    if (!token) {
      next(new AppError(401, 'Требуется авторизация'));
      return;
    }

    try {
      const userId = verifyAuthToken(token, jwtSecret);
      const user = findUserById(db, userId);
      if (!user) {
        next(new AppError(401, 'Пользователь сессии не найден'));
        return;
      }
      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}
