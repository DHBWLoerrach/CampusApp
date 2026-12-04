import BlockPlanIcon from '@expo/material-symbols/calendar_clock.xml';
import { render, within } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';
import ScheduleStackLayout from '@/app/(tabs)/schedule/_layout';
import { navBarOptions } from '@/constants/Navigation';

const mockUseCourseContext = jest.fn();
const mockUseBlockPlan = jest.fn();

// Renders the header title and the native toolbar items a Stack.Screen
// declares, so they can be asserted on.
jest.mock('expo-router', () => {
  const { Text, View } = require('react-native');

  const Stack = ({ children }: any) => <View>{children}</View>;
  Stack.Screen = ({ options, children }: any) => (
    <View>
      {options?.headerTitle ? options.headerTitle() : null}
      {children}
    </View>
  );
  const Toolbar = ({ children, placement }: any) => (
    <View testID={`toolbar-${placement}`}>{children}</View>
  );
  Toolbar.View = ({ children }: any) => <View>{children}</View>;
  Toolbar.Button = ({ accessibilityLabel, icon }: any) => (
    <Text accessibilityLabel={accessibilityLabel}>{icon}</Text>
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

// Exposed as a getter so a single test can flip the flag without reloading the
// module graph, which would give the test a second React instance.
let mockBlockPlanEnabled = true;

jest.mock('@/constants/FeatureFlags', () => ({
  RIDES_FEATURE_ENABLED: false,
  get BLOCK_PLAN_FEATURE_ENABLED() {
    return mockBlockPlanEnabled;
  },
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
    mockBlockPlanEnabled = true;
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

  it('uses the shared navigation title typography for the course switcher', async () => {
    mockUseBlockPlan.mockReturnValue({ data: PLAN_RESULT });

    const { getByText } = await render(<ScheduleStackLayout />);
    const courseTitleStyle = StyleSheet.flatten(
      getByText('TIF26A').props.style
    );

    expect(courseTitleStyle.fontSize).toBe(
      navBarOptions.headerTitleStyle.fontSize
    );
    expect(courseTitleStyle.fontWeight).toBe(
      navBarOptions.headerTitleStyle.fontWeight
    );
  });

  it('shows the course switcher as the header title on iPhone', async () => {
    mockUseBlockPlan.mockReturnValue({ data: PLAN_RESULT });

    const { getByText, queryByTestId } = await render(<ScheduleStackLayout />);

    expect(getByText('TIF26A')).toBeTruthy();
    expect(queryByTestId('toolbar-left')).toBeNull();
  });

  it('moves the course switcher into the leading toolbar on iPad', async () => {
    // iPadOS puts a custom title view in a row below the bar button items,
    // so the switcher has to share the toolbar row with the block plan icon.
    const isPad = jest
      .spyOn(Platform as unknown as { isPad: boolean }, 'isPad', 'get')
      .mockReturnValue(true);
    mockUseBlockPlan.mockReturnValue({ data: PLAN_RESULT });

    try {
      const { getByTestId } = await render(<ScheduleStackLayout />);

      expect(
        within(getByTestId('toolbar-left')).getByText('TIF26A')
      ).toBeTruthy();
      expect(
        within(getByTestId('toolbar-right')).getByLabelText('Blockplan öffnen')
      ).toBeTruthy();
    } finally {
      isPad.mockRestore();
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

  it('spends no request on the block plan while the feature is disabled', async () => {
    // A disabled flag has to cost nothing: passing no course keeps the query
    // disabled instead of merely hiding the icon.
    mockBlockPlanEnabled = false;
    mockUseBlockPlan.mockReturnValue({ data: PLAN_RESULT });

    const { queryByLabelText } = await render(<ScheduleStackLayout />);

    expect(mockUseBlockPlan).toHaveBeenCalledWith(undefined);
    expect(queryByLabelText('Blockplan öffnen')).toBeNull();
  });

  it('does not query without a selected course', async () => {
    mockUseCourseContext.mockReturnValue({
      selectedCourse: null,
      setSelectedCourse: jest.fn(),
      previousCourses: [],
    });
    mockUseBlockPlan.mockReturnValue({ data: undefined });

    const { queryByLabelText } = await render(<ScheduleStackLayout />);

    expect(mockUseBlockPlan).toHaveBeenCalledWith(undefined);
    expect(queryByLabelText('Blockplan öffnen')).toBeNull();
  });
});
