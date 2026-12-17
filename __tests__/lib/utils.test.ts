import { Alert, Linking } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { dhbwRed } from '@/constants/Colors';
import { openLink } from '@/lib/utils';

jest.mock('expo-web-browser', () => ({
  WebBrowserPresentationStyle: { PAGE_SHEET: 'pageSheet' },
  openBrowserAsync: jest.fn(),
}));

const mockOpenBrowserAsync = WebBrowser.openBrowserAsync as jest.Mock;

describe('openLink', () => {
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

  it.each(['', '   '])('does nothing for empty input: %j', async (url) => {
    await openLink(url);

    expect(mockOpenBrowserAsync).not.toHaveBeenCalled();
    expect(openURLSpy).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['https://www.dhbw-loerrach.de', 'https://www.dhbw-loerrach.de'],
    ['http://example.org/path', 'http://example.org/path'],
    ['  HTTPS://EXAMPLE.ORG/page  ', 'https://EXAMPLE.ORG/page'],
  ])(
    'opens HTTP(S) URLs in the in-app browser: %s',
    async (input, expected) => {
      await openLink(input);

      expect(mockOpenBrowserAsync).toHaveBeenCalledWith(expected, {
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
        controlsColor: dhbwRed,
        createTask: false,
        showTitle: false,
      });
      expect(openURLSpy).not.toHaveBeenCalled();
      expect(alertSpy).not.toHaveBeenCalled();
    }
  );

  it.each([[{ external: false }], [{ external: undefined }]])(
    'opens HTTP(S) URLs in the in-app browser when options is %j',
    async (options) => {
      const url = 'https://www.dhbw-loerrach.de';
      await openLink(url, options);

      expect(mockOpenBrowserAsync).toHaveBeenCalledWith(url, {
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
        controlsColor: dhbwRed,
        createTask: false,
        showTitle: false,
      });
      expect(openURLSpy).not.toHaveBeenCalled();
      expect(alertSpy).not.toHaveBeenCalled();
    }
  );

  it.each([
    [
      'https://campusweb.dhbw-loerrach.de/',
      'https://campusweb.dhbw-loerrach.de/',
    ],
    ['  HTTPS://AIDA-DHBW.SUED.CLOUD  ', 'https://AIDA-DHBW.SUED.CLOUD'],
  ])(
    'opens HTTP(S) URLs with Linking.openURL when external is true: %s',
    async (input, expected) => {
      await openLink(input, { external: true });

      expect(openURLSpy).toHaveBeenCalledWith(expected);
      expect(mockOpenBrowserAsync).not.toHaveBeenCalled();
      expect(alertSpy).not.toHaveBeenCalled();
    }
  );

  it('catches Linking.openURL rejections for external HTTP(S) URLs', async () => {
    const url = 'https://aida-dhbw.sued.cloud';
    const error = new Error('No browser available');
    openURLSpy.mockRejectedValueOnce(error);

    await expect(openLink(url, { external: true })).resolves.toBeUndefined();

    expect(warnSpy).toHaveBeenCalledWith('Failed to open link:', url, error);
    expect(alertSpy).toHaveBeenCalledWith(
      'Link konnte nicht geöffnet werden',
      'Dieser Link konnte auf diesem Gerät nicht geöffnet werden.'
    );
  });

  it.each([
    ['mailto:apps@dhbw-loerrach.de', 'mailto:apps@dhbw-loerrach.de'],
    ['MAILTO:apps@dhbw-loerrach.de', 'mailto:apps@dhbw-loerrach.de'],
    ['tel:+49762120710', 'tel:+49762120710'],
    ['httpsomething://custom', 'httpsomething://custom'],
  ])(
    'opens non-HTTP(S) URLs with Linking.openURL: %s',
    async (input, expected) => {
      await openLink(input);

      expect(openURLSpy).toHaveBeenCalledWith(expected);
      expect(mockOpenBrowserAsync).not.toHaveBeenCalled();
      expect(alertSpy).not.toHaveBeenCalled();
    }
  );

  it.each(['mailto:apps@dhbw-loerrach.de', 'tel:+49762120710'])(
    'catches Linking.openURL rejections and shows an alert for %s',
    async (url) => {
      const error = new Error('No handler available');
      openURLSpy.mockRejectedValueOnce(error);

      await expect(openLink(url)).resolves.toBeUndefined();

      expect(warnSpy).toHaveBeenCalledWith('Failed to open link:', url, error);
      expect(alertSpy).toHaveBeenCalledWith(
        'Link konnte nicht geöffnet werden',
        'Dieser Link konnte auf diesem Gerät nicht geöffnet werden.'
      );
    }
  );

  it('catches WebBrowser.openBrowserAsync rejections and shows an alert', async () => {
    const url = 'https://www.dhbw-loerrach.de';
    const error = new Error('Browser unavailable');
    mockOpenBrowserAsync.mockRejectedValueOnce(error);

    await expect(openLink(url)).resolves.toBeUndefined();

    expect(warnSpy).toHaveBeenCalledWith('Failed to open link:', url, error);
    expect(alertSpy).toHaveBeenCalledWith(
      'Link konnte nicht geöffnet werden',
      'Dieser Link konnte auf diesem Gerät nicht geöffnet werden.'
    );
  });
});
