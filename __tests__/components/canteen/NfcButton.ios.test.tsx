import { render, screen, waitFor } from '@testing-library/react-native';
import { Vibration } from 'react-native';
import NfcButton from '@/components/canteen/NfcButton.ios';
import { releaseNfcScanLock } from '@/lib/nfcScanLock';

const mockRequestTechnology = jest.fn();
const mockCancelTechnologyRequest = jest.fn();
const mockSetEventListener = jest.fn();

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
jest.mock('@/lib/nfcHelper', () => ({
  __esModule: true,
  default: () => ({ balance: '12,30', lastTransaction: '-4,10' }),
}));
jest.mock('react-native-nfc-manager', () => ({
  __esModule: true,
  default: {
    isSupported: jest.fn().mockResolvedValue(true),
    isEnabled: jest.fn().mockResolvedValue(true),
    start: jest.fn().mockResolvedValue(undefined),
    requestTechnology: (...args: unknown[]) => mockRequestTechnology(...args),
    sendMifareCommandIOS: jest.fn().mockResolvedValue([]),
    setAlertMessageIOS: jest.fn().mockResolvedValue(undefined),
    cancelTechnologyRequest: (...args: unknown[]) =>
      mockCancelTechnologyRequest(...args),
    setEventListener: (...args: unknown[]) => mockSetEventListener(...args),
  },
  NfcEvents: { SessionClosed: 'NfcManagerSessionClosed' },
  NfcTech: { MifareIOS: 'mifare' },
}));

const tap = (index = 0): Promise<void> =>
  screen.getAllByTestId('nfc-trigger')[index].props.onPress();

function latestSessionClosedListener(): (() => void) | undefined {
  const calls = mockSetEventListener.mock.calls.filter(
    ([name, callback]) => name === 'NfcManagerSessionClosed' && callback
  );
  return calls.at(-1)?.[1];
}

beforeEach(() => {
  jest.clearAllMocks();
  releaseNfcScanLock();
  jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {});
  mockRequestTechnology.mockResolvedValue(undefined);
  mockCancelTechnologyRequest.mockResolvedValue(undefined);
});

it('starts only one NFC session when the trigger is pressed repeatedly', async () => {
  // Keeps the session waiting for a card.
  mockRequestTechnology.mockReturnValue(new Promise(() => {}));

  await render(<NfcButton />);
  void tap();
  await tap();
  await tap();

  await waitFor(() => expect(mockRequestTechnology).toHaveBeenCalled());
  expect(mockRequestTechnology).toHaveBeenCalledTimes(1);
});

it('accepts a new scan as soon as the user closes the result dialog', async () => {
  mockRequestTechnology
    .mockResolvedValueOnce(undefined)
    // The second session keeps waiting for a card.
    .mockReturnValueOnce(new Promise(() => {}));

  await render(<NfcButton />);
  const firstScan = tap();
  await waitFor(() => expect(Vibration.vibrate).toHaveBeenCalled());

  // The result is on screen; the user dismisses the dialog before 5 s pass.
  latestSessionClosedListener()?.();
  await firstScan;
  expect(mockCancelTechnologyRequest).toHaveBeenCalled();

  void tap();
  await waitFor(() => expect(mockRequestTechnology).toHaveBeenCalledTimes(2));
});
