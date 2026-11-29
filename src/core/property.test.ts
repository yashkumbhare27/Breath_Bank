import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { computeAqiFromPm25 } from './air/aqi';
import { coarsenCoordinates } from './privacy/coarsen';
import { allowListPayload, detectForbiddenFields } from './privacy/redact';
import { detectSevereSymptoms, verifyReplyNumbers } from './ai/guardrails';
import { computeAllowance, computeIndoorConcentration } from './impact/models';

describe('Property-based invariants (fast-check)', () => {
  it('computeAqiFromPm25 is monotonically non-decreasing and bounded in [0, 500]', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 600, noNaN: true }),
        fc.float({ min: 0, max: 600, noNaN: true }),
        (a, b) => {
          const [low, high] = a <= b ? [a, b] : [b, a];
          const resLow = computeAqiFromPm25(low);
          const resHigh = computeAqiFromPm25(high);
          expect(resLow.usAqi).toBeGreaterThanOrEqual(0);
          expect(resHigh.usAqi).toBeLessThanOrEqual(500);
          expect(resHigh.usAqi).toBeGreaterThanOrEqual(resLow.usAqi);
        },
      ),
    );
  });

  it('coarsenCoordinates always produces a valid 15-hex H3 cell and 2-decimal rounded coords', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -85, max: 85, noNaN: true }),
        fc.double({ min: -180, max: 180, noNaN: true }),
        (lat, lon) => {
          const res = coarsenCoordinates(lat, lon);
          expect(res.cell).toMatch(/^[0-9a-f]{15}$/);
          expect(Math.abs(res.coarseLat - lat)).toBeLessThanOrEqual(0.01);
          expect(Math.abs(res.coarseLon - lon)).toBeLessThanOrEqual(0.01);
        },
      ),
    );
  });

  it('allowListPayload strips forbidden personal fields for any input object', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 30 }),
        fc.integer({ min: 1, max: 500 }),
        (name, usAqi) => {
          const scrubbed = allowListPayload(
            {
              cell: '8760b528cffffff',
              usAqi,
              name,
              profile: { name },
              photo: 'data:image/png;base64,abc',
            },
            ['cell', 'usAqi'],
          );
          expect(detectForbiddenFields(scrubbed)).toEqual([]);
          expect(scrubbed).toEqual({ cell: '8760b528cffffff', usAqi });
        },
      ),
    );
  });

  it('computeIndoorConcentration is non-negative and purifier never increases indoor PM2.5', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 0, max: 400, noNaN: true }),
        fc.boolean(),
        fc.integer({ min: 50, max: 600 }),
        fc.integer({ min: 15, max: 120 }),
        (cOut, windowsOpen, cadrM3h, roomVolumeM3) => {
          const withoutPurifier = computeIndoorConcentration({
            cOut,
            windowsOpen,
            purifierOn: false,
            cadrM3h,
            roomVolumeM3,
          });
          const withPurifier = computeIndoorConcentration({
            cOut,
            windowsOpen,
            purifierOn: true,
            cadrM3h,
            roomVolumeM3,
          });
          expect(withPurifier).toBeGreaterThanOrEqual(0);
          expect(withPurifier).toBeLessThanOrEqual(withoutPurifier);
        },
      ),
    );
  });

  it('computeAllowance is always positive for valid member ages', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('child_0_5', 'child_6_12', 'teen', 'adult', 'senior') as fc.Arbitrary<
          'child_0_5' | 'child_6_12' | 'teen' | 'adult' | 'senior'
        >,
        fc.integer({ min: 1, max: 95 }),
        (ageGroup, ageYears) => {
          const res = computeAllowance({
            id: 'm1',
            name: 'Test',
            ageYears,
            ageGroup,
            roleLabel: 'Member',
            conditions: [],
            commuteMode: 'metro',
            commuteKm: 5,
            commuteStartHour: 8,
            outdoorHabits: [],
            windowHabitHours: [7],
            avatarEmoji: '🧑',
          });
          expect(res.allowanceUg).toBeGreaterThan(0);
        },
      ),
    );
  });

  it('detectSevereSymptoms is false for benign air quality questions and verifyReplyNumbers rejects invented numbers', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(
          'When is the cleanest window today?',
          'Should I open windows this afternoon?',
          'How much PM2.5 did I save?',
        ),
        (question) => {
          expect(detectSevereSymptoms(question)).toBe(false);
        },
      ),
    );
    expect(verifyReplyNumbers('Your budget is 999 ug', [195, 42]).safe).toBe(false);
    expect(verifyReplyNumbers('Your budget is 195 ug', [195, 42]).safe).toBe(true);
  });
});
