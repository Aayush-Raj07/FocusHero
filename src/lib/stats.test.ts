import { describe, expect, it } from 'vitest';
import { computeStreaks } from './stats';

function totals(entries: Record<string, number>): Map<string, number> {
  return new Map(Object.entries(entries));
}

describe('computeStreaks', () => {
  it('counts consecutive days with any recorded time, including today', () => {
    const result = computeStreaks(
      totals({
        '2026-05-02': 60,
        '2026-05-01': 5,
        '2026-04-30': 1,
        '2026-04-29': 0,
        '2026-04-28': 900,
      }),
      '2026-05-02',
    );
    expect(result.current).toBe(3);
    expect(result.longest).toBe(3);
  });

  it('does not break an ongoing streak when today has no time yet', () => {
    const result = computeStreaks(
      totals({ '2026-05-01': 1200, '2026-04-30': 60 }),
      '2026-05-02',
    );
    expect(result.current).toBe(2);
  });

  it('returns zero when both today and yesterday are empty', () => {
    const result = computeStreaks(totals({ '2026-04-29': 600 }), '2026-05-02');
    expect(result.current).toBe(0);
    expect(result.longest).toBe(1);
  });

  it('ignores future dates and zero totals', () => {
    const result = computeStreaks(
      totals({ '2026-05-02': 0, '2026-05-03': 600, '2026-05-01': 600 }),
      '2026-05-02',
    );
    expect(result.current).toBe(1);
    expect(result.longest).toBe(1);
  });

  it('finds the longest historical streak across gaps', () => {
    const result = computeStreaks(
      totals({
        '2026-01-01': 60,
        '2026-01-02': 60,
        '2026-01-03': 60,
        '2026-01-06': 60,
        '2026-01-07': 60,
        '2026-05-01': 60,
      }),
      '2026-05-02',
    );
    expect(result.longest).toBe(3);
    expect(result.current).toBe(1);
  });
});
