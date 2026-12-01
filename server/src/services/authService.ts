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
  password_hash?: string | null;
  full_name: string | null;
  birth_date: string | null;
  onboarding_completed: number;
  created_at: string;
}

const PASSWORD_KEY_LENGTH = 64;

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, PASSWORD_KEY_LENGTH).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = crypto.scryptSync(password, salt, PASSWORD_KEY_LENGTH);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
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

export async function registerLocalUser(
  db: DbClient,
  params: { login: string; password: string }
): Promise<User> {
  const normalizedLogin = params.login.trim().toLowerCase();
  const existing = await db.queryOne<{ id: string }>(
    "SELECT id FROM users WHERE auth_provider = 'local' AND provider_subject = ?",
    [normalizedLogin]
  );

  if (existing) {
    throw new AppError(409, 'Пользователь с таким логином уже зарегистрирован');
  }

  const userId = crypto.randomUUID();
  const passwordHash = hashPassword(params.password);

  await db.execute(
    `
      INSERT INTO users (
        id,
        email,
        auth_provider,
        provider_subject,
        password_hash,
        onboarding_completed
      )
      VALUES (?, ?, 'local', ?, ?, 0)
    `,
    [userId, normalizedLogin, normalizedLogin, passwordHash]
  );

  const created = await findUserById(db, userId);
  if (!created) {
    throw new AppError(500, 'Не удалось создать пользователя');
  }
  return created;
}

export async function authenticateLocalUser(
  db: DbClient,
  params: { login: string; password: string }
): Promise<User> {
  const normalizedLogin = params.login.trim().toLowerCase();
  const row = await db.queryOne<UserRow>(
    "SELECT * FROM users WHERE auth_provider = 'local' AND provider_subject = ?",
    [normalizedLogin]
  );

  if (!row || !verifyPassword(params.password, row.password_hash)) {
    throw new AppError(401, 'Неверный логин или пароль');
  }

  return mapUserRow(row);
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
