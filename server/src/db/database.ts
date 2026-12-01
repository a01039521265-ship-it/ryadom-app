import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function formatOffsetDays(offsetDays: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

export function createDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      auth_provider TEXT NOT NULL CHECK (auth_provider IN ('google', 'apple')),
      provider_subject TEXT NOT NULL,
      full_name TEXT,
      birth_date TEXT,
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (auth_provider, provider_subject)
    );

    CREATE TABLE IF NOT EXISTS families (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      invite_code TEXT NOT NULL UNIQUE,
      expiring_soon_days INTEGER NOT NULL DEFAULT 30,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS family_members (
      id TEXT PRIMARY KEY,
      family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id)
    );

    CREATE TABLE IF NOT EXISTS kits (
      id TEXT PRIMARY KEY,
      family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS medicines (
      id TEXT PRIMARY KEY,
      kit_id TEXT NOT NULL REFERENCES kits(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'other',
      expires_at TEXT NOT NULL,
      opened_at TEXT,
      pao_days INTEGER,
      quantity TEXT,
      note TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_reads (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      medicine_id TEXT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
      status_type TEXT NOT NULL CHECK (status_type IN ('expiring_soon', 'expired')),
      read_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, medicine_id, status_type)
    );

    CREATE TABLE IF NOT EXISTS shopping_items (
      id TEXT PRIMARY KEY,
      family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      medicine_id TEXT REFERENCES medicines(id) ON DELETE SET NULL,
      target_kit_id TEXT REFERENCES kits(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'other',
      quantity TEXT,
      note TEXT,
      is_bought INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Безопасная миграция для уже существующей локальной БД
  const familyCols = db
    .prepare('PRAGMA table_info(families)')
    .all() as unknown as Array<{ name: string }>;
  if (!familyCols.some((c) => c.name === 'expiring_soon_days')) {
    db.exec('ALTER TABLE families ADD COLUMN expiring_soon_days INTEGER NOT NULL DEFAULT 30;');
  }

  const medicineCols = db
    .prepare('PRAGMA table_info(medicines)')
    .all() as unknown as Array<{ name: string }>;
  if (!medicineCols.some((c) => c.name === 'category')) {
    db.exec("ALTER TABLE medicines ADD COLUMN category TEXT NOT NULL DEFAULT 'other';");
  }
  if (!medicineCols.some((c) => c.name === 'opened_at')) {
    db.exec('ALTER TABLE medicines ADD COLUMN opened_at TEXT;');
  }
  if (!medicineCols.some((c) => c.name === 'pao_days')) {
    db.exec('ALTER TABLE medicines ADD COLUMN pao_days INTEGER;');
  }

  return db;
}

/**
 * Заполняет пустую БД демонстрационной семьёй (код приглашения RYD-2026),
 * чтобы проверяющий мог сразу протестировать готовый список и уведомления.
 */
export function seedDemoDataIfEmpty(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  if (row.count > 0) {
    return;
  }

  const demoUserId = 'demo-user-elena';
  const demoFamilyId = 'demo-family-ivanovy';
  const homeKitId = 'demo-kit-home';
  const travelKitId = 'demo-kit-travel';

  db.prepare(`
    INSERT INTO users (id, email, auth_provider, provider_subject, full_name, birth_date, onboarding_completed)
    VALUES (?, ?, 'google', 'elena.demo@ryadom.local', ?, '1991-05-14', 1)
  `).run(demoUserId, 'elena.demo@ryadom.local', 'Иванова Елена Сергеевна');

  db.prepare(`
    INSERT INTO families (id, name, invite_code, created_by)
    VALUES (?, ?, 'RYD-2026', ?)
  `).run(demoFamilyId, 'Семья Ивановых', demoUserId);

  db.prepare(`
    INSERT INTO family_members (id, family_id, user_id, role)
    VALUES ('demo-member-1', ?, ?, 'owner')
  `).run(demoFamilyId, demoUserId);

  db.prepare(`
    INSERT INTO kits (id, family_id, name, description, created_by)
    VALUES
      (?, ?, 'Домашняя аптечка', 'Верхняя полка шкафа в прихожей', ?),
      (?, ?, 'В дорогу', 'Небольшой дорожный органайзер', ?)
  `).run(homeKitId, demoFamilyId, demoUserId, travelKitId, demoFamilyId, demoUserId);

  const insertMedicine = db.prepare(`
    INSERT INTO medicines (id, kit_id, name, category, expires_at, opened_at, pao_days, quantity, note, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertMedicine.run(
    'demo-med-1',
    homeKitId,
    'Ибупрофен 400 мг',
    'pain_fever',
    formatOffsetDays(180),
    null,
    null,
    '16 таб.',
    'При головной боли и температуре',
    demoUserId
  );
  insertMedicine.run(
    'demo-med-2',
    homeKitId,
    'Капли в нос Ксилометазолин',
    'cold',
    formatOffsetDays(260),
    formatOffsetDays(-21),
    30,
    '1 флакон',
    'После вскрытия годен 30 дней',
    demoUserId
  );
  insertMedicine.run(
    'demo-med-3',
    homeKitId,
    'Мазь от ушибов',
    'first_aid',
    formatOffsetDays(-12),
    null,
    null,
    '1 тюбик',
    'Нужно заменить на новую',
    demoUserId
  );
  insertMedicine.run(
    'demo-med-4',
    travelKitId,
    'Антигистаминный препарат',
    'allergy',
    formatOffsetDays(22),
    null,
    null,
    '10 таб.',
    'От аллергии в поездках',
    demoUserId
  );

  db.prepare(`
    INSERT INTO shopping_items (id, family_id, medicine_id, target_kit_id, name, category, quantity, note, created_by)
    VALUES ('demo-shop-1', ?, 'demo-med-3', ?, 'Мазь от ушибов', 'first_aid', '1 тюбик', 'Замена просроченной', ?)
  `).run(demoFamilyId, homeKitId, demoUserId);
}
