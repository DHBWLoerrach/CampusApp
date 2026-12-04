import type { PropsWithChildren } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from '@tanstack/react-query';
import {
  act,
  cleanup,
  renderHook,
  waitFor,
} from '@testing-library/react-native';
import { useRidesIndex } from '@/hooks/useRidesIndex';

const mockFetchMatchIndex = jest.fn();

jest.mock('@/lib/ridesService', () => ({
  fetchMatchIndexFromRemote: () => mockFetchMatchIndex(),
  loadLocalMatchIndex: jest.fn(),
  getRidesSource: () => 'remote',
}));

const INDEX = {
  version: 1,
  generatedAt: '2026-11-03T06:00:00Z',
  timezone: 'Europe/Berlin',
  days: [],
};

const LOADED_AT = new Date('2026-11-03T08:00:00Z').getTime();
const HOUR = 60 * 60 * 1000;

describe('useRidesIndex', () => {
  let queryClient: QueryClient;
  let now: number;

  beforeEach(() => {
    queryClient = new QueryClient();
    mockFetchMatchIndex.mockReset().mockResolvedValue(INDEX);
    // React Query judges freshness by Date.now, so a fixed clock lets the
    // tests move across the staleTime boundary without fake timers.
    now = LOADED_AT;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
  });

  afterEach(async () => {
    // Unmount before clearing so no garbage collection timer outlives the test
    await cleanup();
    onlineManager.setOnline(true);
    queryClient.clear();
    jest.restoreAllMocks();
  });

  async function renderLoaded() {
    const view = await renderHook(() => useRidesIndex(), {
      wrapper: ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      ),
    });
    await waitFor(() => expect(view.result.current.isSuccess).toBe(true));
    return view;
  }

  it('keeps the loaded index fresh for a day', async () => {
    const { result, rerender } = await renderLoaded();

    now = LOADED_AT + 24 * HOUR - 1;
    await rerender({});
    expect(result.current.isStale).toBe(false);

    now = LOADED_AT + 24 * HOUR + 1;
    await rerender({});
    expect(result.current.isStale).toBe(true);
  });

  it('refetches on reconnect even while the cached index is fresh', async () => {
    // Without this, coming back online within the day would keep showing
    // whatever was loaded before the connection dropped.
    const { result } = await renderLoaded();
    expect(result.current.isStale).toBe(false);

    await act(async () => onlineManager.setOnline(false));
    await act(async () => onlineManager.setOnline(true));

    await waitFor(() => expect(mockFetchMatchIndex).toHaveBeenCalledTimes(2));
  });
});
