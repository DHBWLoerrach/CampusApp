import BlockPlanIcon from '@expo/material-symbols/calendar_clock.xml';
import { fireEvent, render, within } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';
import ScheduleStackLayout from '@/app/(tabs)/schedule/_layout';
import { navBarOptions } from '@/constants/Navigation';

const mockUseCourseContext = jest.fn();
const mockUseBlockPlan = jest.fn();
const mockRequireOptionalNativeModule = jest.fn();
const capturedScreenOptions: Record<string, Record<string, unknown>> = {};

jest.mock('expo', () => ({
  requireOptionalNativeModule: (...args: unknown[]) =>
    mockRequireOptionalNativeModule(...args),
}));

// Renders the header title and the native toolbar items a Stack.Screen
// declares, so they can be asserted on.
jest.mock('expo-router', () => {
  const { Text, View } = require('react-native');

  const Stack = ({ children }: any) => <View>{children}</View>;
  Stack.Screen = ({ name, options, children }: any) => {
    capturedScreenOptions[name] = options ?? {};
    return (
      <View>
        {options?.headerTitle ? options.headerTitle() : null}
        {children}
      </View>
    );
  };
  const Toolbar = ({ children, placement }: any) => (
    <View testID={`toolbar-${placement}`}>{children}</View>
  );
  Toolbar.View = ({ children }: any) => <View>{children}</View>;
  Toolbar.Button = ({ accessibilityLabel, icon }: any) => (
    <Text accessibilityLabel={accessibilityLabel}>{icon}</Text>
  );
  Toolbar.Menu = ({
    accessibilityLabel,
    children,
    inline,
    style,
    title,
  }: any) => (
    <View
      testID={inline ? 'toolbar-menu-inline' : 'toolbar-menu'}
      accessibilityLabel={accessibilityLabel}
      style={style}
      {...(title ? { accessibilityHint: title } : {})}
    >
      {children}
    </View>
  );
  Toolbar.Label = ({ children }: any) => (
    <Text testID="toolbar-label">{children}</Text>
  );
  Toolbar.MenuAction = ({ children, isOn, onPress }: any) => (
    <Text
      accessibilityState={isOn !== undefined ? { checked: isOn } : undefined}
      onPress={onPress}
    >
      {children}
    </Text>
  );
  Stack.Toolbar = Toolbar;

  return { Stack, router: { push: jest.fn() } };
});

jest.mock('@/context/CourseContext', () => ({
  useCourseContext: () => mockUseCourseContext(),
}));

jest.mock('@/hooks/useBlockPlan', () => ({
  useBlockPlan: (...args: unknown[]) => mockUseBlockPlan(...args),
}));

jest.mock('@/constants/FeatureFlags', () => ({
  RIDES_FEATURE_ENABLED: false,
}));

jest.mock('@/hooks/useThemeColor', () => ({
  useThemeColor: () => '#11181c',
}));

jest.mock('@/components/ui/IconSymbol', () => {
  const { Text } = require('react-native');

  return { IconSymbol: ({ name }: { name: string }) => <Text>{name}</Text> };
});

jest.mock('@/components/ui/BottomSheet', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('@/components/schedule/RideMatchSheetContent', () => ({
  __esModule: true,
  default: () => null,
}));

const PLAN_RESULT = {
  plan: {
    course: { code: 'TIF26A' },
    semesters: [
      {
        number: 1,
        phases: [
          { type: 'THEORY', startDate: '2026-10-01', endDate: '2026-12-20' },
        ],
      },
    ],
  },
  fromCache: false,
};

describe('ScheduleStackLayout block plan entry point', () => {
  beforeEach(() => {
    mockUseCourseContext.mockReset();
    mockUseBlockPlan.mockReset();
    mockRequireOptionalNativeModule.mockReset();
    mockRequireOptionalNativeModule.mockReturnValue({
      isLiquidGlassAvailable: true,
    });
    for (const key of Object.keys(capturedScreenOptions)) {
      delete capturedScreenOptions[key];
    }
    mockUseCourseContext.mockReturnValue({
      selectedCourse: 'TIF26A',
      setSelectedCourse: jest.fn(),
      previousCourses: [],
    });
  });

  it('shows the block plan icon when the course has a plan', async () => {
    mockUseBlockPlan.mockReturnValue({ data: PLAN_RESULT });

    const { queryByLabelText } = await render(<ScheduleStackLayout />);

    expect(queryByLabelText('Blockplan öffnen')).toBeTruthy();
  });

  it('uses an SF Symbol for the block plan toolbar item on iOS', async () => {
    mockUseBlockPlan.mockReturnValue({ data: PLAN_RESULT });

    const { getByLabelText } = await render(<ScheduleStackLayout />);

    expect(getByLabelText('Blockplan öffnen').props.children).toBe(
      'calendar.badge.clock'
    );
  });

  it('uses a Material Symbol image for the block plan toolbar item on Android', async () => {
    // Android toolbar buttons only take image sources, not SF Symbols.
    const platform = jest.replaceProperty(Platform, 'OS', 'android');
    mockUseBlockPlan.mockReturnValue({ data: PLAN_RESULT });

    try {
      const { getByLabelText } = await render(<ScheduleStackLayout />);

      // Jest resolves the image to its asset registry id.
      expect(BlockPlanIcon).toEqual(expect.any(Number));
      expect(getByLabelText('Blockplan öffnen').props.children).toBe(
        BlockPlanIcon
      );
    } finally {
      platform.restore();
    }
  });

  it('uses a native leading toolbar menu for the course switcher on iOS', async () => {
    mockUseBlockPlan.mockReturnValue({ data: PLAN_RESULT });

    const { getByTestId } = await render(<ScheduleStackLayout />);
    const leftToolbar = getByTestId('toolbar-left');
    const menu = within(leftToolbar).getByTestId('toolbar-menu');
    const menuStyle = StyleSheet.flatten(menu.props.style);

    expect(within(menu).getByTestId('toolbar-label').props.children).toBe(
      'TIF26A'
    );
    expect(menu.props.accessibilityLabel).toBe('TIF26A, Kurs wechseln');
    expect(menuStyle.fontSize).toBe(navBarOptions.headerTitleStyle.fontSize);
    expect(menuStyle.fontWeight).toBe(
      navBarOptions.headerTitleStyle.fontWeight
    );
    expect(capturedScreenOptions['(sections)'].title).toBe('');
    expect(capturedScreenOptions['(sections)'].headerTitle).toBeUndefined();
  });

  it('lists saved courses with the active one checked and switches courses from the iOS menu', async () => {
    const setSelectedCourse = jest.fn();
    mockUseCourseContext.mockReturnValue({
      selectedCourse: 'TIF26A',
      setSelectedCourse,
      previousCourses: ['TIF26A', 'WWI25A'],
    });
    mockUseBlockPlan.mockReturnValue({ data: PLAN_RESULT });

    const { getByTestId } = await render(<ScheduleStackLayout />);
    const inlineGroup = getByTestId('toolbar-menu-inline');
    const activeItem = within(inlineGroup).getByText('TIF26A');
    const otherItem = within(inlineGroup).getByText('WWI25A');

    expect(activeItem.props.accessibilityState).toEqual({ checked: true });
    expect(otherItem.props.accessibilityState).toEqual({ checked: false });

    await fireEvent.press(activeItem);
    expect(setSelectedCourse).not.toHaveBeenCalled();

    await fireEvent.press(otherItem);
    expect(setSelectedCourse).toHaveBeenCalledWith('WWI25A');

    await fireEvent.press(
      within(getByTestId('toolbar-menu')).getByText('Anderen Kurs auswählen …')
    );
    expect(setSelectedCourse).toHaveBeenCalledWith(null);
  });

  it('keeps the custom headerTitle course switcher on Android', async () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'android');
    mockUseBlockPlan.mockReturnValue({ data: PLAN_RESULT });

    try {
      const { getByLabelText, getByText, queryByTestId } = await render(
        <ScheduleStackLayout />
      );
      const courseTitleStyle = StyleSheet.flatten(
        getByText('TIF26A').props.style
      );

      expect(getByLabelText('TIF26A, Kurs wechseln')).toBeTruthy();
      expect(queryByTestId('toolbar-left')).toBeNull();
      expect(courseTitleStyle.fontSize).toBe(
        navBarOptions.headerTitleStyle.fontSize
      );
      expect(courseTitleStyle.fontWeight).toBe(
        navBarOptions.headerTitleStyle.fontWeight
      );
      expect(capturedScreenOptions['(sections)'].title).toBe('TIF26A');
      expect(capturedScreenOptions['(sections)'].headerTitle).toEqual(
        expect.any(Function)
      );
    } finally {
      platform.restore();
    }
  });

  it('hides the icon when the API reports no plan for the course', async () => {
    mockUseBlockPlan.mockReturnValue({
      data: { plan: null, fromCache: false },
    });

    const { queryByLabelText } = await render(<ScheduleStackLayout />);

    expect(queryByLabelText('Blockplan öffnen')).toBeNull();
  });

  it('hides the icon while the plan is still loading', async () => {
    mockUseBlockPlan.mockReturnValue({ data: undefined, isLoading: true });

    const { queryByLabelText } = await render(<ScheduleStackLayout />);

    expect(queryByLabelText('Blockplan öffnen')).toBeNull();
  });

  it('hides the block plan icon after a loading error without cached data', async () => {
    mockUseBlockPlan.mockReturnValue({
      data: undefined,
      isError: true,
      error: new Error('Network request failed'),
    });

    const { queryByLabelText } = await render(<ScheduleStackLayout />);

    expect(queryByLabelText('Blockplan öffnen')).toBeNull();
  });

  it('shows the block plan icon when a cached plan is available', async () => {
    mockUseBlockPlan.mockReturnValue({
      data: { ...PLAN_RESULT, fromCache: true },
      isError: true,
      error: new Error('Network request failed'),
    });

    const { queryByLabelText } = await render(<ScheduleStackLayout />);

    expect(queryByLabelText('Blockplan öffnen')).toBeTruthy();
  });

  it('queries the block plan for the selected course', async () => {
    mockUseBlockPlan.mockReturnValue({ data: PLAN_RESULT });

    await render(<ScheduleStackLayout />);

    expect(mockUseBlockPlan).toHaveBeenCalledWith('TIF26A');
  });

  it('does not query without a selected course', async () => {
    mockUseCourseContext.mockReturnValue({
      selectedCourse: null,
      setSelectedCourse: jest.fn(),
      previousCourses: [],
    });
    mockUseBlockPlan.mockReturnValue({ data: undefined });

    const { queryByLabelText, queryByTestId } = await render(
      <ScheduleStackLayout />
    );

    expect(mockUseBlockPlan).toHaveBeenCalledWith(undefined);
    expect(queryByLabelText('Blockplan öffnen')).toBeNull();
    expect(queryByTestId('toolbar-left')).toBeNull();
    expect(capturedScreenOptions['(sections)'].title).toBe('Vorlesungsplan');
  });

  it('clears headerStyle on the block-plan screen on iOS when Liquid Glass is available', async () => {
    mockUseBlockPlan.mockReturnValue({ data: PLAN_RESULT });

    await render(<ScheduleStackLayout />);

    expect(
      Object.prototype.hasOwnProperty.call(
        capturedScreenOptions['block-plan'],
        'headerStyle'
      )
    ).toBe(true);
    expect(capturedScreenOptions['block-plan'].headerStyle).toBeUndefined();
  });

  it('keeps a transparent headerStyle on the block-plan screen on older iOS versions', async () => {
    mockRequireOptionalNativeModule.mockReturnValue({
      isLiquidGlassAvailable: false,
    });
    mockUseBlockPlan.mockReturnValue({ data: PLAN_RESULT });

    await render(<ScheduleStackLayout />);

    expect(capturedScreenOptions['block-plan'].headerStyle).toEqual({
      backgroundColor: 'transparent',
    });
  });

  it('keeps a transparent headerStyle on the block-plan screen on Android', async () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'android');
    mockUseBlockPlan.mockReturnValue({ data: PLAN_RESULT });

    try {
      await render(<ScheduleStackLayout />);

      expect(capturedScreenOptions['block-plan'].headerStyle).toEqual({
        backgroundColor: 'transparent',
      });
    } finally {
      platform.restore();
    }
  });
});
