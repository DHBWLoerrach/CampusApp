import { getBlockPlanErrorMessage } from '@/components/schedule/blockPlanErrorMessage';
import { BlockPlanError, BlockPlanErrorCode } from '@/lib/blockPlanError';

describe('getBlockPlanErrorMessage', () => {
  it('explains each error code', () => {
    expect(
      getBlockPlanErrorMessage(new BlockPlanError(BlockPlanErrorCode.NotFound))
    ).toBe('Für diesen Kurs ist kein Blockplan hinterlegt.');
    expect(
      getBlockPlanErrorMessage(new BlockPlanError(BlockPlanErrorCode.Network))
    ).toContain('nicht erreichbar');
    expect(
      getBlockPlanErrorMessage(new BlockPlanError(BlockPlanErrorCode.Parse))
    ).toContain('ungültiges Format');
    expect(
      getBlockPlanErrorMessage(
        new BlockPlanError(BlockPlanErrorCode.InvalidCourse)
      )
    ).toBe('Es wurde kein Kurs ausgewählt.');
  });

  it('includes the status code of an HTTP error', () => {
    expect(
      getBlockPlanErrorMessage(
        new BlockPlanError(BlockPlanErrorCode.Http, { status: 503 })
      )
    ).toBe('Der Blockplan-Dienst hat mit HTTP 503 geantwortet.');
  });

  it('stays readable when an HTTP error carries no status', () => {
    expect(
      getBlockPlanErrorMessage(new BlockPlanError(BlockPlanErrorCode.Http))
    ).toBe('Der Blockplan-Dienst hat mit HTTP Fehler geantwortet.');
  });

  it('falls back for errors from outside the block plan code', () => {
    const fallback =
      'Der Blockplan konnte nicht geladen werden. Bitte versuche es erneut.';

    expect(getBlockPlanErrorMessage(new Error('boom'))).toBe(fallback);
    expect(getBlockPlanErrorMessage(undefined)).toBe(fallback);
  });
});
