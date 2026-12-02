import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { CookieSecureMode } from '../config.js';
import type { DbClient } from '../db/database.js';
import { AUTH_COOKIE_NAME, createAuthMiddleware } from '../middleware/auth.js';
import { createRateLimitMiddleware } from '../middleware/rateLimit.js';
import {
  authenticateLocalUser,
  findOrCreateOAuthUser,
  registerLocalUser,
  signAuthToken,
  updateUserProfile,
} from '../services/authService.js';
import { familyEventBus } from '../services/eventBus.js';
import { completeOnboarding, getUserFamilyMembership } from '../services/familyService.js';
import type { User } from '../types/domain.js';
import { AppError } from '../utils/errors.js';

export interface AuthRouterConfig {
  jwtSecret: string;
  clientOrigin: string;
  isProduction: boolean;
  cookieSecure?: CookieSecureMode;
  authRateLimitMax?: number;
  googleClientId: string;
  googleClientSecret: string;
  googleCallbackUrl: string;
}

const EMAIL_LOCAL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const EMAIL_DOMAIN_RE =
  /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/;

function isStrictEmail(value: string): boolean {
  const parts = value.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || !domain || local.length > 64 || domain.length > 253) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!EMAIL_LOCAL_RE.test(local)) return false;
  return EMAIL_DOMAIN_RE.test(domain);
}

const loginFieldSchema = z
  .string()
  .trim()
  .superRefine((value, ctx) => {
    if (/\s/.test(value)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Логин и email не должны содержать пробелы',
      });
      return;
    }
    if (value.includes('@') && !isStrictEmail(value)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Укажите корректный email (например, name@example.com)',
      });
      return;
    }
    if (value.length < 3) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Логин должен содержать минимум 3 символа',
      });
      return;
    }
    if (value.length > 80) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Логин слишком длинный',
      });
    }
  });

const localLoginSchema = z.object({
  login: loginFieldSchema,
  password: z.string().min(1, 'Введите пароль').max(128, 'Пароль слишком длинный'),
});

const localRegisterSchema = z.object({
  login: loginFieldSchema,
  password: z
    .string()
    .min(6, 'Пароль должен содержать минимум 6 символов')
    .max(128, 'Пароль слишком длинный'),
});

const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Введите ФИО (минимум 2 символа)')
    .max(120, 'ФИО слишком длинное'),
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Укажите дату рождения в формате ГГГГ-ММ-ДД')
    .refine((value) => {
      const parsed = new Date(`${value}T00:00:00Z`);
      if (Number.isNaN(parsed.getTime())) return false;
      const now = new Date();
      return parsed <= now && parsed.getUTCFullYear() >= 1900;
    }, 'Некорректная дата рождения'),
});

const onboardingSchema = profileSchema.extend({
  inviteCode: z.string().trim().max(24).optional(),
  familyName: z.string().trim().max(80).optional(),
});

function resolveCookieSecure(req: Request, mode: CookieSecureMode = 'auto'): boolean {
  if (mode === 'true') return true;
  if (mode === 'false') return false;
  return req.secure || req.get('x-forwarded-proto') === 'https';
}

function buildClientUrl(baseOrigin: string, targetPath: string): string {
  const cleanBase = baseOrigin === '/' ? '' : baseOrigin.replace(/\/+$/, '');
  return `${cleanBase}${targetPath}`;
}

function setSessionCookie(
  req: Request,
  res: Response,
  token: string,
  cookieSecure: CookieSecureMode = 'auto'
): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: resolveCookieSecure(req, cookieSecure),
    maxAge: 14 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

async function sendAuthSession(
  db: DbClient,
  req: Request,
  res: Response,
  cfg: AuthRouterConfig,
  user: User,
  statusCode = 200
): Promise<void> {
  const token = signAuthToken(user.id, cfg.jwtSecret);
  setSessionCookie(req, res, token, cfg.cookieSecure);

  const membership = await getUserFamilyMembership(db, user.id);
  res.status(statusCode).json({
    user,
    family: membership?.family ?? null,
    role: membership?.role ?? null,
  });
}

export function createAuthRouter(db: DbClient, cfg: AuthRouterConfig): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db, cfg.jwtSecret);
  const authRateLimit = createRateLimitMiddleware({
    windowMs: 15 * 60 * 1000,
    maxRequests: cfg.authRateLimitMax ?? 40,
  });

  router.get('/auth/providers', (_req, res) => {
    res.json({
      googleOAuthEnabled: Boolean(cfg.googleClientId && cfg.googleClientSecret),
      appleOAuthEnabled: false,
    });
  });

  router.post('/auth/register', authRateLimit, async (req, res, next) => {
    try {
      const data = localRegisterSchema.parse(req.body);
      const user = await registerLocalUser(db, data);
      await sendAuthSession(db, req, res, cfg, user, 201);
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/login', authRateLimit, async (req, res, next) => {
    try {
      const data = localLoginSchema.parse(req.body);
      const user = await authenticateLocalUser(db, data);
      await sendAuthSession(db, req, res, cfg, user, 200);
    } catch (err) {
      next(err);
    }
  });

  router.get('/auth/google', authRateLimit, (req, res, next) => {
    try {
      if (!cfg.googleClientId || !cfg.googleClientSecret) {
        throw new AppError(400, 'Google OAuth не настроен в .env');
      }

      const state = crypto.randomBytes(16).toString('hex');
      res.cookie('ryadom_oauth_state', state, {
        httpOnly: true,
        sameSite: 'lax',
        secure: resolveCookieSecure(req, cfg.cookieSecure),
        maxAge: 10 * 60 * 1000,
        path: '/',
      });

      const params = new URLSearchParams({
        client_id: cfg.googleClientId,
        redirect_uri: cfg.googleCallbackUrl,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        prompt: 'select_account',
      });

      res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
    } catch (err) {
      next(err);
    }
  });

  router.get('/auth/google/callback', async (req, res, next) => {
    try {
      const oauthError = req.query.error as string | undefined;
      const code = req.query.code as string | undefined;
      const state = req.query.state as string | undefined;
      const expectedState = req.cookies?.ryadom_oauth_state as string | undefined;
      res.clearCookie('ryadom_oauth_state', { path: '/' });

      if (oauthError) {
        const errorKey = oauthError === 'access_denied' ? 'oauth_cancelled' : 'oauth_token';
        res.redirect(buildClientUrl(cfg.clientOrigin, `/login?error=${errorKey}`));
        return;
      }

      if (!code || !state || !expectedState || state !== expectedState) {
        res.redirect(buildClientUrl(cfg.clientOrigin, '/login?error=oauth_state'));
        return;
      }

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: cfg.googleClientId,
          client_secret: cfg.googleClientSecret,
          redirect_uri: cfg.googleCallbackUrl,
          grant_type: 'authorization_code',
        }),
      });

      if (!tokenRes.ok) {
        res.redirect(buildClientUrl(cfg.clientOrigin, '/login?error=oauth_token'));
        return;
      }

      const tokenData = (await tokenRes.json()) as { access_token?: string };
      if (!tokenData.access_token) {
        res.redirect(buildClientUrl(cfg.clientOrigin, '/login?error=oauth_token'));
        return;
      }

      const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });

      if (!profileRes.ok) {
        res.redirect(buildClientUrl(cfg.clientOrigin, '/login?error=oauth_profile'));
        return;
      }

      const profile = (await profileRes.json()) as {
        sub?: string;
        email?: string;
        name?: string;
      };

      if (!profile.sub || !profile.email) {
        res.redirect(buildClientUrl(cfg.clientOrigin, '/login?error=oauth_profile'));
        return;
      }

      const user = await findOrCreateOAuthUser(db, {
        provider: 'google',
        providerSubject: profile.sub,
        email: profile.email,
        suggestedFullName: profile.name,
      });

      const token = signAuthToken(user.id, cfg.jwtSecret);
      setSessionCookie(req, res, token, cfg.cookieSecure);
      res.redirect(buildClientUrl(cfg.clientOrigin, '/'));
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/logout', (_req, res) => {
    res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const user = req.user!;
      const membership = await getUserFamilyMembership(db, user.id);
      res.json({
        user,
        family: membership?.family ?? null,
        role: membership?.role ?? null,
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/me', requireAuth, async (req, res, next) => {
    try {
      const data = profileSchema.parse(req.body);
      const user = await updateUserProfile(db, req.user!.id, data);
      const membership = await getUserFamilyMembership(db, user.id);
      if (membership) {
        familyEventBus.emit(membership.family.id, 'family_changed');
      }
      res.json({
        user,
        family: membership?.family ?? null,
        role: membership?.role ?? null,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/onboarding', requireAuth, async (req, res, next) => {
    try {
      const data = onboardingSchema.parse(req.body);
      const result = await completeOnboarding(db, {
        userId: req.user!.id,
        fullName: data.fullName,
        birthDate: data.birthDate,
        inviteCode: data.inviteCode,
        familyName: data.familyName,
      });
      familyEventBus.emit(result.family.id, 'family_changed');
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
