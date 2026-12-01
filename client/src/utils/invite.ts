const INVITE_STORAGE_KEY = 'ryadom_pending_invite';

export function savePendingInviteCode(code: string): void {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return;
  try {
    sessionStorage.setItem(INVITE_STORAGE_KEY, normalized);
  } catch {
    // Игнорируем ограничения storage
  }
}

export function getPendingInviteCode(): string | null {
  try {
    return sessionStorage.getItem(INVITE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearPendingInviteCode(): void {
  try {
    sessionStorage.removeItem(INVITE_STORAGE_KEY);
  } catch {
    // Игнорируем ограничения storage
  }
}
