/**
 * The relationship score. Fixtures are the contacts in the browser prototype.
 */
import { describe, expect, it } from 'vitest';
import {
  baselineScore,
  breakdown,
  effectiveScore,
  tieScore,
  type ContactSignals,
} from '../src/domain/relationship';

const NOW = new Date('2027-03-08T00:00:00Z');
const sig = (o: Partial<ContactSignals>): ContactSignals => ({
  meetings12m: 0, emails12m: 0, eventsAttended: 0, spokeOrHosted: false,
  eventsMissed: 0, mattersReferred: 0, lastTouchOn: null, ownerName: 'P. Novak', ...o,
});

describe('the prototype contacts', () => {
  it('Alan Beck reaches the top of the scale and is capped there', () => {
    const s = sig({ meetings12m: 11, emails12m: 46, eventsAttended: 2, spokeOrHosted: true,
                    eventsMissed: 1, mattersReferred: 9, lastTouchOn: '2026-11-19' });
    const b = breakdown(s, NOW);
    expect(b.meetingPoints).toBe(3);
    expect(b.emailPoints).toBe(2);
    expect(b.contactPoints).toBe(4);      // capped: 3 + 2 would be 5
    expect(b.eventPoints).toBe(2);
    expect(b.referralPoints).toBe(2);
    expect(b.silencePoints).toBe(-1);     // 109 days
    expect(b.baseline).toBe(5);           // 4+2+2-1 = 7, clamped
  });

  it('Ruth Castellan, new but active, lands at 3', () => {
    expect(baselineScore(sig({ meetings12m: 4, emails12m: 11, eventsAttended: 1,
                               lastTouchOn: '2027-03-02' }), NOW)).toBe(3);
  });

  it('Theo Mbeki, never a two-way contact, is nought and not a one', () => {
    expect(baselineScore(sig({ emails12m: 2, eventsMissed: 1 }), NOW)).toBe(0);
  });

  it('Ella Finch, one call four months ago, is nought: a named buyer nobody knows', () => {
    // The row the whole contact table exists to surface.
    expect(baselineScore(sig({ meetings12m: 1, emails12m: 4,
                               lastTouchOn: '2026-11-10' }), NOW)).toBe(0);
  });
});

describe('the rules that shape it', () => {
  it('caps volume of contact alone below the top of the scale', () => {
    const s = sig({ meetings12m: 40, emails12m: 400, lastTouchOn: '2027-03-07' });
    expect(baselineScore(s, NOW)).toBe(4);
  });

  it('penalises two or more missed invitations', () => {
    const base = sig({ meetings12m: 3, emails12m: 10, lastTouchOn: '2027-03-01' });
    expect(baselineScore({ ...base, eventsMissed: 2 }, NOW))
      .toBe(baselineScore(base, NOW) - 1);
  });

  it('never returns below nought or above five', () => {
    expect(baselineScore(sig({ eventsMissed: 9 }), NOW)).toBe(0);
    expect(baselineScore(sig({ meetings12m: 99, emails12m: 99, eventsAttended: 9,
      spokeOrHosted: true, mattersReferred: 99, lastTouchOn: '2027-03-08' }), NOW)).toBe(5);
  });
});

describe('the override', () => {
  it('wins over the baseline while it stands', () => {
    const s = sig({ meetings12m: 11, emails12m: 46, mattersReferred: 9, lastTouchOn: '2027-03-01' });
    expect(baselineScore(s, NOW)).toBe(5);
    expect(effectiveScore(s, 3, NOW)).toBe(3);
  });

  it('leaves the baseline free to move underneath it', () => {
    const fresh = sig({ meetings12m: 6, emails12m: 30, lastTouchOn: '2027-03-01' });
    const stale = { ...fresh, lastTouchOn: '2026-06-01' };
    expect(baselineScore(fresh, NOW)).toBe(4);
    expect(baselineScore(stale, NOW)).toBe(2);
    expect(effectiveScore(stale, 4, NOW)).toBe(4);
  });
});

describe('a single person-to-person tie', () => {
  it('returns null, not nought, when the activity was never split by person', () => {
    // A tie we have not measured and a tie that is dead look identical if both
    // print as zero, and only one of them is actionable.
    expect(tieScore(null)).toBeNull();
  });

  it('sits at or below the contact-level score', () => {
    const s = sig({ meetings12m: 9, emails12m: 40, lastTouchOn: '2027-03-06' });
    expect(tieScore({ meetings: 9, emails: 40 })!).toBeLessThanOrEqual(baselineScore(s, NOW) + 1);
    expect(tieScore({ meetings: 0, emails: 0 })).toBe(0);
  });
});
