import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { Image } from 'expo-image';
import { useClearImageMemoryCacheOnBackground } from '@/hooks/useClearImageMemoryCacheOnBackground';

jest.mock('expo-image', () => ({
  Image: {
    clearMemoryCache: jest.fn(() => Promise.resolve(true)),
  },
}));

describe('useClearImageMemoryCacheOnBackground', () => {
  const clearMemoryCacheMock = Image.clearMemoryCache as jest.Mock;

  beforeEach(() => {
    clearMemoryCacheMock.mockReset();
    clearMemoryCacheMock.mockImplementation(() => Promise.resolve(true));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function mockAppStateListeners() {
    const handlers: Record<string, ((arg?: any) => void) | undefined> = {};
    const removers: Record<string, jest.Mock> = {};

    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((event, handler) => {
        handlers[event] = handler as (arg?: any) => void;
        const remove = jest.fn();
        removers[event] = remove;
        return { remove } as never;
      });

    return { handlers, removers };
  }

  it('clears the memory cache immediately when the app goes to background', async () => {
    const { handlers } = mockAppStateListeners();

    await renderHook(() => useClearImageMemoryCacheOnBackground());

    await act(() => {
      handlers.change?.('background');
    });

    expect(clearMemoryCacheMock).toHaveBeenCalledTimes(1);
  });

  it('does not clear the cache for active or inactive transitions', async () => {
    const { handlers } = mockAppStateListeners();

    await renderHook(() => useClearImageMemoryCacheOnBackground());

    await act(() => {
      handlers.change?.('inactive');
      handlers.change?.('active');
    });

    expect(clearMemoryCacheMock).not.toHaveBeenCalled();
  });

  it('clears the memory cache on memoryWarning', async () => {
    const { handlers } = mockAppStateListeners();

    await renderHook(() => useClearImageMemoryCacheOnBackground());

    await act(() => {
      handlers.memoryWarning?.();
    });

    expect(clearMemoryCacheMock).toHaveBeenCalledTimes(1);
  });

  it('swallows a rejected clearMemoryCache promise', async () => {
    const { handlers } = mockAppStateListeners();
    clearMemoryCacheMock.mockImplementation(() =>
      Promise.reject(new Error('native failure'))
    );

    await renderHook(() => useClearImageMemoryCacheOnBackground());

    await act(async () => {
      handlers.change?.('background');
    });

    expect(clearMemoryCacheMock).toHaveBeenCalledTimes(1);
  });

  it('removes both listeners on unmount', async () => {
    const { removers } = mockAppStateListeners();

    const { unmount } = await renderHook(() =>
      useClearImageMemoryCacheOnBackground()
    );

    await unmount();

    expect(removers.change).toHaveBeenCalledTimes(1);
    expect(removers.memoryWarning).toHaveBeenCalledTimes(1);
  });
});
