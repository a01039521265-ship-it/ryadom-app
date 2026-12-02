import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { DEFAULT_JWT_SECRET, validateProductionConfig } from '../src/config.js';
import { createDatabase } from '../src/db/database.js';

function offsetDate(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function createTestServer(overrides?: {
  clientDistPath?: string;
  authRateLimitMax?: number;
}) {
  const db = await createDatabase(':memory:');
  const app = createApp(db, {
    jwtSecret: 'test-secret-strong-enough',
    clientOrigin: 'http://localhost:5173',
    isProduction: false,
    clientDistPath: overrides?.clientDistPath,
    authRateLimitMax: overrides?.authRateLimitMax ?? 100,
    expiringSoonDays: 30,
    googleClientId: '',
    googleClientSecret: '',
    googleCallbackUrl: 'http://localhost:4000/api/auth/google/callback',
  });

  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  const rootUrl = `http://127.0.0.1:${port}`;
  const baseUrl = `${rootUrl}/api`;

  return {
    rootUrl,
    baseUrl,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

class CookieClient {
  private cookie = '';

  constructor(private readonly baseUrl: string) {}

  getCookieHeader(): string {
    return this.cookie;
  }

  async request<T = unknown>(
    path: string,
    init: RequestInit = {}
  ): Promise<{ status: number; data: T }> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    };
    if (this.cookie) {
      headers.Cookie = this.cookie;
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers,
    });

    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      this.cookie = setCookie.split(';')[0];
    }

    const data = (await res.json()) as T;
    return { status: res.status, data };
  }
}

test('full family sharing, medicine expiry notifications, and family isolation', async () => {
  const srv = await createTestServer();
  try {
    const userA = new CookieClient(srv.baseUrl);
    const userB = new CookieClient(srv.baseUrl);
    const userC = new CookieClient(srv.baseUrl);

    // 1. Пользователь А регистрируется по логину и паролю и заполняет анкету с созданием семьи
    const loginA = await userA.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ login: 'anna_smirnova', password: 'secret-password-1' }),
    });
    assert.equal(loginA.status, 201);

    const onboardA = await userA.request<{
      user: { onboardingCompleted: boolean; fullName: string };
      family: { id: string; inviteCode: string; name: string };
    }>('/onboarding', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Смирнова Анна Петровна',
        birthDate: '1993-04-12',
        familyName: 'Семья Смирновых',
      }),
    });
    assert.equal(onboardA.status, 200);
    assert.equal(onboardA.data.user.onboardingCompleted, true);
    const inviteCode = onboardA.data.family.inviteCode;
    assert.match(inviteCode, /^RYD-[A-Z0-9]{4}$/);

    // 2. Пользователь А создаёт новую аптечку и добавляет препараты
    const kitRes = await userA.request<{ kit: { id: string; name: string } }>('/kits', {
      method: 'POST',
      body: JSON.stringify({ name: 'На дачу', description: 'Коробка на кухне' }),
    });
    assert.equal(kitRes.status, 201);
    const kitId = kitRes.data.kit.id;

    const medSoonRes = await userA.request<{ medicine: { id: string; status: string } }>(
      `/kits/${kitId}/medicines`,
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Супрастин',
          expiresAt: offsetDate(10),
          quantity: '10 таб.',
        }),
      }
    );
    assert.equal(medSoonRes.status, 201);
    assert.equal(medSoonRes.data.medicine.status, 'expiring_soon');

    const medOkRes = await userA.request<{ medicine: { id: string; status: string } }>(
      `/kits/${kitId}/medicines`,
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Парацетамол',
          expiresAt: offsetDate(120),
        }),
      }
    );
    assert.equal(medOkRes.status, 201);
    assert.equal(medOkRes.data.medicine.status, 'ok');

    // 3. Пользователь Б регистрируется и присоединяется к семье по inviteCode
    const regB = await userB.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ login: 'ivan@example.com', password: 'secret-password-2' }),
    });
    assert.equal(regB.status, 201);
    const onboardB = await userB.request<{ family: { id: string }; role: string }>(
      '/onboarding',
      {
        method: 'POST',
        body: JSON.stringify({
          fullName: 'Смирнов Иван Олегович',
          birthDate: '1990-08-21',
          inviteCode,
        }),
      }
    );
    assert.equal(onboardB.status, 200);
    assert.equal(onboardB.data.family.id, onboardA.data.family.id);
    assert.equal(onboardB.data.role, 'member');

    // 4. Пользователь Б видит аптечку, препараты и уведомление о скором истечении
    const kitsB = await userB.request<{ kits: Array<{ id: string; name: string }> }>('/kits');
    assert.equal(kitsB.status, 200);
    assert.ok(kitsB.data.kits.some((k) => k.id === kitId && k.name === 'На дачу'));

    const searchB = await userB.request<{ medicines: Array<{ name: string; kitName: string }> }>(
      '/medicines?q=Супрастин'
    );
    assert.equal(searchB.status, 200);
    assert.equal(searchB.data.medicines.length, 1);
    assert.equal(searchB.data.medicines[0].kitName, 'На дачу');

    const notifB = await userB.request<{
      items: Array<{ id: string; medicineName: string; isRead: boolean }>;
      unreadCount: number;
    }>('/notifications');
    assert.equal(notifB.status, 200);
    assert.equal(notifB.data.unreadCount, 1);
    assert.equal(notifB.data.items[0].medicineName, 'Супрастин');

    // Отметка уведомления прочитанным у Б не мешает базе и корректно сохраняется
    const readRes = await userB.request<{ unreadCount: number }>('/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ ids: [notifB.data.items[0].id] }),
    });
    assert.equal(readRes.status, 200);
    assert.equal(readRes.data.unreadCount, 0);

    // 5. Пользователь В из другой семьи не может видеть аптечку семьи Смирновых
    await userC.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ login: 'stranger@example.com', password: 'secret-password-3' }),
    });
    await userC.request('/onboarding', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Петров Олег',
        birthDate: '1988-01-05',
        familyName: 'Чужая семья',
      }),
    });

    const forbiddenKit = await userC.request(`/kits/${kitId}/medicines`);
    assert.equal(forbiddenKit.status, 404);
  } finally {
    await srv.close();
  }
});

test('medicine transfer across kits, notification reset, kit cascade delete, and validation', async () => {
  const srv = await createTestServer();
  try {
    const user = new CookieClient(srv.baseUrl);
    await user.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ login: 'owner@example.com', password: 'secret-password-4' }),
    });

    // Некорректная дата рождения и несуществующий код приглашения
    const badOnboarding = await user.request('/onboarding', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Тестов Тест',
        birthDate: '2999-01-01',
      }),
    });
    assert.equal(badOnboarding.status, 400);

    const missingCode = await user.request('/onboarding', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Тестов Тест',
        birthDate: '1992-03-15',
        inviteCode: 'RYD-NOPE',
      }),
    });
    assert.equal(missingCode.status, 404);

    await user.request('/onboarding', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Тестов Тест',
        birthDate: '1992-03-15',
        familyName: 'Тестовая семья',
      }),
    });

    const kitsRes = await user.request<{ kits: Array<{ id: string; name: string }> }>('/kits');
    const homeKitId = kitsRes.data.kits[0].id;

    const secondKitRes = await user.request<{ kit: { id: string } }>('/kits', {
      method: 'POST',
      body: JSON.stringify({ name: 'В дорогу' }),
    });
    const travelKitId = secondKitRes.data.kit.id;

    // Добавляем препарат с истекающим сроком и читаем уведомление
    const medRes = await user.request<{ medicine: { id: string; kitId: string } }>(
      `/kits/${homeKitId}/medicines`,
      {
        method: 'POST',
        body: JSON.stringify({ name: 'Нурофен', expiresAt: offsetDate(5) }),
      }
    );
    const medId = medRes.data.medicine.id;

    const notifBefore = await user.request<{
      items: Array<{ id: string }>;
      unreadCount: number;
    }>('/notifications');
    assert.equal(notifBefore.data.unreadCount, 1);

    await user.request('/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ ids: [notifBefore.data.items[0].id] }),
    });

    // Переносим препарат в другую аптечку и обновляем срок годности -> notification_reads сбрасывается
    const moved = await user.request<{ medicine: { kitId: string; kitName: string } }>(
      `/medicines/${medId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ kitId: travelKitId, expiresAt: offsetDate(3) }),
      }
    );
    assert.equal(moved.status, 200);
    assert.equal(moved.data.medicine.kitId, travelKitId);
    assert.equal(moved.data.medicine.kitName, 'В дорогу');

    const notifAfter = await user.request<{ unreadCount: number }>('/notifications');
    assert.equal(notifAfter.data.unreadCount, 1);

    // Удаление аптечки каскадно удаляет препараты
    const delKit = await user.request(`/kits/${travelKitId}`, { method: 'DELETE' });
    assert.equal(delKit.status, 200);

    const searchAfter = await user.request<{ medicines: unknown[] }>('/medicines');
    assert.equal(searchAfter.data.medicines.length, 0);
  } finally {
    await srv.close();
  }
});

test('profile edit, family settings, member removal, leave family, and SSE updates', async () => {
  const srv = await createTestServer();
  try {
    const owner = new CookieClient(srv.baseUrl);
    const member = new CookieClient(srv.baseUrl);

    await owner.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ login: 'fam-owner', password: 'secret-password-5' }),
    });
    const onboardOwner = await owner.request<{
      family: { id: string; inviteCode: string };
    }>('/onboarding', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Орлова Мария',
        birthDate: '1990-02-10',
        familyName: 'Орловы',
      }),
    });

    // Редактирование профиля и настроек семьи (порог 10 дней)
    const mePatch = await owner.request<{ user: { fullName: string } }>('/me', {
      method: 'PATCH',
      body: JSON.stringify({ fullName: 'Орлова Мария Игоревна', birthDate: '1990-02-10' }),
    });
    assert.equal(mePatch.status, 200);
    assert.equal(mePatch.data.user.fullName, 'Орлова Мария Игоревна');

    const famPatch = await owner.request<{
      family: { name: string; expiringSoonDays: number };
    }>('/family', {
      method: 'PATCH',
      body: JSON.stringify({ name: 'Семья Орловых', expiringSoonDays: 10 }),
    });
    assert.equal(famPatch.status, 200);
    assert.equal(famPatch.data.family.expiringSoonDays, 10);

    // Второй участник присоединяется и подписывается на SSE
    await member.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ login: 'fam-member', password: 'secret-password-6' }),
    });
    const onboardMember = await member.request<{ user: { id: string } }>('/onboarding', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Орлов Денис',
        birthDate: '1989-11-01',
        inviteCode: onboardOwner.data.family.inviteCode,
      }),
    });
    const memberUserId = onboardMember.data.user.id;

    // Проверка SSE-потока при создании аптечки владельцем
    const controller = new AbortController();
    const sseRes = await fetch(`${srv.baseUrl}/events`, {
      headers: { Cookie: member.getCookieHeader() },
      signal: controller.signal,
    });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body!.getReader();
    const decoder = new TextDecoder();

    // Читаем initial event: connected
    const firstChunk = await reader.read();
    assert.match(decoder.decode(firstChunk.value), /event: connected/);

    // Владелец создаёт аптечку -> участник получает family_update по SSE
    await owner.request('/kits', {
      method: 'POST',
      body: JSON.stringify({ name: 'Срочная' }),
    });
    const secondChunk = await reader.read();
    assert.match(decoder.decode(secondChunk.value), /event: family_update/);
    controller.abort();

    // Удаление участника владельцем -> у участника сбрасывается онбординг
    const removeRes = await owner.request(`/family/members/${memberUserId}`, {
      method: 'DELETE',
    });
    assert.equal(removeRes.status, 200);

    const memberMe = await member.request<{
      user: { onboardingCompleted: boolean };
      family: unknown;
    }>('/me');
    assert.equal(memberMe.data.user.onboardingCompleted, false);
    assert.equal(memberMe.data.family, null);

    // Владелец выходит из семьи -> семья удаляется, онбординг сбрасывается
    const leaveRes = await owner.request<{ user: { onboardingCompleted: boolean } }>(
      '/family/leave',
      { method: 'POST' }
    );
    assert.equal(leaveRes.status, 200);
    assert.equal(leaveRes.data.user.onboardingCompleted, false);
  } finally {
    await srv.close();
  }
});

test('password registration, login verification, duplicate rejection, and legacy schema migration', async () => {
  const srv = await createTestServer();
  try {
    const client = new CookieClient(srv.baseUrl);

    const regRes = await client.request<{ user: { authProvider: string; email: string } }>(
      '/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({ login: 'Maksim_01', password: 'StrongPassword1' }),
      }
    );
    assert.equal(regRes.status, 201);
    assert.equal(regRes.data.user.authProvider, 'local');
    assert.equal(regRes.data.user.email, 'maksim_01');

    // Повторная регистрация того же логина в другом регистре отклоняется с 409
    const dupRes = await client.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ login: 'maksim_01', password: 'AnotherPassword1' }),
    });
    assert.equal(dupRes.status, 409);

    // Неверный пароль отклоняется с 401
    const badLogin = await client.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ login: 'maksim_01', password: 'wrong-password' }),
    });
    assert.equal(badLogin.status, 401);

    // Успешный вход без учёта регистра логина
    const okLogin = await client.request<{ user: { email: string } }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ login: 'MAKSIM_01', password: 'StrongPassword1' }),
    });
    assert.equal(okLogin.status, 200);
    assert.equal(okLogin.data.user.email, 'maksim_01');

    // Некорректные email-адреса (при наличии @) отклоняются с 400
    for (const badEmail of ['user@', 'user@domain', 'user@mail.r', 'user..name@mail.ru', 'иван@mail.ru']) {
      const badEmailRes = await client.request('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ login: badEmail, password: 'StrongPassword1' }),
      });
      assert.equal(badEmailRes.status, 400, `Expected 400 for ${badEmail}`);
    }

    // Корректный email проходит регистрацию
    const emailReg = await client.request<{ user: { email: string } }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ login: 'Anna.Petrova+kit@sub.example.com', password: 'StrongPassword1' }),
    });
    assert.equal(emailReg.status, 201);
    assert.equal(emailReg.data.user.email, 'anna.petrova+kit@sub.example.com');
  } finally {
    await srv.close();
  }

  // Проверка миграции старой схемы БД (google/apple CHECK) с уже существующими данными
  const { createClient } = await import('@libsql/client');
  const { pathToFileURL } = await import('node:url');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ryadom-mig-'));
  const legacyDbFile = path.join(tmpDir, 'legacy.sqlite');
  try {
    const raw = createClient({ url: pathToFileURL(legacyDbFile).href });
    await raw.executeMultiple(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE users (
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
      CREATE TABLE families (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        invite_code TEXT NOT NULL UNIQUE,
        expiring_soon_days INTEGER NOT NULL DEFAULT 30,
        created_by TEXT NOT NULL REFERENCES users(id),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO users (id, email, auth_provider, provider_subject, full_name, onboarding_completed)
      VALUES ('u-old', 'old@example.com', 'google', 'sub-old', 'Старый Пользователь', 1);
      INSERT INTO families (id, name, invite_code, created_by)
      VALUES ('f-old', 'Старая семья', 'RYD-OLD1', 'u-old');
    `);
    raw.close();

    const migratedDb = await createDatabase(legacyDbFile);
    try {
      await migratedDb.execute(
        "INSERT INTO users (id, email, auth_provider, provider_subject, password_hash) VALUES ('u-new', 'new_user', 'local', 'new_user', 'scrypt:aa:bb')"
      );
      const oldFamily = await migratedDb.queryOne<{ name: string }>(
        "SELECT name FROM families WHERE id = 'f-old'"
      );
      assert.equal(oldFamily?.name, 'Старая семья');
    } finally {
      migratedDb.close();
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    } catch {
      // На Windows нативный SQLite-драйвер может освобождать файл чуть позже закрытия
    }
  }
});

test('categories filter, opened-today PAO expiry, and family shopping list restock flow', async () => {
  const srv = await createTestServer();
  try {
    const userA = new CookieClient(srv.baseUrl);
    const userB = new CookieClient(srv.baseUrl);

    await userA.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ login: 'pao-a@example.com', password: 'secret-password-7' }),
    });
    const onboardA = await userA.request<{ family: { inviteCode: string } }>('/onboarding', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Волкова Светлана',
        birthDate: '1991-06-01',
        familyName: 'Волковы',
      }),
    });

    await userB.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ login: 'pao-b@example.com', password: 'secret-password-8' }),
    });
    await userB.request('/onboarding', {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Волков Артём',
        birthDate: '1989-07-12',
        inviteCode: onboardA.data.family.inviteCode,
      }),
    });

    const kitsRes = await userA.request<{ kits: Array<{ id: string }> }>('/kits');
    const kitId = kitsRes.data.kits[0].id;

    // Добавляем капли со сроком на упаковке +365 дней, но paoDays=14
    const dropsRes = await userA.request<{
      medicine: { id: string; status: string; category: string };
    }>(`/kits/${kitId}/medicines`, {
      method: 'POST',
      body: JSON.stringify({
        name: 'Глазные капли',
        category: 'cold',
        expiresAt: offsetDate(365),
        paoDays: 14,
      }),
    });
    assert.equal(dropsRes.status, 201);
    assert.equal(dropsRes.data.medicine.status, 'ok');
    assert.equal(dropsRes.data.medicine.category, 'cold');

    // Добавляем просроченную мазь категории first_aid
    const creamRes = await userA.request<{ medicine: { id: string } }>(
      `/kits/${kitId}/medicines`,
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Пантенол',
          category: 'first_aid',
          expiresAt: offsetDate(-5),
        }),
      }
    );
    const creamId = creamRes.data.medicine.id;

    // Фильтр по категории cold находит только капли
    const coldSearch = await userB.request<{ medicines: Array<{ name: string }> }>(
      '/medicines?category=cold'
    );
    assert.equal(coldSearch.status, 200);
    assert.equal(coldSearch.data.medicines.length, 1);
    assert.equal(coldSearch.data.medicines[0].name, 'Глазные капли');

    // Пользователь Б нажимает «Вскрыли сегодня» -> срок становится expiring_soon (14 дней)
    const openedRes = await userB.request<{
      medicine: { status: string; expiryReason: string; daysUntilExpiry: number };
    }>(`/medicines/${dropsRes.data.medicine.id}/open`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    assert.equal(openedRes.status, 200);
    assert.equal(openedRes.data.medicine.status, 'expiring_soon');
    assert.equal(openedRes.data.medicine.expiryReason, 'opened');
    assert.equal(openedRes.data.medicine.daysUntilExpiry, 14);

    // Пользователь А добавляет просроченный Пантенол в список покупок
    const addShop = await userA.request<{ item: { id: string; name: string } }>('/shopping', {
      method: 'POST',
      body: JSON.stringify({ medicineId: creamId }),
    });
    assert.equal(addShop.status, 201);
    assert.equal(addShop.data.item.name, 'Пантенол');

    // Дублирование того же препарата в активных покупках возвращает 409
    const dupShop = await userA.request('/shopping', {
      method: 'POST',
      body: JSON.stringify({ medicineId: creamId }),
    });
    assert.equal(dupShop.status, 409);

    // Пользователь Б видит покупку и отмечает «Куплено» с новым сроком годности (+300 дней)
    const listShopB = await userB.request<{
      items: Array<{ id: string }>;
      pendingCount: number;
    }>('/shopping');
    assert.equal(listShopB.data.pendingCount, 1);

    const completeRes = await userB.request<{
      item: { isBought: boolean };
      medicineUpdated: boolean;
    }>(`/shopping/${addShop.data.item.id}/complete`, {
      method: 'POST',
      body: JSON.stringify({ expiresAt: offsetDate(300) }),
    });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.data.item.isBought, true);
    assert.equal(completeRes.data.medicineUpdated, true);

    // Пантенол в аптечке снова имеет статус ok
    const medCheck = await userA.request<{ medicines: Array<{ name: string; status: string }> }>(
      '/medicines?q=Пантенол'
    );
    assert.equal(medCheck.data.medicines[0].status, 'ok');
  } finally {
    await srv.close();
  }
});

test('production config validation, SPA static fallback, API 404, and auth rate limiting', async () => {
  assert.throws(() =>
    validateProductionConfig({ isProduction: true, jwtSecret: DEFAULT_JWT_SECRET })
  );
  assert.throws(() =>
    validateProductionConfig({ isProduction: true, jwtSecret: 'too-short' })
  );
  assert.doesNotThrow(() =>
    validateProductionConfig({
      isProduction: true,
      jwtSecret: 'very-strong-production-secret-1234',
    })
  );

  const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'ryadom-dist-'));
  fs.writeFileSync(
    path.join(tmpDist, 'index.html'),
    '<!doctype html><html><body>Ryadom SPA</body></html>'
  );

  const srv = await createTestServer({
    clientDistPath: tmpDist,
    authRateLimitMax: 2,
  });

  try {
    // Неизвестный /api путь возвращает JSON 404, а не index.html
    const unknownApi = await fetch(`${srv.baseUrl}/does-not-exist`);
    assert.equal(unknownApi.status, 404);
    assert.match(unknownApi.headers.get('content-type') || '', /application\/json/);

    // SPA routes возвращают index.html и security-заголовки
    const spaRes = await fetch(`${srv.rootUrl}/invite/RYD-2026`);
    assert.equal(spaRes.status, 200);
    assert.equal(spaRes.headers.get('x-content-type-options'), 'nosniff');
    assert.match(await spaRes.text(), /Ryadom SPA/);

    // Rate limiter блокирует 3-й запрос на /api/auth/login
    const reqInit: RequestInit = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login: 'rl_user', password: 'some-password' }),
    };
    assert.equal((await fetch(`${srv.baseUrl}/auth/login`, reqInit)).status, 401);
    assert.equal((await fetch(`${srv.baseUrl}/auth/login`, reqInit)).status, 401);
    assert.equal((await fetch(`${srv.baseUrl}/auth/login`, reqInit)).status, 429);
  } finally {
    await srv.close();
    fs.rmSync(tmpDist, { recursive: true, force: true });
  }
});
