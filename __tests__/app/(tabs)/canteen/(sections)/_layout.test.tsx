import { act, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';
import CanteenLayout from '@/app/(tabs)/canteen/(sections)/_layout';

let mockWindowWidth = 390;
let mockFontScale = 1;
let mockRightInset = 0;
let mockTopTabsProps: any;

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({
    width: mockWindowWidth,
    height: 800,
    scale: 3,
    fontScale: mockFontScale,
  }),
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');

  return {
    SafeAreaView: ({ children }: any) => <View>{children}</View>,
    useSafeAreaInsets: () => ({
      top: 0,
      right: mockRightInset,
      bottom: 0,
      left: 0,
    }),
  };
});

// Renders each screen's title so the tab labels can be asserted on.
jest.mock('expo-router/js-top-tabs', () => {
  const { View, Text } = require('react-native');

  const TopTabs = (props: any) => {
    mockTopTabsProps = props;
    return <View>{props.children}</View>;
  };
  TopTabs.Screen = ({ options }: any) => <Text>{options?.title}</Text>;

  return { TopTabs };
});

jest.mock('@/lib/canteenClosures', () => ({
  getCanteenClosureForDates: () => null,
}));

jest.mock('@/components/canteen/CanteenClosedScreen', () => ({
  __esModule: true,
  default: () => null,
}));

describe('CanteenLayout weekday tab titles', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    // Monday, so the window is Mon–Fri of the same week.
    jest.setSystemTime(new Date(2026, 9, 26, 10, 0));
    mockFontScale = 1;
    mockRightInset = 0;
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('abbreviates weekdays on narrow windows', async () => {
    mockWindowWidth = 390;
    await render(<CanteenLayout />);

    for (const title of ['Heute', 'Morgen', 'Mi', 'Do', 'Fr']) {
      expect(screen.getByText(title)).toBeTruthy();
    }
    expect(screen.queryByText('Mittwoch')).toBeNull();
  });

  it('spells out weekdays on medium-width windows', async () => {
    mockWindowWidth = 600;
    await render(<CanteenLayout />);

    for (const title of [
      'Heute',
      'Morgen',
      'Mittwoch',
      'Donnerstag',
      'Freitag',
    ]) {
      expect(screen.getByText(title)).toBeTruthy();
    }
    expect(screen.queryByText('Mi')).toBeNull();
  });

  it('keeps abbreviations on medium-width windows with large system text', async () => {
    mockWindowWidth = 600;
    mockFontScale = 1.5;
    await render(<CanteenLayout />);

    for (const title of ['Heute', 'Morgen', 'Mi', 'Do', 'Fr']) {
      expect(screen.getByText(title)).toBeTruthy();
    }
    expect(screen.queryByText('Donnerstag')).toBeNull();
  });

  it('spells out weekdays with large system text when the window is wide enough', async () => {
    mockWindowWidth = 900;
    mockFontScale = 1.5;
    await render(<CanteenLayout />);

    for (const title of ['Mittwoch', 'Donnerstag', 'Freitag']) {
      expect(screen.getByText(title)).toBeTruthy();
    }
  });

  it('excludes side insets from the width available to the tabs', async () => {
    // Wide enough on its own, but the status bar column takes 84 dp.
    mockWindowWidth = 650;
    mockRightInset = 84;
    await render(<CanteenLayout />);

    for (const title of ['Mi', 'Do', 'Fr']) {
      expect(screen.getByText(title)).toBeTruthy();
    }
    expect(screen.queryByText('Donnerstag')).toBeNull();
  });

  it('moves to the new day when the app returns to the foreground', async () => {
    // Android pauses the clock behind JS timers in deep sleep, so after a night
    // in the background the midnight timer has not fired yet. Only the resume
    // tells the layout that the day changed.
    let notify: ((state: string) => void) | undefined;
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_event, handler) => {
        notify = handler as (state: string) => void;
        return { remove: jest.fn() } as never;
      });
    mockWindowWidth = 390;
    await render(<CanteenLayout />);
    expect(screen.getByText('Mi')).toBeTruthy();

    await act(() => {
      // Tuesday late morning, without advancing any timer.
      jest.setSystemTime(new Date(2026, 9, 27, 11, 30));
      notify?.('active');
    });

    // Tue–Mon: Wednesday is now "Morgen", and next Monday joins the window.
    for (const title of ['Heute', 'Morgen', 'Do', 'Fr', 'Mo']) {
      expect(screen.getByText(title)).toBeTruthy();
    }
    expect(screen.queryByText('Mi')).toBeNull();
  });

  it('keeps the tab bar from padding side insets a second time', async () => {
    mockWindowWidth = 650;
    mockRightInset = 84;
    await render(<CanteenLayout />);

    expect(mockTopTabsProps.safeAreaInsets).toEqual({ left: 0, right: 0 });
  });
});
