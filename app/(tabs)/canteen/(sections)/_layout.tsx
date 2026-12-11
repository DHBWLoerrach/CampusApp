import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { TopTabs } from 'expo-router/js-top-tabs';
import { addDays, format, isSameDay, parseISO } from 'date-fns';
import { de } from 'date-fns/locale';
import { weekdayDates } from '@/lib/canteenService';
import { useTodayInBerlin } from '@/hooks/useTodayInBerlin';
import { CanteenDaysProvider } from '@/context/CanteenDaysContext';
import { getCanteenClosureForDates } from '@/lib/canteenClosures';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { topTabBarOptions } from '@/constants/Navigation';
import {
  MEDIUM_WINDOW_MIN_WIDTH,
  TOP_TABS_SAFE_AREA_INSETS,
} from '@/constants/Layout';
import CanteenClosedScreen from '@/components/canteen/CanteenClosedScreen';
import TopTabLabel from '@/components/ui/TopTabLabel';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 30, // 30 minutes
      gcTime: 1000 * 60 * 60 * 6, // 6 hours
      retry: 1,
    },
  },
});

function titleForDay(day: Date | undefined, today: Date, longWeekday: boolean) {
  if (!(day instanceof Date) || isNaN(day.getTime())) return '—';
  if (isSameDay(day, today)) return 'Heute';
  if (isSameDay(day, addDays(today, 1))) return 'Morgen';
  if (longWeekday) return format(day, 'EEEE', { locale: de });
  return format(day, 'EE', { locale: de }).replace('.', '');
}

export default function CanteenLayout() {
  // Follows midnight while the app stays open and re-reads the day on every
  // return to the foreground: Android pauses the clock behind JS timers in deep
  // sleep, so a midnight timer alone can fire hours late.
  const todayKey = useTodayInBerlin();
  const today = useMemo(() => parseISO(todayKey), [todayKey]);
  // The single source for which day each tab shows: titles, closure check and
  // day screens (via CanteenDaysProvider) all read this list.
  const days = useMemo(() => weekdayDates(5, today), [today]);
  // Reacts to fold/unfold, rotation, split-screen and system font size: wide
  // windows have room for full weekday names in the five equally sized tabs.
  // Labels grow with fontScale, so larger text needs a proportionally wider
  // window, otherwise "Donnerstag" would truncate to "Donner…". Side insets
  // are excluded because the tab bar is padded by them (see below).
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tabBarWidth = width - insets.left - insets.right;
  const longWeekday = tabBarWidth / fontScale >= MEDIUM_WINDOW_MIN_WIDTH;
  const titles = useMemo(
    () => ({
      index: titleForDay(days[0], today, longWeekday),
      day1: titleForDay(days[1], today, longWeekday),
      day2: titleForDay(days[2], today, longWeekday),
      day3: titleForDay(days[3], today, longWeekday),
      day4: titleForDay(days[4], today, longWeekday),
    }),
    [days, today, longWeekday]
  );

  // Recomputed on day change so the tabs come back by themselves as soon as the
  // first open weekday enters the rolling window.
  const closure = useMemo(() => getCanteenClosureForDates(days), [days]);

  if (closure) {
    return (
      <QueryClientProvider client={queryClient}>
        <SafeAreaView edges={['left', 'right']} style={{ flex: 1 }}>
          <CanteenClosedScreen closure={closure} />
        </SafeAreaView>
      </QueryClientProvider>
    );
  }

  const enhancedTabBarOptions = {
    ...topTabBarOptions,
    swipeEnabled: true,
    tabBarItemStyle: { flex: 1, paddingHorizontal: 0 },
    tabBarLabel: TopTabLabel,
  };

  return (
    <QueryClientProvider client={queryClient}>
      {/* The native stack header keeps clear of side insets (e.g. the status
          bar column on a folded cover display), the JS tab bar and the day
          views do not, so pad them horizontally here. */}
      <SafeAreaView edges={['left', 'right']} style={{ flex: 1 }}>
        <CanteenDaysProvider value={days}>
          <TopTabs
            safeAreaInsets={TOP_TABS_SAFE_AREA_INSETS}
            screenOptions={enhancedTabBarOptions}
          >
            <TopTabs.Screen name="index" options={{ title: titles.index }} />
            <TopTabs.Screen name="day1" options={{ title: titles.day1 }} />
            <TopTabs.Screen name="day2" options={{ title: titles.day2 }} />
            <TopTabs.Screen name="day3" options={{ title: titles.day3 }} />
            <TopTabs.Screen name="day4" options={{ title: titles.day4 }} />
          </TopTabs>
        </CanteenDaysProvider>
      </SafeAreaView>
    </QueryClientProvider>
  );
}
