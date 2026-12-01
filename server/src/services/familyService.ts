import crypto from 'node:crypto';
import type { DbClient, DbRunner } from '../db/database.js';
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
    expiringSoonDays: Number(row.expiring_soon_days ?? 30),
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

async function generateInviteCode(db: DbRunner): Promise<string> {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += alphabet[crypto.randomInt(0, alphabet.length)];
    }
    const code = `RYD-${suffix}`;
    const clash = await db.queryOne('SELECT id FROM families WHERE invite_code = ?', [code]);
    if (!clash) {
      return code;
    }
  }
  throw new AppError(500, 'Не удалось сгенерировать код приглашения');
}

export async function getUserFamilyMembership(
  db: DbRunner,
  userId: string
): Promise<{ family: Family; role: FamilyRole } | null> {
  const row = await db.queryOne<FamilyRow & { role: FamilyRole }>(
    `
      SELECT f.*, fm.role
      FROM family_members fm
      JOIN families f ON f.id = fm.family_id
      WHERE fm.user_id = ?
    `,
    [userId]
  );

  if (!row) {
    return null;
  }

  return {
    family: mapFamily(row),
    role: row.role,
  };
}

export async function getFamilyDetails(
  db: DbClient,
  userId: string
): Promise<{ family: Family; role: FamilyRole; members: FamilyMember[] }> {
  const membership = await getUserFamilyMembership(db, userId);
  if (!membership) {
    throw new AppError(404, 'Вы ещё не состоите в семье');
  }

  const rows = await db.queryAll<MemberRow>(
    `
      SELECT fm.*, u.full_name, u.email, u.auth_provider
      FROM family_members fm
      JOIN users u ON u.id = fm.user_id
      WHERE fm.family_id = ?
      ORDER BY CASE WHEN fm.role = 'owner' THEN 0 ELSE 1 END, fm.joined_at ASC
    `,
    [membership.family.id]
  );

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

export async function completeOnboarding(
  db: DbClient,
  params: {
    userId: string;
    fullName: string;
    birthDate: string;
    inviteCode?: string;
    familyName?: string;
  }
): Promise<{ user: User; family: Family; role: FamilyRole }> {
  const user = await findUserById(db, params.userId);
  if (!user) {
    throw new AppError(404, 'Пользователь не найден');
  }

  const existingMembership = await getUserFamilyMembership(db, params.userId);
  const normalizedCode = params.inviteCode?.trim().toUpperCase();

  let targetFamily: Family | null = null;
  let assignedRole: FamilyRole = 'member';

  if (existingMembership) {
    targetFamily = existingMembership.family;
    assignedRole = existingMembership.role;
  } else if (normalizedCode) {
    const familyRow = await db.queryOne<FamilyRow>(
      'SELECT * FROM families WHERE UPPER(invite_code) = ?',
      [normalizedCode]
    );

    if (!familyRow) {
      throw new AppError(404, 'Семья с таким кодом приглашения не найдена');
    }
    targetFamily = mapFamily(familyRow);
    assignedRole = 'member';
  }

  const result = await db.transaction(async (tx) => {
    await tx.execute(
      `
        UPDATE users
        SET full_name = ?, birth_date = ?, onboarding_completed = 1
        WHERE id = ?
      `,
      [params.fullName.trim(), params.birthDate, params.userId]
    );

    if (!existingMembership) {
      if (!targetFamily) {
        const familyId = crypto.randomUUID();
        const inviteCode = await generateInviteCode(tx);
        const name = params.familyName?.trim() || 'Наша семья';

        await tx.execute(
          `
            INSERT INTO families (id, name, invite_code, created_by)
            VALUES (?, ?, ?, ?)
          `,
          [familyId, name, inviteCode, params.userId]
        );

        await tx.execute(
          `
            INSERT INTO kits (id, family_id, name, description, created_by)
            VALUES (?, ?, 'Домашняя аптечка', 'Основной запас лекарств дома', ?)
          `,
          [crypto.randomUUID(), familyId, params.userId]
        );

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

      await tx.execute(
        `
          INSERT INTO family_members (id, family_id, user_id, role)
          VALUES (?, ?, ?, ?)
        `,
        [crypto.randomUUID(), targetFamily.id, params.userId, assignedRole]
      );
    }

    const updatedUser = (await findUserById(tx, params.userId))!;
    return {
      user: updatedUser,
      family: targetFamily!,
      role: assignedRole,
    };
  });

  return result;
}

export async function regenerateInviteCode(
  db: DbClient,
  userId: string
): Promise<Family> {
  const membership = await getUserFamilyMembership(db, userId);
  if (!membership) {
    throw new AppError(404, 'Семья не найдена');
  }
  if (membership.role !== 'owner') {
    throw new AppError(403, 'Только создатель семьи может обновить код приглашения');
  }

  const nextCode = await generateInviteCode(db);
  await db.execute('UPDATE families SET invite_code = ? WHERE id = ?', [
    nextCode,
    membership.family.id,
  ]);

  return {
    ...membership.family,
    inviteCode: nextCode,
  };
}

export async function updateFamily(
  db: DbClient,
  userId: string,
  params: { name?: string; expiringSoonDays?: number }
): Promise<Family> {
  const membership = await getUserFamilyMembership(db, userId);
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

  await db.execute('UPDATE families SET name = ?, expiring_soon_days = ? WHERE id = ?', [
    nextName,
    nextDays,
    membership.family.id,
  ]);

  return {
    ...membership.family,
    name: nextName,
    expiringSoonDays: nextDays,
  };
}

export async function leaveFamily(
  db: DbClient,
  userId: string
): Promise<{ user: User; formerFamilyId: string }> {
  const membership = await getUserFamilyMembership(db, userId);
  if (!membership) {
    throw new AppError(404, 'Вы не состоите в семье');
  }

  const familyId = membership.family.id;

  const updatedUser = await db.transaction(async (tx) => {
    if (membership.role === 'owner') {
      const nextOwner = await tx.queryOne<{ id: string; user_id: string }>(
        `
          SELECT id, user_id
          FROM family_members
          WHERE family_id = ? AND user_id != ?
          ORDER BY joined_at ASC
          LIMIT 1
        `,
        [familyId, userId]
      );

      if (nextOwner) {
        await tx.execute("UPDATE family_members SET role = 'owner' WHERE id = ?", [
          nextOwner.id,
        ]);
        await tx.execute('DELETE FROM family_members WHERE user_id = ?', [userId]);
      } else {
        await tx.execute('DELETE FROM families WHERE id = ?', [familyId]);
      }
    } else {
      await tx.execute('DELETE FROM family_members WHERE user_id = ?', [userId]);
    }

    await tx.execute('DELETE FROM notification_reads WHERE user_id = ?', [userId]);
    await tx.execute('UPDATE users SET onboarding_completed = 0 WHERE id = ?', [userId]);
    return (await findUserById(tx, userId))!;
  });

  return {
    user: updatedUser,
    formerFamilyId: familyId,
  };
}

export async function removeFamilyMember(
  db: DbClient,
  ownerUserId: string,
  targetUserId: string
): Promise<{ familyId: string }> {
  const membership = await getUserFamilyMembership(db, ownerUserId);
  if (!membership) {
    throw new AppError(404, 'Семья не найдена');
  }
  if (membership.role !== 'owner') {
    throw new AppError(403, 'Только создатель семьи может удалять участников');
  }
  if (ownerUserId === targetUserId) {
    throw new AppError(400, 'Чтобы выйти из семьи, используйте кнопку «Выйти из семьи»');
  }

  const target = await db.queryOne(
    'SELECT id FROM family_members WHERE family_id = ? AND user_id = ?',
    [membership.family.id, targetUserId]
  );
  if (!target) {
    throw new AppError(404, 'Участник не найден в вашей семье');
  }

  await db.transaction(async (tx) => {
    await tx.execute('DELETE FROM family_members WHERE family_id = ? AND user_id = ?', [
      membership.family.id,
      targetUserId,
    ]);
    await tx.execute('DELETE FROM notification_reads WHERE user_id = ?', [targetUserId]);
    await tx.execute('UPDATE users SET onboarding_completed = 0 WHERE id = ?', [targetUserId]);
  });

  return { familyId: membership.family.id };
}
