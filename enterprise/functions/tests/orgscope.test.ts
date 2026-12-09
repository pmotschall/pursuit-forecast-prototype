/**
 * The scope correction: a leader's set is their PEOPLE, not their cost centre's
 * pursuits. These tests are written around the case that exposed the bug -- a
 * group leader whose people bill to matters other cost centres own.
 */
import { describe, expect, it } from 'vitest';
import {
  indexPeople, narrowToKind, narrowToPerson, projectsForPeople, reportsOf, splitPopulations,
  type Involvement, type Person, type Screen,
} from '../src/domain/orgscope';
import type { Grade } from '../src/domain/burn';

const p = (id: string, name: string, grade: Grade, cc: string, mgr: string | null, active = true): Person =>
  ({ id, name, grade, costCentre: cc, managerId: mgr, isActive: active });

/** A group leader, two SMD/MD below, and the crew who actually bill. */
const PEOPLE: Person[] = [
  p('gl',  'R. Whitlock', 'SMD', '400', null),       // the business group leader
  p('smd', 'M. Ortega',   'SMD', '410', 'gl'),
  p('md',  'J. Park',     'MD',  '420', 'gl'),
  p('mgr', 'D. Alvarez',  'Manager',   '410', 'smd'),
  p('as',  'R. Iqbal',    'Associate', '410', 'smd'),
  p('an',  'T. Oyelaran', 'Analyst',   '420', 'md'),
  p('gone','E. Fairhurst','Manager',   '410', 'smd', false),
  p('out', 'L. Okafor',   'SMD', '430', null),       // another group entirely
  p('oan', 'S. Brandt',   'Analyst', '430', 'out'),
];
const idx = () => indexPeople(PEOPLE);

const inv = (projectId: string, personId: string, kind: Involvement['kind'], cc: string): Involvement =>
  ({ projectId, personId, kind, costCentre: cc });

/** P-1 is OURS. P-2 is owned elsewhere but our crew bills to it -- the case that broke.
 *  P-3 is somebody else's entirely. P-9 is screened. */
const INV: Involvement[] = [
  inv('P-1','smd','liaison','410'), inv('P-1','md','pursuitTeam','420'),
  inv('P-1','mgr','delivery','410'), inv('P-1','as','delivery','410'),
  inv('P-2','out','liaison','430'), inv('P-2','an','delivery','420'), inv('P-2','mgr','delivery','410'),
  inv('P-3','out','liaison','430'), inv('P-3','oan','delivery','430'),
  inv('P-9','out','liaison','430'), inv('P-9','as','delivery','410'),
];
const SCREENS: Screen[] = [
  { projectId: 'P-9', insiderPersonIds: ['out', 'as'], reason: 'Conflict screen' },
];

describe('reportsOf', () => {
  it('returns the whole line below a group leader, not just direct reports', () => {
    expect(reportsOf(idx(), 'gl').map((x) => x.id).sort())
      .toEqual(['an', 'as', 'gone', 'md', 'mgr', 'smd']);
  });

  it('can be narrowed to direct reports', () => {
    expect(reportsOf(idx(), 'gl', { directOnly: true }).map((x) => x.id).sort()).toEqual(['md', 'smd']);
  });

  it('includes leavers by default, because they own history', () => {
    expect(reportsOf(idx(), 'gl').some((x) => x.id === 'gone')).toBe(true);
    expect(reportsOf(idx(), 'gl', { includeInactive: false }).some((x) => x.id === 'gone')).toBe(false);
  });

  it('excludes the leader themselves', () => {
    expect(reportsOf(idx(), 'gl').some((x) => x.id === 'gl')).toBe(false);
  });

  it('returns nothing for somebody with no reports', () => {
    expect(reportsOf(idx(), 'an')).toEqual([]);
  });

  it('rejects a reporting line pointing at somebody who is not in the list', () => {
    expect(() => indexPeople([p('a', 'A', 'SMD', '1', 'ghost')])).toThrow(/not in the list/);
  });

  it('rejects duplicate ids rather than silently keeping one', () => {
    expect(() => indexPeople([p('a','A','SMD','1',null), p('a','B','MD','1',null)])).toThrow(/Duplicate/);
  });

  it('survives a cycle, which happens for real during a reorganisation', () => {
    const cyc = [p('x','X','SMD','1','y'), p('y','Y','SMD','1','x')];
    expect(reportsOf(indexPeople(cyc), 'x').map((v) => v.id)).toEqual(['y']);
  });
});

describe('projectsForPeople -- the correction', () => {
  it('finds work its people do on pursuits OTHER cost centres own', () => {
    const ids = reportsOf(idx(), 'gl').map((x) => x.id);
    const s = projectsForPeople(INV, ids, 'gl', SCREENS);
    // P-2 is L. Okafor's pursuit in 430. The old home-room scope could not see it.
    expect([...s.projects.keys()].sort()).toEqual(['P-1', 'P-2']);
  });

  it('does not show a pursuit none of its people are on', () => {
    const ids = reportsOf(idx(), 'gl').map((x) => x.id);
    expect(projectsForPeople(INV, ids, 'gl', SCREENS).projects.has('P-3')).toBe(false);
  });

  it('records every way a person is attached, not just the first', () => {
    const s = projectsForPeople(INV, ['smd', 'md', 'mgr', 'as'], 'gl', SCREENS);
    expect(s.projects.get('P-1')!.map((i) => i.kind).sort())
      .toEqual(['delivery', 'delivery', 'liaison', 'pursuitTeam']);
  });
});

describe('ethical screens', () => {
  it('hides a screened matter from a leader who is outside it, even though their report is inside', () => {
    const ids = reportsOf(idx(), 'gl').map((x) => x.id);
    const s = projectsForPeople(INV, ids, 'gl', SCREENS);
    expect(s.projects.has('P-9')).toBe(false);
    expect(s.withheldCount).toBe(0);           // hide policy: no acknowledgement at all
    expect(s.withheldReasons).toEqual([]);
  });

  it('shows it to somebody named inside the screen', () => {
    const s = projectsForPeople(INV, ['as'], 'as', SCREENS);
    expect(s.projects.has('P-9')).toBe(true);
  });

  it('under the count policy, admits a matter is withheld without naming it', () => {
    const ids = reportsOf(idx(), 'gl').map((x) => x.id);
    const s = projectsForPeople(INV, ids, 'gl', SCREENS, 'count');
    expect(s.projects.has('P-9')).toBe(false);
    expect(s.withheldCount).toBe(1);
    expect(s.withheldReasons).toEqual(['Conflict screen']);
  });

  it('seniority alone grants nothing', () => {
    // R. Iqbal is on P-1 and on the screened P-9. The group leader is the most
    // senior person in the fixture, manages R. Iqbal, and still sees only P-1.
    const s = projectsForPeople(INV, ['as'], 'gl', SCREENS);
    expect([...s.projects.keys()]).toEqual(['P-1']);
    expect(s.projects.has('P-9')).toBe(false);
  });
});

describe('narrowing', () => {
  it('filters to one named individual', () => {
    const ids = reportsOf(idx(), 'gl').map((x) => x.id);
    const s = narrowToPerson(projectsForPeople(INV, ids, 'gl', SCREENS), 'mgr');
    // D. Alvarez bills to both, including the one another cost centre owns.
    expect([...s.projects.keys()].sort()).toEqual(['P-1', 'P-2']);
    expect([...s.projects.values()].flat().every((i) => i.personId === 'mgr')).toBe(true);
  });

  it('separates who is accountable from who is doing the work', () => {
    const ids = reportsOf(idx(), 'gl').map((x) => x.id);
    const all = projectsForPeople(INV, ids, 'gl', SCREENS);
    expect([...narrowToKind(all, 'liaison').projects.keys()]).toEqual(['P-1']);
    expect([...narrowToKind(all, 'delivery').projects.keys()].sort()).toEqual(['P-1', 'P-2']);
    expect([...narrowToKind(all, 'any').projects.keys()].sort()).toEqual(['P-1', 'P-2']);
  });

  it('a person filter cannot widen the scope it was given', () => {
    const narrow = projectsForPeople(INV, ['mgr'], 'gl', SCREENS);
    expect(narrowToPerson(narrow, 'oan').projects.size).toBe(0);
  });
});

describe('splitPopulations', () => {
  it('keeps the pursuit team and the delivery crew apart', () => {
    const { pursuitTeam, delivery } = splitPopulations(INV, 'P-1', idx());
    expect(pursuitTeam.map((x) => x.person.name)).toEqual(['M. Ortega', 'J. Park']);
    expect(delivery.map((x) => x.person.name)).toEqual(['D. Alvarez', 'R. Iqbal']);
  });

  it('puts the liaison first, because that is who you call', () => {
    expect(splitPopulations(INV, 'P-1', idx()).pursuitTeam[0].kind).toBe('liaison');
  });

  it('records the cost centre of the involvement, not where the person sits', () => {
    // J. Park sits in 420 and is on the pursuit team for 420's stream; here they agree.
    // D. Alvarez bills to 410 on P-2, a pursuit owned by 430.
    const onP2 = splitPopulations(INV, 'P-2', idx());
    expect(onP2.delivery.find((d) => d.person.id === 'mgr')!.costCentre).toBe('410');
  });
});
