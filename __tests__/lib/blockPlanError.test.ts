import { BlockPlanError, BlockPlanErrorCode } from '@/lib/blockPlanError';

describe('BlockPlanError', () => {
  it('carries a technical message distinct from the user-facing one', () => {
    const error = new BlockPlanError(BlockPlanErrorCode.Http, { status: 503 });

    expect(error.name).toBe('BlockPlanError');
    expect(error.message).toBe(
      'The block plan service returned an error (HTTP 503)'
    );
    expect(error.status).toBe(503);
  });

  it('keeps the original failure as its cause', () => {
    const cause = new TypeError('Network request failed');

    expect(
      new BlockPlanError(BlockPlanErrorCode.Network, { cause }).cause
    ).toBe(cause);
  });
});
