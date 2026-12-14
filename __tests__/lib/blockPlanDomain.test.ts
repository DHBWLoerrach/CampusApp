import { ymd } from '@/lib/berlinDate';
import {
  findCurrentPhase,
  findNextPhase,
  getPhaseDurationDays,
  getPhaseProgress,
  isBeforeFirstPhase,
  toBlockPlanCourseCode,
  type BlockPlan,
  type BlockPlanPhase,
} from '@/lib/blockPlanDomain';

function phase(
  type: BlockPlanPhase['type'],
  startDate: string,
  endDate: string
): BlockPlanPhase {
  return { type, startDate: ymd(startDate), endDate: ymd(endDate) };
}

function createPlan(semesters: [number, BlockPlanPhase[]][]): BlockPlan {
  return {
    course: { code: 'TIF26A' },
    isPartial: false,
    semesters: semesters.map(([number, phases]) => ({ number, phases })),
  };
}

// Same dates as the sample payload in blockPlanParser.test.ts, including the
// gap between semester 2 and semester 5.
const plan = createPlan([
  [
    1,
    [
      phase('THEORY', '2026-10-01', '2026-12-20'),
      phase('PRACTICE', '2026-12-21', '2027-04-18'),
    ],
  ],
  [
    2,
    [
      phase('THEORY', '2027-04-19', '2027-07-11'),
      phase('PRACTICE', '2027-07-12', '2027-09-26'),
    ],
  ],
  [
    5,
    [
      phase('THEORY', '2028-09-25', '2028-12-17'),
      phase('PRACTICE', '2028-12-18', '2029-01-07'),
    ],
  ],
  [
    6,
    [
      phase('THEORY', '2029-01-08', '2029-04-01'),
      phase('PRACTICE', '2029-04-02', '2029-09-30'),
    ],
  ],
]);

describe('findCurrentPhase', () => {
  it('treats the first day of a phase as inside it', () => {
    const current = findCurrentPhase(plan, ymd('2026-10-01'));

    expect(current?.semesterNumber).toBe(1);
    expect(current?.phase.type).toBe('THEORY');
  });

  it('treats the inclusive end date as still inside the phase', () => {
    const current = findCurrentPhase(plan, ymd('2026-12-20'));

    expect(current?.phase.type).toBe('THEORY');
    expect(current?.phase.endDate).toBe('2026-12-20');
  });

  it('moves to the next phase on the day after the end date', () => {
    const current = findCurrentPhase(plan, ymd('2026-12-21'));

    expect(current?.semesterNumber).toBe(1);
    expect(current?.phase.type).toBe('PRACTICE');
  });

  it('returns null before the study period starts', () => {
    expect(findCurrentPhase(plan, ymd('2026-09-30'))).toBeNull();
  });

  it('returns null after the last phase ended', () => {
    expect(findCurrentPhase(plan, ymd('2029-09-30'))?.phase.type).toBe(
      'PRACTICE'
    );
    expect(findCurrentPhase(plan, ymd('2029-10-01'))).toBeNull();
  });

  it('finds phases across semester boundaries', () => {
    const current = findCurrentPhase(plan, ymd('2029-01-08'));

    expect(current?.semesterNumber).toBe(6);
    expect(current?.phase.type).toBe('THEORY');
  });
});

describe('findNextPhase', () => {
  it('returns the first phase before the study period starts', () => {
    expect(findNextPhase(plan, ymd('2026-09-30'))?.phase.startDate).toBe(
      '2026-10-01'
    );
  });

  it('returns the following phase while one is running', () => {
    const next = findNextPhase(plan, ymd('2026-11-01'));

    expect(next?.phase.type).toBe('PRACTICE');
    expect(next?.phase.startDate).toBe('2026-12-21');
  });

  it('returns null once the plan is over', () => {
    expect(findNextPhase(plan, ymd('2029-09-30'))).toBeNull();
  });

  it('answers chronologically even when semester numbers run against the dates', () => {
    // The parser orders semesters by number, not by date, so a payload that
    // numbers them out of order would otherwise get the wrong "next" phase.
    const oddPlan = createPlan([
      [1, [phase('THEORY', '2027-04-19', '2027-07-11')]],
      [2, [phase('THEORY', '2026-10-01', '2026-12-20')]],
    ]);

    expect(findNextPhase(oddPlan, ymd('2026-09-30'))?.phase.startDate).toBe(
      '2026-10-01'
    );
    expect(isBeforeFirstPhase(oddPlan, ymd('2026-09-30'))).toBe(true);
    expect(isBeforeFirstPhase(oddPlan, ymd('2027-01-15'))).toBe(false);
  });
});

describe('isBeforeFirstPhase', () => {
  it('is true only ahead of the very first phase', () => {
    expect(isBeforeFirstPhase(plan, ymd('2026-09-30'))).toBe(true);
    expect(isBeforeFirstPhase(plan, ymd('2026-10-01'))).toBe(false);
  });

  it('is false in a gap between two phases', () => {
    // Semester 2 ends 2027-09-26, semester 5 starts 2028-09-25.
    expect(findCurrentPhase(plan, ymd('2028-01-15'))).toBeNull();
    expect(isBeforeFirstPhase(plan, ymd('2028-01-15'))).toBe(false);
  });

  it('is false once the plan is over', () => {
    expect(isBeforeFirstPhase(plan, ymd('2029-10-01'))).toBe(false);
  });
});

describe('phase durations', () => {
  it('is unaffected by daylight saving transitions', () => {
    // Contains the DST switch on 2027-03-28.
    expect(
      getPhaseDurationDays({
        type: 'PRACTICE',
        startDate: ymd('2027-03-22'),
        endDate: ymd('2027-04-04'),
      })
    ).toBe(14);
  });
});

describe('getPhaseProgress', () => {
  const phase = {
    type: 'PRACTICE' as const,
    startDate: ymd('2028-12-18'),
    endDate: ymd('2029-01-07'),
  };

  it('reports the full duration as remaining on the first day', () => {
    const progress = getPhaseProgress(phase, ymd('2028-12-18'));

    expect(progress).toEqual({
      ratio: 1 / 21,
      daysRemaining: 21,
      daysTotal: 21,
    });
  });

  it('reports a single remaining day on the last day', () => {
    const progress = getPhaseProgress(phase, ymd('2029-01-07'));

    expect(progress?.ratio).toBe(1);
    expect(progress?.daysRemaining).toBe(1);
  });

  it('returns null outside the phase', () => {
    expect(getPhaseProgress(phase, ymd('2028-12-17'))).toBeNull();
    expect(getPhaseProgress(phase, ymd('2029-01-08'))).toBeNull();
  });
});

describe('course code normalization', () => {
  it('uppercases the course and strips the OWA mailbox suffix', () => {
    expect(toBlockPlanCourseCode('tif26a')).toBe('TIF26A');
    expect(toBlockPlanCourseCode('WWI25A-AM')).toBe('WWI25A');
    expect(toBlockPlanCourseCode(' wwi25a-am ')).toBe('WWI25A');
  });

  it('keeps course codes without an alias entry unchanged apart from case', () => {
    // Only WWI25A has an "-am" mailbox; every other course uses its plain code.
    expect(toBlockPlanCourseCode('wwi25b-am')).toBe('WWI25B-AM');
    expect(toBlockPlanCourseCode(' wwi26b ')).toBe('WWI26B');
  });
});
