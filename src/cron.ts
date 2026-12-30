/**
 * Minimal 5-field cron parser (minute hour day-of-month month day-of-week).
 * Supports `*`, lists (`1,2`), ranges (`1-5`), steps (`*\/15`, `0-30/5`).
 * Used for validating workflow/backup schedules and previewing next run times.
 * The production scheduler must re-validate server-side; this is a UI aid.
 */


export interface CronFieldSpec {
  name: string;
  min: number;
  max: number;
}


const FIELDS: readonly CronFieldSpec[] = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day of month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12 },
  { name: 'day of week', min: 0, max: 6 },
];


export interface ParsedCron {
  minutes: Set<number>;
  hours: Set<number>;
  daysOfMonth: Set<number>;
  months: Set<number>;
  daysOfWeek: Set<number>;
  domRestricted: boolean;
  dowRestricted: boolean;
}


export type CronParseResult = { ok: true; value: ParsedCron } | { ok: false; error: string };


function parseField(raw: string, spec: CronFieldSpec): Set<number> | string {
  const values = new Set<number>();
  for (const part of raw.split(',')) {
    if (part === '') return `Empty list item in ${spec.name}`;
    const [rangePart, stepPart, extra] = part.split('/');
    if (extra !== undefined || rangePart === undefined) return `Invalid step syntax in ${spec.name}`;
    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart)) return `Invalid step "${stepPart}" in ${spec.name}`;
      step = Number(stepPart);
      if (step < 1) return `Step must be ≥ 1 in ${spec.name}`;
    }
    let lo: number;
    let hi: number;
    if (rangePart === '*') {
      lo = spec.min;
      hi = spec.max;
    } else if (/^\d+-\d+$/.test(rangePart)) {
      const [a, b] = rangePart.split('-').map(Number) as [number, number];
      lo = a;
      hi = b;
      if (lo > hi) return `Range ${rangePart} is reversed in ${spec.name}`;
    } else if (/^\d+$/.test(rangePart)) {
      lo = Number(rangePart);
      hi = stepPart !== undefined ? spec.max : lo;
    } else {
      return `Invalid value "${rangePart}" in ${spec.name}`;
    }
    // Accept 7 as Sunday for day-of-week, normalised to 0.
    const maxAllowed = spec.name === 'day of week' ? 7 : spec.max;
    if (lo < spec.min || hi > maxAllowed) {
      return `${spec.name} must be between ${spec.min} and ${spec.max}`;
    }
    for (let v = lo; v <= hi; v += step) values.add(spec.name === 'day of week' && v === 7 ? 0 : v);
  }
  return values;
}


export function parseCron(expression: string): CronParseResult {
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5 || parts[0] === '') {
    return { ok: false, error: 'Cron expression must have exactly 5 fields: minute hour day month weekday' };
  }
  const sets: Set<number>[] = [];
  for (let i = 0; i < 5; i++) {
    const spec = FIELDS[i] as CronFieldSpec;
    const result = parseField(parts[i] as string, spec);
    if (typeof result === 'string') return { ok: false, error: result };
    sets.push(result);
  }
  const [minutes, hours, daysOfMonth, months, daysOfWeek] = sets as [
    Set<number>,
    Set<number>,
    Set<number>,
    Set<number>,
    Set<number>,
  ];
  return {
    ok: true,
    value: {
      minutes,
      hours,
      daysOfMonth,
      months,
      daysOfWeek,
      domRestricted: parts[2] !== '*',
      dowRestricted: parts[4] !== '*',
    },
  };
}


function dayMatches(cron: ParsedCron, date: Date): boolean {
  const dom = cron.daysOfMonth.has(date.getDate());
  const dow = cron.daysOfWeek.has(date.getDay());
  // Standard cron semantics: if both restricted, either may match.
  if (cron.domRestricted && cron.dowRestricted) return dom || dow;
  if (cron.domRestricted) return dom;
  if (cron.dowRestricted) return dow;
  return true;
}


/**
 * Compute upcoming run times (local time) strictly after `from`.
 * Scans minute-by-minute with day-level skipping; bounded to ~2 years.
 */
export function nextRuns(expression: string, from: number, count = 3): number[] {
  const parsed = parseCron(expression);
  if (!parsed.ok) return [];
  const cron = parsed.value;
  const results: number[] = [];
  const d = new Date(from);
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() + 1);
  const limit = from + 2 * 366 * 86_400_000;
  while (results.length < count && d.getTime() < limit) {
    if (!cron.months.has(d.getMonth() + 1) || !dayMatches(cron, d)) {
      d.setDate(d.getDate() + 1);
      d.setHours(0, 0, 0, 0);
      continue;
    }
    if (!cron.hours.has(d.getHours())) {
      d.setHours(d.getHours() + 1, 0, 0, 0);
      continue;
    }
    if (cron.minutes.has(d.getMinutes())) results.push(d.getTime());
    d.setMinutes(d.getMinutes() + 1);
  }
  return results;
}


const PRESETS: Record<string, string> = {
  '* * * * *': 'Every minute',
  '0 * * * *': 'Hourly, on the hour',
  '0 0 * * *': 'Daily at 00:00',
  '0 3 * * *': 'Daily at 03:00',
  '0 0 * * 0': 'Weekly on Sunday at 00:00',
  '0 0 1 * *': 'Monthly on the 1st at 00:00',
};


/** Short human description for common expressions; falls back to the raw expression. */
export function describeCron(expression: string): string {
  const normalised = expression.trim().replace(/\s+/g, ' ');
  if (PRESETS[normalised]) return PRESETS[normalised];
  const m = /^\*\/(\d+) \* \* \* \*$/.exec(normalised);
  if (m) return `Every ${m[1]} minutes`;
  const daily = /^(\d+) (\d+) \* \* \*$/.exec(normalised);
  if (daily) return `Daily at ${daily[2]?.padStart(2, '0')}:${daily[1]?.padStart(2, '0')}`;
  return `Cron: ${normalised}`;
}
