import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Appearance } from 'react-native';
import Storage from 'expo-sqlite/kv-store';
import { ALWAYS_DARK_KEY } from '@/constants/StorageKeys';

// Centralized color scheme override state. When alwaysDark is true,
// the app should render in dark mode regardless of the OS setting.

type ColorSchemeContextValue = {
  alwaysDark: boolean;
  setAlwaysDark: (value: boolean) => void;
  isReady: boolean; // Indicates Storage has been read at least once
};

const defaultValue: ColorSchemeContextValue = {
  alwaysDark: false,
  setAlwaysDark: () => {},
  isReady: false,
};

const ColorSchemeContext = createContext<ColorSchemeContextValue>(defaultValue);

export function ColorSchemeProvider({ children }: { children: ReactNode }) {
  const [alwaysDark, setAlwaysDarkState] = useState<boolean>(
    defaultValue.alwaysDark
  );
  const [isReady, setIsReady] = useState<boolean>(false);

  // Load initial value from storage
  useEffect(() => {
    (async () => {
      try {
        const raw = await Storage.getItem(ALWAYS_DARK_KEY);
        if (raw != null) {
          setAlwaysDarkState(raw === '1');
        }
      } catch {
        // Ignore storage errors and use default
      } finally {
        setIsReady(true);
      }
    })();
  }, []);

  // Native UI such as the tab bar and alerts only follows the app-wide scheme,
  // not the React theme.
  useEffect(() => {
    if (!isReady) return;
    Appearance.setColorScheme(alwaysDark ? 'dark' : 'auto');
  }, [alwaysDark, isReady]);

  // Persist changes
  const setAlwaysDark = useCallback((value: boolean) => {
    setAlwaysDarkState(value);
    // Fire and forget persistence
    Storage.setItem(ALWAYS_DARK_KEY, value ? '1' : '0').catch(() => {
      // Ignore persistence errors
    });
  }, []);

  const value = useMemo(
    () => ({ alwaysDark, setAlwaysDark, isReady }),
    [alwaysDark, setAlwaysDark, isReady]
  );

  return (
    <ColorSchemeContext.Provider value={value}>
      {children}
    </ColorSchemeContext.Provider>
  );
}

export function useColorSchemeOverride() {
  return useContext(ColorSchemeContext);
}

export { ColorSchemeContext };
