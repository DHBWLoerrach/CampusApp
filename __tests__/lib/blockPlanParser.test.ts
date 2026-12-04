import { BlockPlanError, BlockPlanErrorCode } from '@/lib/blockPlanError';
import { parseBlockPlan } from '@/lib/blockPlanParser';

// Sample payload as delivered by the block plan API.
const RAW_PLAN = {
  course: {
    code: 'TIF26A',
    // Extra metadata the API sends but the app does not use.
    program: { name: 'Informatik', abbreviation: 'TIF' },
    studyPeriod: { startDate: '2026-10-01', endDate: '2029-09-30' },
  },
  semesters: [
    {
      number: 1,
      phases: [
        { type: 'THEORY', startDate: '2026-10-01', endDate: '2026-12-20' },
        { type: 'PRACTICE', startDate: '2026-12-21', endDate: '2027-04-18' },
      ],
    },
    {
      number: 2,
      phases: [
        { type: 'THEORY', startDate: '2027-04-19', endDate: '2027-07-11' },
        { type: 'PRACTICE', startDate: '2027-07-12', endDate: '2027-09-26' },
      ],
    },
    {
      number: 5,
      phases: [
        { type: 'THEORY', startDate: '2028-09-25', endDate: '2028-12-17' },
        { type: 'PRACTICE', startDate: '2028-12-18', endDate: '2029-01-07' },
      ],
    },
    {
      number: 6,
      phases: [
        { type: 'THEORY', startDate: '2029-01-08', endDate: '2029-04-01' },
        { type: 'PRACTICE', startDate: '2029-04-02', endDate: '2029-09-30' },
      ],
    },
  ],
};

describe('parseBlockPlan', () => {
  it('parses the API payload and drops unused course metadata', () => {
    const plan = parseBlockPlan(RAW_PLAN);

    expect(plan.course).toEqual({ code: 'TIF26A' });
    expect(plan.semesters).toHaveLength(4);
    expect(plan.semesters[0].phases[0].type).toBe('THEORY');
  });

  it('sorts semesters and phases chronologically', () => {
    const plan = parseBlockPlan({
      ...RAW_PLAN,
      semesters: [
        {
          number: 2,
          phases: [
            {
              type: 'PRACTICE',
              startDate: '2027-07-12',
              endDate: '2027-09-26',
            },
            { type: 'THEORY', startDate: '2027-04-19', endDate: '2027-07-11' },
          ],
        },
        {
          number: 1,
          phases: [
            { type: 'THEORY', startDate: '2026-10-01', endDate: '2026-12-20' },
          ],
        },
      ],
    });

    expect(plan.semesters.map((s) => s.number)).toEqual([1, 2]);
    expect(plan.semesters[1].phases.map((p) => p.type)).toEqual([
      'THEORY',
      'PRACTICE',
    ]);
  });

  it('reports a fully readable payload as complete', () => {
    expect(parseBlockPlan(RAW_PLAN).isPartial).toBe(false);
  });

  it('flags the plan as partial when a phase had to be dropped', () => {
    // A silently missing practice phase is the dangerous case, so the loss is
    // recorded and surfaced instead of being swallowed.
    const plan = parseBlockPlan({
      course: { code: 'TIF26A' },
      semesters: [
        {
          number: 1,
          phases: [
            { type: 'THEORY', startDate: '2026-10-01', endDate: '2026-12-20' },
            {
              type: 'PRACTICE',
              startDate: '21.12.2026',
              endDate: '2027-04-18',
            },
          ],
        },
      ],
    });

    expect(plan.isPartial).toBe(true);
    expect(plan.semesters[0].phases).toHaveLength(1);
  });

  it('flags the plan as partial when a whole semester had to be dropped', () => {
    const plan = parseBlockPlan({
      course: { code: 'TIF26A' },
      semesters: [
        {
          number: 1,
          phases: [
            { type: 'THEORY', startDate: '2026-10-01', endDate: '2026-12-20' },
          ],
        },
        { number: 0, phases: [] },
      ],
    });

    expect(plan.isPartial).toBe(true);
    expect(plan.semesters).toHaveLength(1);
  });

  it('does not warn about a semester whose phases are not scheduled yet', () => {
    // An empty phase list is a plan that is still being filled in. Treating it
    // as a loss would show the "incomplete" warning on an intact payload.
    const plan = parseBlockPlan({
      course: { code: 'TIF26A' },
      semesters: [
        {
          number: 1,
          phases: [
            { type: 'THEORY', startDate: '2026-10-01', endDate: '2026-12-20' },
          ],
        },
        { number: 2, phases: [] },
      ],
    });

    expect(plan.isPartial).toBe(false);
    expect(plan.semesters.map((s) => s.number)).toEqual([1]);
  });

  it('still warns when a semester lost all of its phases to parse errors', () => {
    const plan = parseBlockPlan({
      course: { code: 'TIF26A' },
      semesters: [
        {
          number: 1,
          phases: [
            { type: 'THEORY', startDate: '2026-10-01', endDate: '2026-12-20' },
          ],
        },
        {
          number: 2,
          phases: [{ type: 'THEORY', startDate: '19.04.2027' }],
        },
      ],
    });

    expect(plan.isPartial).toBe(true);
    expect(plan.semesters.map((s) => s.number)).toEqual([1]);
  });

  it('carries a stored partial flag over from a cached plan', () => {
    // Re-parsing a cached plan finds nothing to drop, so the flag would reset
    // to false and silently hide the warning after a restart.
    const plan = parseBlockPlan({
      course: { code: 'TIF26A' },
      isPartial: true,
      semesters: [
        {
          number: 1,
          phases: [
            { type: 'THEORY', startDate: '2026-10-01', endDate: '2026-12-20' },
          ],
        },
      ],
    });

    expect(plan.isPartial).toBe(true);
  });

  it('skips malformed phases instead of failing the whole plan', () => {
    const plan = parseBlockPlan({
      course: { code: 'TIF26A' },
      semesters: [
        {
          number: 1,
          phases: [
            { type: 'THEORY', startDate: '2026-10-01', endDate: '2026-12-20' },
            { type: 'THEORY', startDate: '01.10.2026', endDate: '2026-12-20' },
            { type: 'THEORY', startDate: '2026-99-99', endDate: '2026-12-20' },
            {
              type: 'PRACTICE',
              startDate: '2027-04-18',
              endDate: '2026-12-21',
            },
            { type: '', startDate: '2027-01-01', endDate: '2027-01-31' },
            { type: 'EXAM', startDate: '2027-01-01', endDate: '2027-01-31' },
          ],
        },
      ],
    });

    expect(plan.semesters[0].phases).toEqual([
      { type: 'THEORY', startDate: '2026-10-01', endDate: '2026-12-20' },
    ]);
    // Partial success stays visible to the caller rather than passing as whole.
    expect(plan.isPartial).toBe(true);
  });

  it('rejects payloads whose only phases contain impossible dates', () => {
    expect(() =>
      parseBlockPlan({
        course: { code: 'TIF26A' },
        semesters: [
          {
            number: 1,
            phases: [
              {
                type: 'THEORY',
                startDate: '2026-02-31',
                endDate: '2026-03-15',
              },
            ],
          },
        ],
      })
    ).toThrow(BlockPlanError);
  });

  it('throws a parse error when no usable semester remains', () => {
    expect(() =>
      parseBlockPlan({ course: { code: 'TIF26A' }, semesters: [] })
    ).toThrow(BlockPlanError);

    try {
      parseBlockPlan({ course: {}, semesters: [] });
    } catch (error) {
      expect((error as BlockPlanError).code).toBe(BlockPlanErrorCode.Parse);
    }
  });
});
