import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { DbClient, DbRunner } from '../db/database.js';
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
    onboardingCompleted: Boolean(Number(row.onboarding_completed)),
    createdAt: row.created_at,
  };
}

export async function findUserById(db: DbRunner, userId: string): Promise<User | null> {
  const row = await db.queryOne<UserRow>('SELECT * FROM users WHERE id = ?', [userId]);
  return row ? mapUserRow(row) : null;
}

export async function findOrCreateOAuthUser(
  db: DbClient,
  params: {
    provider: AuthProvider;
    providerSubject: string;
    email: string;
    suggestedFullName?: string;
  }
): Promise<User> {
  const existing = await db.queryOne<UserRow>(
    'SELECT * FROM users WHERE auth_provider = ? AND provider_subject = ?',
    [params.provider, params.providerSubject]
  );

  if (existing) {
    return mapUserRow(existing);
  }

  const userId = crypto.randomUUID();
  await db.execute(
    `
      INSERT INTO users (id, email, auth_provider, provider_subject, full_name, onboarding_completed)
      VALUES (?, ?, ?, ?, ?, 0)
    `,
    [
      userId,
      params.email.trim().toLowerCase(),
      params.provider,
      params.providerSubject,
      params.suggestedFullName?.trim() || null,
    ]
  );

  const created = await findUserById(db, userId);
  if (!created) {
    throw new AppError(500, 'Не удалось создать пользователя');
  }
  return created;
}

export async function updateUserProfile(
  db: DbClient,
  userId: string,
  params: { fullName: string; birthDate: string }
): Promise<User> {
  await db.execute(
    `
      UPDATE users
      SET full_name = ?, birth_date = ?
      WHERE id = ?
    `,
    [params.fullName.trim(), params.birthDate, userId]
  );

  const updated = await findUserById(db, userId);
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
