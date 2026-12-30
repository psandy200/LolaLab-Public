import { describe, expect, it } from 'vitest';
import { describeCron, nextRuns, parseCron } from './cron';


describe('parseCron', () => {
  it('accepts standard expressions', () => {
    for (const e of ['* * * * *', '0 3 * * *', '*/15 * * * *', '0-30/10 1,13 * 1-6 1-5', '0 0 * * 7']) {
      expect(parseCron(e).ok, e).toBe(true);
    }
  });


  it.each([
    ['', '5 fields'],
    ['* * * *', '5 fields'],
    ['60 * * * *', 'minute'],
    ['* 24 * * *', 'hour'],
    ['* * 0 * *', 'day of month'],
    ['* * * 13 *', 'month'],
    ['*/0 * * * *', 'Step'],
    ['5-1 * * * *', 'reversed'],
    ['a * * * *', 'Invalid value'],
    ['1,,2 * * * *', 'Empty'],
  ])('rejects %j', (expr, message) => {
    const r = parseCron(expr);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(message);
  });


  it('expands steps and treats 7 as Sunday', () => {
    const r = parseCron('*/20 * * * 7');
    expect(r.ok && [...r.value.minutes]).toEqual([0, 20, 40]);
    expect(r.ok && [...r.value.daysOfWeek]).toEqual([0]);
  });
});


describe('nextRuns', () => {
  const from = new Date(2026, 10, 6, 14, 37, 12).getTime(); // Fri 6 Nov 2026 14:37 local


  it('finds the next daily run', () => {
    const [next] = nextRuns('0 3 * * *', from, 1);
    expect(new Date(next as number)).toEqual(new Date(2026, 10, 7, 3, 0, 0));
  });


  it('returns strictly increasing quarter-hour runs', () => {
    const runs = nextRuns('*/15 * * * *', from, 3).map((t) => new Date(t).getMinutes());
    expect(runs).toEqual([45, 0, 15]);
  });


  it('uses OR semantics when both day-of-month and day-of-week are restricted', () => {
    // 1st of the month OR Monday
    const runs = nextRuns('0 0 1 * 1', from, 2).map((t) => new Date(t));
    expect(runs[0]).toEqual(new Date(2026, 10, 9, 0, 0)); // Monday 9 Nov
    expect(runs[1]).toEqual(new Date(2026, 10, 16, 0, 0));
  });


  it('returns nothing for invalid expressions', () => {
    expect(nextRuns('bad', from)).toEqual([]);
  });
});


describe('describeCron', () => {
  it('describes common expressions', () => {
    expect(describeCron('0 3 * * *')).toBe('Daily at 03:00');
    expect(describeCron('30 7 * * *')).toBe('Daily at 07:30');
    expect(describeCron('*/10 * * * *')).toBe('Every 10 minutes');
    expect(describeCron('5 4 1 2 *')).toBe('Cron: 5 4 1 2 *');
  });
});
