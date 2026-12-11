import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider,
} from 'expo-router/react-navigation';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import 'react-native-reanimated';

import { useColorScheme } from '@/hooks/useColorScheme';
import { useClearImageMemoryCacheOnBackground } from '@/hooks/useClearImageMemoryCacheOnBackground';
import {
  ColorSchemeProvider,
  useColorSchemeOverride,
} from '@/context/ColorSchemeContext';
import { RoleProvider, useRoleContext } from '@/context/RoleContext';
import { configureQueryOnlineManager } from '@/lib/queryOnlineManager';

configureQueryOnlineManager();

// Single app-wide React Query client. Individual hooks and views override
// caching and retry options where they differ from these defaults.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 30, // 30 mins
      gcTime: 1000 * 60 * 60 * 24, // 24 hours
    },
  },
});

function RootNavigator() {
  const colorScheme = useColorScheme();
  const { alwaysDark, isReady } = useColorSchemeOverride();
  const { selectedRole, acceptedTerms, isLoading } = useRoleContext();
  const [loaded] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  if (!loaded) {
    // Async font loading only occurs in development.
    return null;
  }

  if (!isReady || isLoading) {
    // Wait until Storage has hydrated to avoid theme flicker
    return null;
  }

  const isDark = alwaysDark || colorScheme === 'dark';

  return (
    <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      {!selectedRole || !acceptedTerms ? (
        <Stack>
          <Stack.Screen name="welcome" options={{ headerShown: false }} />
        </Stack>
      ) : (
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="+not-found" />
        </Stack>
      )}
      <StatusBar style={isDark ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  useClearImageMemoryCacheOnBackground();

  return (
    <QueryClientProvider client={queryClient}>
      <ColorSchemeProvider>
        <RoleProvider>
          <RootNavigator />
        </RoleProvider>
      </ColorSchemeProvider>
    </QueryClientProvider>
  );
}
