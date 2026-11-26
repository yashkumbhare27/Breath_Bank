import type { PrivacyLogEntry } from '../api/types';

export const PRIVACY_LOG_MAX = 200;

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `priv-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `priv-${Date.now()}`;
}

export function appendPrivacyLog(
  existing: PrivacyLogEntry[],
  entry: Omit<PrivacyLogEntry, 'id' | 'timestamp'>
): PrivacyLogEntry[] {
  const next: PrivacyLogEntry = {
    ...entry,
    id: makeId(),
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  };
  return [next, ...existing].slice(0, PRIVACY_LOG_MAX);
}
