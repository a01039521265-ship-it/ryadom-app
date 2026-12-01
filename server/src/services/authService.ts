import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import jwt from 'jsonwebtoken';
import type { AuthProvider, User } from '../types/domain.js';
import { AppError } from '../utils/errors.js';

interface UserRow {
  id: string;
  email: string;
  auth_provider: AuthProvider;
  provider_subject: string;
  full_name: string | null;
  birth_date: string | null;
  onboarding_completed: number;
  created_at: string;
}

function mapUserRow(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    authProvider: row.auth_provider,
    providerSubject: row.provider_subject,
    fullName: row.full_name,
    birthDate: row.birth_date,
    onboardingCompleted: Boolean(row.onboarding_completed),
    createdAt: row.created_at,
  };
}

export function findUserById(db: DatabaseSync, userId: string): User | null {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow | undefined;
  return row ? mapUserRow(row) : null;
}

export function findOrCreateOAuthUser(
  db: DatabaseSync,
  params: {
    provider: AuthProvider;
    providerSubject: string;
    email: string;
    suggestedFullName?: string;
  }
): User {
  const existing = db
    .prepare('SELECT * FROM users WHERE auth_provider = ? AND provider_subject = ?')
    .get(params.provider, params.providerSubject) as UserRow | undefined;

  if (existing) {
    return mapUserRow(existing);
  }

  const userId = crypto.randomUUID();
  db.prepare(`
    INSERT INTO users (id, email, auth_provider, provider_subject, full_name, onboarding_completed)
    VALUES (?, ?, ?, ?, ?, 0)
  `).run(
    userId,
    params.email.trim().toLowerCase(),
    params.provider,
    params.providerSubject,
    params.suggestedFullName?.trim() || null
  );

  const created = findUserById(db, userId);
  if (!created) {
    throw new AppError(500, 'Не удалось создать пользователя');
  }
  return created;
}

export function updateUserProfile(
  db: DatabaseSync,
  userId: string,
  params: { fullName: string; birthDate: string }
): User {
  db.prepare(`
    UPDATE users
    SET full_name = ?, birth_date = ?
    WHERE id = ?
  `).run(params.fullName.trim(), params.birthDate, userId);

  const updated = findUserById(db, userId);
  if (!updated) {
    throw new AppError(404, 'Пользователь не найден');
  }
  return updated;
}

export function signAuthToken(userId: string, jwtSecret: string): string {
  return jwt.sign({ sub: userId }, jwtSecret, { expiresIn: '14d' });
}

export function verifyAuthToken(token: string, jwtSecret: string): string {
  try {
    const payload = jwt.verify(token, jwtSecret) as { sub?: string };
    if (!payload.sub) {
      throw new AppError(401, 'Недействительная сессия');
    }
    return payload.sub;
  } catch {
    throw new AppError(401, 'Требуется авторизация');
  }
}
