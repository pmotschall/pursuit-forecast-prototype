/**
 * Where the billed revenue came from, and the two refusals that matter:
 * utilisation never invents a denominator, and the rate gap is never netted.
 */
import { describe, expect, it } from 'vitest';
import { MONTHS } from '../src/domain/months';
import type { Grade, TimeEntry } from '../src/domain/burn';
import {
  rateGaps, revenueBy, revenueByMonth, totals, utilisation,
  type CapacityEntry, type RateCardEntry,
} from '../src/domain/revenue';

const t = (id: string, nm: string, gr: Grade, cc: string, m: number, hrs: number, amt: number): TimeEntry =>
  ({ personId: id, personName: nm, grade: gr, costCentre: cc, monthIndex: m, hours: hrs, amount: amt });

/** Two cost centres, four people, three months. Rates deliberately uneven. */
const ENTRIES: TimeEntry[] = [
  t('smd','M. Ortega','SMD','410',0, 4, 2400), t('smd','M. Ortega','SMD','410',1, 3, 1800),
  t('mgr','D. Alvarez','Manager','410',0, 60, 18000), t('mgr','D. Alvarez','Manager','410',1, 70, 21000),
  t('as','R. Iqbal','Associate','410',0, 80, 16000), t('as','R. Iqbal','Associate','410',1,100, 20000),
  t('an','T. Oyelaran','Analyst','420',0, 90, 13500), t('an','T. Oyelaran','Analyst','420',1,110, 16500),
];
const CARD: RateCardEntry[] = [
  { personId:'smd', standardRate:600 }, { personId:'mgr', standardRate:350 },
  { personId:'as', standardRate:200 },
  // T. Oyelaran deliberately absent: a secondee whose rate never reached the card.
];

describe('totals and breakdowns', () => {
  it('totals hours, amount and the realised rate', () => {
    const r = totals(ENTRIES);
    expect(r.hours).toBe(517);
    expect(r.amount).toBe(109200);
    expect(r.realisedRate).toBe(211.22);
  });

  it('returns a null rate rather than zero or NaN when there are no hours', () => {
    expect(totals([]).realisedRate).toBeNull();
  });

  it('breaks revenue down by cost centre, biggest first, with shares summing to 1', () => {
    const by = revenueBy(ENTRIES, 'costCentre');
    expect(by.map((s) => s.key)).toEqual(['410', '420']);
    expect(by[0].amount).toBe(79200);
    expect(by[1].amount).toBe(30000);
    expect(by.reduce((a, s) => a + s.share, 0)).toBeCloseTo(1, 2);
  });

  it('breaks revenue down by person and by grade', () => {
    expect(revenueBy(ENTRIES, 'person')[0].label).toBe('D. Alvarez');
    expect(revenueBy(ENTRIES, 'grade').map((s) => s.key))
      .toEqual(['Manager', 'Associate', 'Analyst', 'SMD']);
  });

  it('groups people by id, never by name', () => {
    // Two different people who share a name must not be merged.
    const dup = [t('a','J. Smith','Manager','410',0,10,3000), t('b','J. Smith','Analyst','410',0,10,1500)];
    expect(revenueBy(dup, 'person')).toHaveLength(2);
  });

  it('gives a month series aligned with the fiscal year', () => {
    const m = revenueByMonth(ENTRIES);
    expect(m).toHaveLength(MONTHS.length);
    expect(m[0]).toBe(49900);
    expect(m[2]).toBe(0);
    expect(m.reduce((a, b) => a + b, 0)).toBe(109200);
  });

  it('throws on a month outside the year rather than dropping the revenue', () => {
    expect(() => revenueByMonth([t('x','X','Analyst','410',99,1,1)])).toThrow(/month index/i);
  });
});

describe('rateGaps -- the gap is reported, never netted away', () => {
  it('shows standard and realised side by side with the value forgone', () => {
    const g = rateGaps(ENTRIES, CARD).find((x) => x.personId === 'as')!;
    expect(g.standardRate).toBe(200);
    expect(g.realisedRate).toBe(200);     // billed exactly at card
    expect(g.gapPerHour).toBe(0);
    expect(g.valueForgone).toBe(0);
  });

  it('quantifies a discount in money, which is the number finance asks for', () => {
    const g = rateGaps(ENTRIES, CARD).find((x) => x.personId === 'smd')!;
    expect(g.standardRate).toBe(600);
    expect(g.realisedRate).toBe(600);
    const mg = rateGaps(ENTRIES, CARD).find((x) => x.personId === 'mgr')!;
    expect(mg.realisedRate).toBe(300);    // billed under a 350 card
    expect(mg.gapPerHour).toBe(50);
    expect(mg.gapPct).toBe(0.14);
    expect(mg.valueForgone).toBe(6500);   // 50 x 130 hours
  });

  it('keeps a person with no rate card, with nulls, rather than dropping them', () => {
    const g = rateGaps(ENTRIES, CARD).find((x) => x.personId === 'an')!;
    expect(g).toBeDefined();
    expect(g.standardRate).toBeNull();
    expect(g.realisedRate).toBe(150);     // still knowable from what was billed
    expect(g.gapPerHour).toBeNull();
    expect(g.valueForgone).toBeNull();
  });

  it('orders by value forgone, so the biggest leak is first', () => {
    expect(rateGaps(ENTRIES, CARD)[0].personId).toBe('mgr');
  });
});

describe('utilisation -- refuses to invent a denominator', () => {
  const full: CapacityEntry[] = [
    { personId:'mgr', monthIndex:0, availableHours:150 }, { personId:'mgr', monthIndex:1, availableHours:150 },
    { personId:'as', monthIndex:0, availableHours:160 },  { personId:'as', monthIndex:1, availableHours:160 },
  ];

  it('computes a percentage when every month billed has capacity', () => {
    const u = utilisation(ENTRIES.filter((e) => e.personId === 'mgr'), full);
    expect(u[0].billedHours).toBe(130);
    expect(u[0].availableHours).toBe(300);
    expect(u[0].pct).toBe(0.43);
    expect(u[0].monthsMissingCapacity).toEqual([]);
    expect(u[0].note).toMatch(/Capacity known/);
  });

  it('returns null and names the months when capacity is missing for any of them', () => {
    const partial = full.filter((c) => !(c.personId === 'mgr' && c.monthIndex === 1));
    const u = utilisation(ENTRIES.filter((e) => e.personId === 'mgr'), partial);
    expect(u[0].pct).toBeNull();
    expect(u[0].availableHours).toBeNull();
    expect(u[0].monthsMissingCapacity).toEqual([1]);
    expect(u[0].note).toMatch(/would overstate it/);
  });

  it('does not fall back to a standard month for somebody with no capacity at all', () => {
    const u = utilisation(ENTRIES.filter((e) => e.personId === 'an'), full);
    expect(u[0].pct).toBeNull();
    expect(u[0].monthsMissingCapacity).toEqual([0, 1]);
  });

  it('treats zero recorded capacity as unstatable, not as infinite utilisation', () => {
    const zero: CapacityEntry[] = [
      { personId:'mgr', monthIndex:0, availableHours:0 }, { personId:'mgr', monthIndex:1, availableHours:0 },
    ];
    const u = utilisation(ENTRIES.filter((e) => e.personId === 'mgr'), zero);
    expect(u[0].pct).toBeNull();
    expect(u[0].note).toMatch(/recorded as zero/);
  });

  it('sorts the knowable figures first, highest utilisation at the top', () => {
    const u = utilisation(ENTRIES, full);
    expect(u[0].personId).toBe('as');                 // 180/320 = 0.56
    expect(u[u.length - 1].pct).toBeNull();           // the ones we cannot state
  });
});
