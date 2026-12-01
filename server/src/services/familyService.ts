import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { AuthProvider, Family, FamilyMember, FamilyRole, User } from '../types/domain.js';
import { AppError } from '../utils/errors.js';
import { findUserById } from './authService.js';

interface FamilyRow {
  id: string;
  name: string;
  invite_code: string;
  expiring_soon_days: number;
  created_by: string;
  created_at: string;
}

interface MemberRow {
  id: string;
  family_id: string;
  user_id: string;
  role: FamilyRole;
  joined_at: string;
  full_name: string | null;
  email: string;
  auth_provider: AuthProvider;
}

function mapFamily(row: FamilyRow): Family {
  return {
    id: row.id,
    name: row.name,
    inviteCode: row.invite_code,
    expiringSoonDays: row.expiring_soon_days ?? 30,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

function generateInviteCode(db: DatabaseSync): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += alphabet[crypto.randomInt(0, alphabet.length)];
    }
    const code = `RYD-${suffix}`;
    const clash = db.prepare('SELECT id FROM families WHERE invite_code = ?').get(code);
    if (!clash) {
      return code;
    }
  }
  throw new AppError(500, 'Не удалось сгенерировать код приглашения');
}

export function getUserFamilyMembership(
  db: DatabaseSync,
  userId: string
): { family: Family; role: FamilyRole } | null {
  const row = db
    .prepare(`
      SELECT f.*, fm.role
      FROM family_members fm
      JOIN families f ON f.id = fm.family_id
      WHERE fm.user_id = ?
    `)
    .get(userId) as (FamilyRow & { role: FamilyRole }) | undefined;

  if (!row) {
    return null;
  }

  return {
    family: mapFamily(row),
    role: row.role,
  };
}

export function getFamilyDetails(
  db: DatabaseSync,
  userId: string
): { family: Family; role: FamilyRole; members: FamilyMember[] } {
  const membership = getUserFamilyMembership(db, userId);
  if (!membership) {
    throw new AppError(404, 'Вы ещё не состоите в семье');
  }

  const rows = db
    .prepare(`
      SELECT fm.*, u.full_name, u.email, u.auth_provider
      FROM family_members fm
      JOIN users u ON u.id = fm.user_id
      WHERE fm.family_id = ?
      ORDER BY CASE WHEN fm.role = 'owner' THEN 0 ELSE 1 END, fm.joined_at ASC
    `)
    .all(membership.family.id) as unknown as MemberRow[];

  const members: FamilyMember[] = rows.map((row) => ({
    id: row.id,
    familyId: row.family_id,
    userId: row.user_id,
    role: row.role,
    joinedAt: row.joined_at,
    fullName: row.full_name || row.email,
    email: row.email,
    authProvider: row.auth_provider,
  }));

  return {
    family: membership.family,
    role: membership.role,
    members,
  };
}

export function completeOnboarding(
  db: DatabaseSync,
  params: {
    userId: string;
    fullName: string;
    birthDate: string;
    inviteCode?: string;
    familyName?: string;
  }
): { user: User; family: Family; role: FamilyRole } {
  const user = findUserById(db, params.userId);
  if (!user) {
    throw new AppError(404, 'Пользователь не найден');
  }

  const existingMembership = getUserFamilyMembership(db, params.userId);
  const normalizedCode = params.inviteCode?.trim().toUpperCase();

  let targetFamily: Family | null = null;
  let assignedRole: FamilyRole = 'member';

  if (existingMembership) {
    // Пользователь уже в семье — просто обновляем анкету
    targetFamily = existingMembership.family;
    assignedRole = existingMembership.role;
  } else if (normalizedCode) {
    const familyRow = db
      .prepare('SELECT * FROM families WHERE UPPER(invite_code) = ?')
      .get(normalizedCode) as FamilyRow | undefined;

    if (!familyRow) {
      throw new AppError(404, 'Семья с таким кодом приглашения не найдена');
    }
    targetFamily = mapFamily(familyRow);
    assignedRole = 'member';
  }

  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE users
      SET full_name = ?, birth_date = ?, onboarding_completed = 1
      WHERE id = ?
    `).run(params.fullName.trim(), params.birthDate, params.userId);

    if (!existingMembership) {
      if (!targetFamily) {
        const familyId = crypto.randomUUID();
        const inviteCode = generateInviteCode(db);
        const name = params.familyName?.trim() || 'Наша семья';

        db.prepare(`
          INSERT INTO families (id, name, invite_code, created_by)
          VALUES (?, ?, ?, ?)
        `).run(familyId, name, inviteCode, params.userId);

        // Создаём стартовую аптечку для новой семьи, чтобы экран не был пустым
        db.prepare(`
          INSERT INTO kits (id, family_id, name, description, created_by)
          VALUES (?, ?, 'Домашняя аптечка', 'Основной запас лекарств дома', ?)
        `).run(crypto.randomUUID(), familyId, params.userId);

        targetFamily = {
          id: familyId,
          name,
          inviteCode,
          expiringSoonDays: 30,
          createdBy: params.userId,
          createdAt: new Date().toISOString(),
        };
        assignedRole = 'owner';
      }

      db.prepare(`
        INSERT INTO family_members (id, family_id, user_id, role)
        VALUES (?, ?, ?, ?)
      `).run(crypto.randomUUID(), targetFamily.id, params.userId, assignedRole);
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updatedUser = findUserById(db, params.userId)!;
  return {
    user: updatedUser,
    family: targetFamily!,
    role: assignedRole,
  };
}

export function regenerateInviteCode(db: DatabaseSync, userId: string): Family {
  const membership = getUserFamilyMembership(db, userId);
  if (!membership) {
    throw new AppError(404, 'Семья не найдена');
  }
  if (membership.role !== 'owner') {
    throw new AppError(403, 'Только создатель семьи может обновить код приглашения');
  }

  const nextCode = generateInviteCode(db);
  db.prepare('UPDATE families SET invite_code = ? WHERE id = ?').run(
    nextCode,
    membership.family.id
  );

  return {
    ...membership.family,
    inviteCode: nextCode,
  };
}

export function updateFamily(
  db: DatabaseSync,
  userId: string,
  params: { name?: string; expiringSoonDays?: number }
): Family {
  const membership = getUserFamilyMembership(db, userId);
  if (!membership) {
    throw new AppError(404, 'Семья не найдена');
  }
  if (membership.role !== 'owner') {
    throw new AppError(403, 'Только создатель семьи может менять настройки семьи');
  }

  const nextName = params.name !== undefined ? params.name.trim() : membership.family.name;
  const nextDays =
    params.expiringSoonDays !== undefined
      ? params.expiringSoonDays
      : membership.family.expiringSoonDays;

  db.prepare('UPDATE families SET name = ?, expiring_soon_days = ? WHERE id = ?').run(
    nextName,
    nextDays,
    membership.family.id
  );

  return {
    ...membership.family,
    name: nextName,
    expiringSoonDays: nextDays,
  };
}

export function leaveFamily(db: DatabaseSync, userId: string): {
  user: User;
  formerFamilyId: string;
} {
  const membership = getUserFamilyMembership(db, userId);
  if (!membership) {
    throw new AppError(404, 'Вы не состоите в семье');
  }

  const familyId = membership.family.id;

  db.exec('BEGIN');
  try {
    if (membership.role === 'owner') {
      const nextOwner = db
        .prepare(`
          SELECT id, user_id
          FROM family_members
          WHERE family_id = ? AND user_id != ?
          ORDER BY joined_at ASC
          LIMIT 1
        `)
        .get(familyId, userId) as { id: string; user_id: string } | undefined;

      if (nextOwner) {
        db.prepare("UPDATE family_members SET role = 'owner' WHERE id = ?").run(nextOwner.id);
        db.prepare('DELETE FROM family_members WHERE user_id = ?').run(userId);
      } else {
        // Если владелец был единственным участником, удаляем пустую семью и её аптечки
        db.prepare('DELETE FROM families WHERE id = ?').run(familyId);
      }
    } else {
      db.prepare('DELETE FROM family_members WHERE user_id = ?').run(userId);
    }

    db.prepare('DELETE FROM notification_reads WHERE user_id = ?').run(userId);
    db.prepare('UPDATE users SET onboarding_completed = 0 WHERE id = ?').run(userId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    user: findUserById(db, userId)!,
    formerFamilyId: familyId,
  };
}

export function removeFamilyMember(
  db: DatabaseSync,
  ownerUserId: string,
  targetUserId: string
): { familyId: string } {
  const membership = getUserFamilyMembership(db, ownerUserId);
  if (!membership) {
    throw new AppError(404, 'Семья не найдена');
  }
  if (membership.role !== 'owner') {
    throw new AppError(403, 'Только создатель семьи может удалять участников');
  }
  if (ownerUserId === targetUserId) {
    throw new AppError(400, 'Чтобы выйти из семьи, используйте кнопку «Выйти из семьи»');
  }

  const target = db
    .prepare('SELECT id FROM family_members WHERE family_id = ? AND user_id = ?')
    .get(membership.family.id, targetUserId);
  if (!target) {
    throw new AppError(404, 'Участник не найден в вашей семье');
  }

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM family_members WHERE family_id = ? AND user_id = ?').run(
      membership.family.id,
      targetUserId
    );
    db.prepare('DELETE FROM notification_reads WHERE user_id = ?').run(targetUserId);
    db.prepare('UPDATE users SET onboarding_completed = 0 WHERE id = ?').run(targetUserId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { familyId: membership.family.id };
}
