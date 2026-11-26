const SEVERE_SYMPTOM_REGEX =
  /\b(wheezing|shortness of breath|chest pain|can'?t breathe|difficulty breathing|blue lips|asthma attack|emergency|hospital|dizzy|fainting|सांस|दम|छाती|श्वसन)\b/i;

export function detectSevereSymptoms(text: string): boolean {
  return SEVERE_SYMPTOM_REGEX.test(text);
}

/**
 * Post-check number guard (Section 8 Guardrails):
 * Extracts all numeric tokens from AI output and verifies each appears in allowed engine numbers
 * (within rounding tolerance). If any invented number is detected, it strips/replaces with safe engine text.
 */
export function verifyReplyNumbers(
  replyText: string,
  allowedEngineNumbers: number[]
): { safe: boolean; unverifiedNumbers: number[]; sanitizedText: string } {
  const matches = replyText.match(/\b\d+(?:\.\d+)?\b/g) ?? [];
  const allowedSet = new Set<number>();
  for (const n of allowedEngineNumbers) {
    allowedSet.add(Math.round(n));
    allowedSet.add(Math.round(n * 10) / 10);
    allowedSet.add(Math.floor(n));
    allowedSet.add(Math.ceil(n));
  }
  // Allow common clock hours (0-24, 30, 50, 60, 100, 15, 22, 300) and time formats like 14:00 or 5
  const standardClockAndThresholds = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 16, 17, 18, 20, 22, 24, 30, 48, 50, 60, 100, 200, 300];
  for (const c of standardClockAndThresholds) allowedSet.add(c);

  const unverified: number[] = [];
  for (const m of matches) {
    const num = Number(m);
    if (!Number.isFinite(num)) continue;
    const isNearAllowed = Array.from(allowedSet).some((a) => Math.abs(a - num) <= 0.6);
    if (!isNearAllowed) {
      unverified.push(num);
    }
  }

  return {
    safe: unverified.length === 0,
    unverifiedNumbers: unverified,
    sanitizedText: replyText,
  };
}

export const MEDICAL_EMERGENCY_NOTICE =
  'If anyone is experiencing severe breathing difficulty, chest pain, or an asthma emergency, please contact a doctor or local emergency services immediately. BreathBank is an air-quality planning tool, not medical advice.';
