import { render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import NfcButton from '@/components/canteen/NfcButton.android';
import { releaseNfcScanLock } from '@/lib/nfcScanLock';

const mockIsSupported = jest.fn();
const mockIsEnabled = jest.fn();

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
// A host element stands in for the card so tests can start the async onPress
// handler directly. fireEvent would wait for it to finish, so taps could never
// overlap.
jest.mock('@/components/canteen/NfcTriggerCard', () => ({
  __esModule: true,
  default: ({ onPress }: { onPress: () => Promise<void> }) =>
    require('react').createElement('NfcTrigger', {
      testID: 'nfc-trigger',
      onPress,
    }),
}));
jest.mock('react-native-nfc-manager', () => ({
  __esModule: true,
  default: {
    isSupported: (...args: unknown[]) => mockIsSupported(...args),
    isEnabled: (...args: unknown[]) => mockIsEnabled(...args),
    start: jest.fn().mockResolvedValue(undefined),
  },
  NfcTech: { IsoDep: 'IsoDep' },
}));

const tap = (index = 0): Promise<void> =>
  screen.getAllByTestId('nfc-trigger')[index].props.onPress();

beforeEach(() => {
  jest.clearAllMocks();
  releaseNfcScanLock();
  mockIsSupported.mockResolvedValue(true);
  mockIsEnabled.mockResolvedValue(true);
});

it('navigates to the sheet when NFC is available', async () => {
  await render(<NfcButton />);
  await tap();

  expect(router.push).toHaveBeenCalledWith('/canteen/nfc-sheet');
});

it('shows an alert and does not navigate when NFC is unavailable', async () => {
  mockIsEnabled.mockResolvedValue(false);
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

  await render(<NfcButton />);
  await tap();

  expect(alertSpy).toHaveBeenCalled();
  expect(router.push).not.toHaveBeenCalled();
});

it('ignores taps while the availability check is still running', async () => {
  let resolveEnabled: (enabled: boolean) => void = () => {};
  mockIsEnabled.mockReturnValue(
    new Promise<boolean>((resolve) => {
      resolveEnabled = resolve;
    })
  );

  await render(<NfcButton />);
  const firstTap = tap();
  await tap();
  await tap();

  // The check is still pending, so only the first tap got this far.
  expect(mockIsEnabled).toHaveBeenCalledTimes(1);

  resolveEnabled(true);
  await firstTap;
  expect(router.push).toHaveBeenCalledTimes(1);
});

it('blocks the buttons of other day tabs while the sheet is open', async () => {
  await render(
    <>
      <NfcButton />
      <NfcButton />
    </>
  );

  await tap(0);
  expect(router.push).toHaveBeenCalledTimes(1);

  await tap(1);
  await tap(0);
  expect(router.push).toHaveBeenCalledTimes(1);

  // The sheet releases the lock when it closes.
  releaseNfcScanLock();
  await tap(1);
  expect(router.push).toHaveBeenCalledTimes(2);
});

it('allows another attempt after NFC was unavailable', async () => {
  mockIsEnabled.mockResolvedValueOnce(false);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});

  await render(<NfcButton />);
  await tap();
  await tap();

  expect(router.push).toHaveBeenCalledWith('/canteen/nfc-sheet');
});
