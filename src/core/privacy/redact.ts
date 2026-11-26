const FORBIDDEN_FIELDS = new Set([
  'name',
  'membername',
  'conditions',
  'agegroup',
  'ageyears',
  'chathistory',
  'photo',
  'imagedata',
  'image',
  'ledger',
  'profile',
  'household',
  'habits',
]);

export function detectForbiddenFields(payload: unknown, path = ''): string[] {
  const found: string[] = [];
  if (!payload || typeof payload !== 'object') return found;
  if (Array.isArray(payload)) {
    payload.forEach((item, idx) => {
      found.push(...detectForbiddenFields(item, `${path}[${idx}]`));
    });
    return found;
  }
  for (const [key, value] of Object.entries(payload)) {
    const lower = key.toLowerCase();
    const fullPath = path ? `${path}.${key}` : key;
    if (FORBIDDEN_FIELDS.has(lower)) {
      found.push(fullPath);
    }
    if (typeof value === 'string' && value.startsWith('data:image/')) {
      found.push(`${fullPath}(data-url)`);
    }
    if (value && typeof value === 'object') {
      found.push(...detectForbiddenFields(value, fullPath));
    }
  }
  return found;
}

export function allowListPayload<T extends Record<string, unknown>>(
  raw: T,
  allowedKeys: readonly (keyof T)[]
): Partial<T> {
  const safe: Partial<T> = {};
  for (const key of allowedKeys) {
    if (key in raw && raw[key] !== undefined) {
      safe[key] = raw[key];
    }
  }
  const leaks = detectForbiddenFields(safe);
  if (leaks.length > 0) {
    throw new Error(`Privacy guard blocked outbound payload containing: ${leaks.join(', ')}`);
  }
  return safe;
}
