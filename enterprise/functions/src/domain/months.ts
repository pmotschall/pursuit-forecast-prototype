/**
 * The fiscal calendar.
 *
 * The firm reports on the CALENDAR year in CALENDAR quarters: Q1 is January to
 * March. Goals are set per month; a quarter is the sum of its three months and a
 * year the sum of its four quarters, never the other way round. Every roll-up in
 * this codebase derives from the month, so a single-month correction moves the
 * quarter and the year with it and nothing has to be re-keyed.
 *
 * ENTERPRISE TODO
 * ---------------
 * 1. The year is hard-coded here for the prototype. In the tenant this comes from
 *    a Dataverse table `cr_fiscalperiod` (one row a month, with quarter and year
 *    keys and an `isclosed` flag written by the Workday close process). Replace
 *    `MONTHS` with a cached read of that table. Do NOT compute "closed" from the
 *    date: a month is closed when Finance says it is, which is usually the 5th to
 *    8th working day of the following month and occasionally later.
 * 2. If the firm ever moves to a non-calendar fiscal year, change ONLY this file.
 *    Everything downstream speaks in month indices 0..11.
 */

export interface Month {
  /** ISO year-month, e.g. "2027-03". The stable key in Dataverse. */
  key: string;
  /** Short display label. UI only; never persisted. */
  label: string;
  /** 0-based calendar quarter: 0 = Q1 (Jan–Mar). */
  quarter: number;
}

export const FISCAL_YEAR = '2027';
export const FISCAL_SPAN = 'January to December 2027';

export const MONTHS: Month[] = [
  { key: '2027-01', label: 'Jan 27', quarter: 0 },
  { key: '2027-02', label: 'Feb 27', quarter: 0 },
  { key: '2027-03', label: 'Mar 27', quarter: 0 },
  { key: '2027-04', label: 'Apr 27', quarter: 1 },
  { key: '2027-05', label: 'May 27', quarter: 1 },
  { key: '2027-06', label: 'Jun 27', quarter: 1 },
  { key: '2027-07', label: 'Jul 27', quarter: 2 },
  { key: '2027-08', label: 'Aug 27', quarter: 2 },
  { key: '2027-09', label: 'Sep 27', quarter: 2 },
  { key: '2027-10', label: 'Oct 27', quarter: 3 },
  { key: '2027-11', label: 'Nov 27', quarter: 3 },
  { key: '2027-12', label: 'Dec 27', quarter: 3 },
];

export const QUARTERS = [
  { key: 'q0', label: 'Q1', span: 'Jan to Mar' },
  { key: 'q1', label: 'Q2', span: 'Apr to Jun' },
  { key: 'q2', label: 'Q3', span: 'Jul to Sep' },
  { key: 'q3', label: 'Q4', span: 'Oct to Dec' },
];

export const monthIndex = (key: string): number => MONTHS.findIndex(m => m.key === key);

/** Month indices in a quarter. */
export const quarterIndices = (q: number): number[] =>
  MONTHS.map((_, i) => i).filter(i => MONTHS[i].quarter === q);

/**
 * Month indices covered by a period selector.
 * 'year' | 'all' -> all twelve; 'q0'..'q3' -> that quarter; 'm0'..'m11' -> one month.
 */
export function periodIndices(period: string): number[] {
  if (period === 'year' || period === 'all') return MONTHS.map((_, i) => i);
  if (period.charAt(0) === 'q') return quarterIndices(Number(period.slice(1)));
  return [Number(period.slice(1))];
}
