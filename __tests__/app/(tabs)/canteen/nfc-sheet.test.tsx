import { act, render, screen } from '@testing-library/react-native';
import NfcSheetScreen from '@/app/(tabs)/canteen/nfc-sheet';
import { releaseNfcScanLock, tryAcquireNfcScanLock } from '@/lib/nfcScanLock';

jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/hooks/useThemeColor', () => ({
  useThemeColor: () => '#000000',
}));
jest.mock('@/lib/nfcHelper', () => ({
  __esModule: true,
  default: () => ({ balance: '12,30', lastTransaction: '-4,10' }),
}));

const mockCancelTechnologyRequest = jest.fn();
const mockRequestTechnology = jest.fn();
const mockTransceive = jest.fn();

jest.mock('react-native-nfc-manager', () => ({
  __esModule: true,
  default: {
    cancelTechnologyRequest: (...args: unknown[]) =>
      mockCancelTechnologyRequest(...args),
    requestTechnology: (...args: unknown[]) => mockRequestTechnology(...args),
    transceive: (...args: unknown[]) => mockTransceive(...args),
  },
  NfcTech: { IsoDep: 'IsoDep' },
}));

function deferred() {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

// setImmediate is not faked and runs only after every pending promise
// callback has run.
const flushPromises = () => new Promise((r) => setImmediate(r));

/** Lets fake time pass and runs everything that became due. */
async function advance(ms = 0) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
    await flushPromises();
  });
}

// Mimics react-native-nfc-manager on Android:
// - requestTechnology checks for, and if needed registers, tag events before
//   it sends the native request (`registration` delays that step).
// - a cancel reaches only a native request that already exists; if this
//   request registered the tag events, it unregisters them a second later.
// - only one native request may be active.
const nfc = {
  registration: null as ReturnType<typeof deferred> | null,
  tagEventsRegistered: false,
  cleanUpTagRegistration: false,
  active: false,
  detectCard: () => {},
  abortPending: () => {},
};

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['setImmediate'] });
  jest.clearAllMocks();
  releaseNfcScanLock();
  Object.assign(nfc, {
    registration: null,
    tagEventsRegistered: false,
    cleanUpTagRegistration: false,
    active: false,
    detectCard: () => {},
    abortPending: () => {},
  });

  mockRequestTechnology.mockImplementation(async () => {
    if (nfc.registration) await nfc.registration.promise;
    if (!nfc.tagEventsRegistered) {
      nfc.tagEventsRegistered = true;
      nfc.cleanUpTagRegistration = true;
    }
    if (nfc.active) throw new Error('You can only issue one request at a time');
    nfc.active = true;
    return new Promise<void>((resolve, reject) => {
      nfc.detectCard = resolve;
      nfc.abortPending = () => reject(new Error('cancelled'));
    });
  });
  mockCancelTechnologyRequest.mockImplementation(async () => {
    if (nfc.active) {
      nfc.active = false;
      nfc.abortPending();
    }
    if (nfc.cleanUpTagRegistration) {
      await new Promise((r) => setTimeout(r, 1000));
      nfc.tagEventsRegistered = false;
      nfc.cleanUpTagRegistration = false;
    }
  });
  mockTransceive.mockResolvedValue([]);
});

afterEach(() => {
  jest.useRealTimers();
});

/** Opens the sheet the way NfcButton does: with the lock taken. */
async function openSheet() {
  expect(tryAcquireNfcScanLock()).toBe(true);
  const view = await render(<NfcSheetScreen />);
  await advance();
  return view;
}

it('releases the scan lock once the closed sheet has ended its session', async () => {
  const { unmount } = await openSheet();
  expect(nfc.active).toBe(true);
  expect(tryAcquireNfcScanLock()).toBe(false);

  await unmount();
  await advance(2000);

  expect(nfc.active).toBe(false);
  expect(nfc.tagEventsRegistered).toBe(false);
  expect(tryAcquireNfcScanLock()).toBe(true);
});

it('does not start a scan when the sheet closes during initialisation', async () => {
  const initialCancel = deferred();
  mockCancelTechnologyRequest.mockReturnValueOnce(initialCancel.promise);

  expect(tryAcquireNfcScanLock()).toBe(true);
  const { unmount } = await render(<NfcSheetScreen />);
  await unmount();
  initialCancel.resolve();
  await advance(10000);

  expect(mockRequestTechnology).not.toHaveBeenCalled();
  expect(tryAcquireNfcScanLock()).toBe(true);
});

it('does not talk to the card when the sheet closes as it is detected', async () => {
  const cardDetected = deferred();
  mockRequestTechnology.mockReturnValueOnce(cardDetected.promise);

  const { unmount } = await openSheet();
  await unmount();
  cardDetected.resolve();
  await advance();

  expect(mockTransceive).not.toHaveBeenCalled();
});

it('ends a request that the library sends only after the sheet closed', async () => {
  nfc.registration = deferred();
  const { unmount } = await openSheet();
  expect(mockRequestTechnology).toHaveBeenCalled();

  // Closed while the library still registers: the cancel reaches nothing,
  // and the native request starts afterwards.
  await unmount();
  await advance(300);
  nfc.registration.resolve();
  nfc.registration = null;
  await advance();
  expect(tryAcquireNfcScanLock()).toBe(false);

  await advance(2000);
  expect(nfc.active).toBe(false);
  expect(tryAcquireNfcScanLock()).toBe(true);
  releaseNfcScanLock();

  // A reopened sheet scans without running into the old request.
  await openSheet();
  expect(nfc.active).toBe(true);
  expect(screen.queryByText(/NFC Fehler/)).toBeNull();
});

it('ends a request that the library sends only after the timeout', async () => {
  nfc.registration = deferred();
  await openSheet();

  await advance(5000);
  await advance(3000);
  nfc.registration.resolve();
  nfc.registration = null;
  await advance(2000);

  expect(screen.getByText(/Zeitüberschreitung/)).toBeTruthy();
  expect(nfc.active).toBe(false);
  expect(tryAcquireNfcScanLock()).toBe(true);
});

it('does not disturb the next scan when a finished sheet closes', async () => {
  const { unmount } = await openSheet();
  await act(async () => {
    nfc.detectCard();
    await flushPromises();
  });
  expect(screen.getByText(/Guthaben: 12,30€/)).toBeTruthy();

  // The session's final cancel unregisters the tag events after a second.
  // Closing the sheet in the middle of it must not start another cancel.
  await advance(500);
  const cancelCalls = mockCancelTechnologyRequest.mock.calls.length;
  await unmount();
  expect(mockCancelTechnologyRequest).toHaveBeenCalledTimes(cancelCalls);

  await advance(500);
  expect(tryAcquireNfcScanLock()).toBe(true);
  releaseNfcScanLock();

  await openSheet();
  await advance(2000);
  expect(nfc.tagEventsRegistered).toBe(true);
  expect(nfc.active).toBe(true);
});

it('sends no further card commands once the sheet has closed', async () => {
  const firstCommand = deferred();
  mockTransceive.mockReturnValueOnce(firstCommand.promise.then(() => []));

  const { unmount } = await openSheet();
  await act(async () => {
    nfc.detectCard();
    await flushPromises();
  });
  expect(mockTransceive).toHaveBeenCalledTimes(1);

  await unmount();
  firstCommand.resolve();
  await advance(2000);

  expect(mockTransceive).toHaveBeenCalledTimes(1);
  expect(tryAcquireNfcScanLock()).toBe(true);
});
