import { useEffect } from 'react';
import { AppState } from 'react-native';
import { Image } from 'expo-image';

/**
 * Releases decoded bitmaps from expo-image's in-memory cache as soon as the
 * app moves to the background, and on an OS memory warning (iOS only).
 *
 * The clear runs immediately rather than after a delay: React Native pauses
 * JS timers on Android while the app is in the background, so a deferred clear
 * would never run there. The disk cache stays intact, so images reload quickly
 * when the user returns.
 */
export function useClearImageMemoryCacheOnBackground(): void {
  useEffect(() => {
    const clear = () => {
      void Image.clearMemoryCache().catch(() => {});
    };

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        clear();
      }
    });

    const memoryWarningSub = AppState.addEventListener('memoryWarning', clear);

    return () => {
      appStateSub.remove();
      memoryWarningSub.remove();
    };
  }, []);
}
