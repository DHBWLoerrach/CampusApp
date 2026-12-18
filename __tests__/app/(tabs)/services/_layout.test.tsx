import { render } from '@testing-library/react-native';
import { Platform } from 'react-native';
import ServicesStackLayout from '@/app/(tabs)/services/_layout';

let capturedScreenOptions: Record<string, unknown> | undefined;
const mockRequireOptionalNativeModule = jest.fn();

jest.mock('expo', () => ({
  requireOptionalNativeModule: (...args: unknown[]) =>
    mockRequireOptionalNativeModule(...args),
}));

jest.mock('expo-router', () => {
  const { View } = require('react-native');

  const Stack = ({ children, screenOptions }: any) => {
    capturedScreenOptions = screenOptions;
    return <View>{children}</View>;
  };
  Stack.Screen = ({ children }: any) => <View>{children}</View>;

  return { Stack };
});

describe('ServicesStackLayout', () => {
  beforeEach(() => {
    capturedScreenOptions = undefined;
    mockRequireOptionalNativeModule.mockReset();
    mockRequireOptionalNativeModule.mockReturnValue({
      isLiquidGlassAvailable: true,
    });
  });

  it('omits headerStyle on iOS when Liquid Glass is available', async () => {
    await render(<ServicesStackLayout />);

    expect(capturedScreenOptions?.headerStyle).toBeUndefined();
    expect(capturedScreenOptions?.headerShadowVisible).toBe(false);
  });

  it('keeps a transparent headerStyle on older iOS versions without Liquid Glass', async () => {
    mockRequireOptionalNativeModule.mockReturnValue({
      isLiquidGlassAvailable: false,
    });

    await render(<ServicesStackLayout />);

    expect(capturedScreenOptions?.headerStyle).toEqual({
      backgroundColor: 'transparent',
    });
  });

  it('keeps a transparent headerStyle on Android', async () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'android');

    try {
      await render(<ServicesStackLayout />);

      expect(capturedScreenOptions?.headerStyle).toEqual({
        backgroundColor: 'transparent',
      });
    } finally {
      platform.restore();
    }
  });
});
