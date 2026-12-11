import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Alert, Linking } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import LinkifiedText from '@/components/ui/LinkifiedText';

jest.mock('expo-web-browser', () => ({
  WebBrowserPresentationStyle: { PAGE_SHEET: 'pageSheet' },
  openBrowserAsync: jest.fn(),
}));

const mockOpenBrowserAsync = WebBrowser.openBrowserAsync as jest.Mock;

describe('LinkifiedText', () => {
  let openURLSpy: jest.SpyInstance;
  let alertSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    mockOpenBrowserAsync.mockReset().mockResolvedValue({ type: 'opened' });
    openURLSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('opens tapped links in the in-app browser with trailing punctuation removed', async () => {
    await render(
      <LinkifiedText value="Meeting unter https://bbb.dhbw.de/room/abc." />
    );

    await fireEvent.press(screen.getByText('https://bbb.dhbw.de/…'));

    await waitFor(() => {
      expect(mockOpenBrowserAsync).toHaveBeenCalledWith(
        'https://bbb.dhbw.de/room/abc',
        expect.any(Object)
      );
    });
    expect(openURLSpy).not.toHaveBeenCalled();
  });

  it('shows an alert instead of rejecting when opening a link fails', async () => {
    mockOpenBrowserAsync.mockRejectedValueOnce(new Error('Browser error'));

    await render(
      <LinkifiedText value="https://bbb.dhbw.de/room/abc" fullUrl />
    );

    await fireEvent.press(screen.getByText('https://bbb.dhbw.de/room/abc'));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(
        'Link konnte nicht geöffnet werden',
        'Dieser Link konnte auf diesem Gerät nicht geöffnet werden.'
      );
    });
    expect(warnSpy).toHaveBeenCalled();
  });
});
