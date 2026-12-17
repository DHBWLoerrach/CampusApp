import { act, renderHook } from '@testing-library/react-native';
import * as QuickActions from 'expo-quick-actions';
import { useRouter } from 'expo-router';
import type { Role } from '@/constants/Roles';
import { useQuickActions } from '@/hooks/useQuickActions';
import { CAMPUS_MAP_MODAL_PARAM } from '@/lib/quickActions';
import { openLink } from '@/lib/utils';

jest.mock('expo-quick-actions', () => ({
  initial: undefined,
  setItems: jest.fn(),
  addListener: jest.fn(),
}));

jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
}));

jest.mock('@/lib/utils', () => ({
  openLink: jest.fn(),
}));

const mockQuickActions = QuickActions as unknown as {
  initial: QuickActions.Action | undefined;
  setItems: jest.Mock;
  addListener: jest.Mock;
};
const mockUseRouter = useRouter as jest.Mock;
const mockOpenLink = openLink as jest.Mock;

describe('useQuickActions', () => {
  let navigateMock: jest.Mock;
  let removeMock: jest.Mock;
  let listener: ((action: QuickActions.Action) => void) | undefined;

  beforeEach(() => {
    navigateMock = jest.fn();
    removeMock = jest.fn();
    listener = undefined;

    mockUseRouter.mockReturnValue({ navigate: navigateMock });
    mockOpenLink.mockReset().mockResolvedValue(undefined);
    mockQuickActions.initial = undefined;
    mockQuickActions.setItems.mockReset().mockResolvedValue(undefined);
    mockQuickActions.addListener.mockReset().mockImplementation((cb) => {
      listener = cb;
      return { remove: removeMock };
    });
  });

  it('clears shortcuts before onboarding and syncs them once onboarding completes', async () => {
    const { rerender } = await renderHook(
      ({
        selectedRole,
        isReady,
        canNavigate,
      }: {
        selectedRole: Role | null;
        isReady: boolean;
        canNavigate: boolean;
      }) => useQuickActions({ selectedRole, isReady, canNavigate }),
      {
        initialProps: {
          selectedRole: null,
          isReady: false,
          canNavigate: false,
        },
      }
    );

    expect(mockQuickActions.setItems).not.toHaveBeenCalled();

    // Ready, but onboarding not finished yet -> clear stale shortcuts instead of publishing.
    await rerender({
      selectedRole: null,
      isReady: true,
      canNavigate: false,
    });
    expect(mockQuickActions.setItems).toHaveBeenCalledTimes(1);
    expect(mockQuickActions.setItems).toHaveBeenLastCalledWith([]);

    // Onboarding finished with null role fallback -> Gast shortcuts.
    await rerender({
      selectedRole: null,
      isReady: true,
      canNavigate: true,
    });
    expect(mockQuickActions.setItems).toHaveBeenCalledTimes(2);
    expect(
      mockQuickActions.setItems.mock.calls[1][0].map(
        (a: QuickActions.Action) => a.id
      )
    ).toEqual(['canteen', 'campus-map', 'locations']);

    // Role change -> Mitarbeitende shortcuts.
    await rerender({
      selectedRole: 'Mitarbeitende',
      isReady: true,
      canNavigate: true,
    });
    expect(mockQuickActions.setItems).toHaveBeenCalledTimes(3);
    expect(
      mockQuickActions.setItems.mock.calls[2][0].map(
        (a: QuickActions.Action) => a.id
      )
    ).toEqual(['aida', 'canteen', 'webmail', 'intranet']);
  });

  it('opens cold-start URL action once when navigation becomes ready', async () => {
    mockQuickActions.initial = {
      id: 'aida',
      title: 'AIDA',
      subtitle: 'Personalbüro',
    };

    const { rerender } = await renderHook(
      ({ canNavigate }: { canNavigate: boolean }) =>
        useQuickActions({
          selectedRole: 'Mitarbeitende',
          isReady: true,
          canNavigate,
        }),
      { initialProps: { canNavigate: false } }
    );

    expect(mockOpenLink).not.toHaveBeenCalled();

    await rerender({ canNavigate: true });
    expect(mockOpenLink).toHaveBeenCalledTimes(1);
    expect(mockOpenLink).toHaveBeenCalledWith('https://aida-dhbw.sued.cloud/', {
      external: true,
    });

    // Re-rendering must not re-open the same initial action.
    await rerender({ canNavigate: true });
    expect(mockOpenLink).toHaveBeenCalledTimes(1);
  });

  it('does not navigate on cold-start route action (handled by app/index.tsx)', async () => {
    mockQuickActions.initial = { id: 'canteen', title: 'Mensaplan' };

    await renderHook(() =>
      useQuickActions({
        selectedRole: 'Studierende',
        isReady: true,
        canNavigate: true,
      })
    );

    expect(navigateMock).not.toHaveBeenCalled();
    expect(mockOpenLink).not.toHaveBeenCalled();
  });

  it('handles warm-start route, campus-map, and URL actions via listener', async () => {
    const { unmount } = await renderHook(() =>
      useQuickActions({
        selectedRole: 'Mitarbeitende',
        isReady: true,
        canNavigate: true,
      })
    );

    expect(mockQuickActions.addListener).toHaveBeenCalledTimes(1);

    await act(() => {
      listener?.({ id: 'schedule', title: 'Vorlesungsplan' });
    });
    expect(navigateMock).toHaveBeenCalledWith('/schedule');

    await act(() => {
      listener?.({ id: 'campus-map', title: 'Campusplan' });
    });
    expect(navigateMock).toHaveBeenCalledWith({
      pathname: '/services',
      params: {
        modal: CAMPUS_MAP_MODAL_PARAM,
        t: expect.any(String),
      },
    });

    await act(() => {
      listener?.({ id: 'intranet', title: 'CampusWeb', subtitle: 'Intranet' });
    });
    expect(mockOpenLink).toHaveBeenCalledWith(
      'https://campusweb.dhbw-loerrach.de/',
      { external: true }
    );

    await act(() => {
      listener?.({ id: 'locations', title: 'Standorte & Anreise' });
    });
    expect(mockOpenLink).toHaveBeenCalledWith(
      'https://dhbw-loerrach.de/kontakt/standorte#inhalt',
      { external: false }
    );

    await unmount();
    expect(removeMock).toHaveBeenCalledTimes(1);
  });

  it('does not subscribe to warm-start actions before onboarding is complete', async () => {
    await renderHook(() =>
      useQuickActions({
        selectedRole: null,
        isReady: true,
        canNavigate: false,
      })
    );

    expect(mockQuickActions.addListener).not.toHaveBeenCalled();
  });
});
