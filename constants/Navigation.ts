import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import { Colors, dhbwRed } from '@/constants/Colors';

export const NAV_HEADER_TITLE_FONT_SIZE = 18;
export const NAV_HEADER_TITLE_FONT_WEIGHT = '700' as const;

const baseNavBarOptions = {
  headerTintColor: dhbwRed,
  headerTitleStyle: {
    fontSize: NAV_HEADER_TITLE_FONT_SIZE,
    fontWeight: NAV_HEADER_TITLE_FONT_WEIGHT,
  },
  headerShadowVisible: false,
};

/**
 * Default stack header options for screens with a JS top-tab bar directly
 * below the header. Setting `headerStyle.backgroundColor` keeps the header
 * non-translucent on iOS 26+ so the top tabs do not slide underneath it.
 */
export const navBarOptions = {
  ...baseNavBarOptions,
  headerStyle: {
    backgroundColor: 'transparent',
  },
};

function isLiquidGlassAvailable(): boolean {
  if (Platform.OS !== 'ios') {
    return false;
  }
  const glassEffect = requireOptionalNativeModule<{
    isLiquidGlassAvailable?: boolean;
  }>('ExpoGlassEffect');
  return Boolean(glassEffect?.isLiquidGlassAvailable);
}

/**
 * Stack header options for scrollable screens without a top-tab bar below the
 * header. On iOS 26+ with Liquid Glass, omitting `headerStyle` lets Expo
 * Router use the native transparent Liquid Glass header so content scrolls
 * behind it via `contentInsetAdjustmentBehavior="automatic"`. Older iOS
 * versions and Android keep the transparent background style so headers match
 * the app background.
 */
export function getNativeHeaderNavBarOptions() {
  return {
    ...baseNavBarOptions,
    headerStyle: isLiquidGlassAvailable()
      ? undefined
      : { backgroundColor: 'transparent' },
  };
}

export const topTabBarOptions = {
  swipeEnabled: false,
  tabBarActiveTintColor: dhbwRed,
  tabBarInactiveTintColor: Colors.light.icon,
  tabBarIndicatorStyle: { backgroundColor: dhbwRed, height: 3 },
  tabBarLabelStyle: { fontSize: 14, fontWeight: '600' as const },
  tabBarStyle: { backgroundColor: 'transparent' },
  tabBarPressColor: 'rgba(226, 0, 26, 0.12)',
  tabBarPressOpacity: 0.85,
};

export const ROOT_TABS = [
  {
    name: 'news',
    href: '/news',
    label: 'DHBW',
    sfIcon: { default: 'house', selected: 'house.fill' },
    mdIcon: 'home',
  },
  {
    name: 'schedule',
    href: '/schedule',
    label: 'Vorlesungsplan',
    sfIcon: { default: 'calendar', selected: 'calendar' },
    mdIcon: 'calendar_month',
  },
  {
    name: 'canteen',
    href: '/canteen',
    label: 'Mensa',
    sfIcon: 'fork.knife',
    mdIcon: 'restaurant',
  },
  {
    name: 'services',
    href: '/services',
    label: 'Services',
    sfIcon: { default: 'info.circle', selected: 'info.circle.fill' },
    mdIcon: 'info',
  },
] as const;

export type RootTabName = (typeof ROOT_TABS)[number]['name'];

const SCHEDULE_SUBTABS = [
  { name: 'index', href: '/schedule' },
  { name: 'week', href: '/schedule/week' },
  { name: 'day', href: '/schedule/day' },
] as const;

export type ScheduleSubTabName = (typeof SCHEDULE_SUBTABS)[number]['name'];

export function isRootTabName(value: string): value is RootTabName {
  return ROOT_TABS.some((tab) => tab.name === value);
}

export function isScheduleSubTabName(
  value: string
): value is ScheduleSubTabName {
  return SCHEDULE_SUBTABS.some((tab) => tab.name === value);
}

export function getRootTabHref(tabName: RootTabName) {
  return ROOT_TABS.find((tab) => tab.name === tabName)?.href ?? '/news';
}

export function getScheduleSubTabHref(subTabName: ScheduleSubTabName) {
  return (
    SCHEDULE_SUBTABS.find((subTab) => subTab.name === subTabName)?.href ??
    '/schedule'
  );
}
