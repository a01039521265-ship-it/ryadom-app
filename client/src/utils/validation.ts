const EMAIL_LOCAL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const EMAIL_DOMAIN_RE =
  /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}$/;

const DOMAIN_TYPO_MAP: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gimail.com': 'gmail.com',
  'gmail.ru': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.c': 'gmail.com',
  'gmail.om': 'gmail.com',
  'yandx.ru': 'yandex.ru',
  'yadex.ru': 'yandex.ru',
  'yande.ru': 'yandex.ru',
  'yanex.ru': 'yandex.ru',
  'yandex.r': 'yandex.ru',
  'yandex.ry': 'yandex.ru',
  'yandex.ri': 'yandex.ru',
  'yandex.con': 'yandex.ru',
  'ya.r': 'ya.ru',
  'ya.ry': 'ya.ru',
  'mail.r': 'mail.ru',
  'mail.ry': 'mail.ru',
  'mail.ri': 'mail.ru',
  'maill.ru': 'mail.ru',
  'mial.ru': 'mail.ru',
  'mal.ru': 'mail.ru',
  'amil.ru': 'mail.ru',
  'mail.con': 'mail.ru',
  'bk.r': 'bk.ru',
  'bk.ry': 'bk.ru',
  'inbox.r': 'inbox.ru',
  'inbx.ru': 'inbox.ru',
  'list.r': 'list.ru',
  'ramler.ru': 'rambler.ru',
  'rambelr.ru': 'rambler.ru',
  'rambler.r': 'rambler.ru',
  'iclod.com': 'icloud.com',
  'icluod.com': 'icloud.com',
  'icloud.con': 'icloud.com',
  'icloud.c': 'icloud.com',
  'icloud.ru': 'icloud.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'hotmal.com': 'hotmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
};

export function isStrictEmail(value: string): boolean {
  const parts = value.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || !domain || local.length > 64 || domain.length > 253) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!EMAIL_LOCAL_RE.test(local)) return false;
  return EMAIL_DOMAIN_RE.test(domain);
}

export function validateLoginInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return 'Введите логин или email.';
  }
  if (/\s/.test(trimmed)) {
    return 'Логин и email не должны содержать пробелы.';
  }
  if (trimmed.includes('@')) {
    if (!isStrictEmail(trimmed)) {
      return 'Укажите корректный email (например, name@example.com).';
    }
    if (trimmed.length > 80) {
      return 'Email слишком длинный (максимум 80 символов).';
    }
    return null;
  }
  if (trimmed.length < 3) {
    return 'Логин должен содержать минимум 3 символа.';
  }
  if (trimmed.length > 80) {
    return 'Логин слишком длинный (максимум 80 символов).';
  }
  return null;
}

export function suggestEmailCorrection(raw: string): string | null {
  const trimmed = raw.trim();
  const parts = trimmed.split('@');
  if (parts.length !== 2) return null;
  const [local, domainRaw] = parts;
  if (!local || !domainRaw) return null;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return null;
  if (!EMAIL_LOCAL_RE.test(local)) return null;

  const domain = domainRaw.toLowerCase();
  const mapped = DOMAIN_TYPO_MAP[domain];
  if (mapped) {
    return `${local}@${mapped}`;
  }
  if (domain.endsWith('.con') && domain.length > 4) {
    return `${local}@${domain.slice(0, -4)}.com`;
  }
  return null;
}
