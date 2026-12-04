import { render, fireEvent } from '@testing-library/react-native';
import ErrorWithReloadButton from '@/components/ui/ErrorWithReloadButton';

jest.mock('@/hooks/useThemeColor', () => ({
  useThemeColor: () => '#E2001A',
}));

describe('ErrorWithReloadButton', () => {
  it.each([
    [
      'the error message',
      new Error('Netzwerkfehler'),
      undefined,
      'Netzwerkfehler',
    ],
    [
      'a custom message first',
      new Error('boom'),
      'Kurs nicht gefunden',
      'Kurs nicht gefunden',
    ],
    [
      'a fallback for an empty message',
      new Error(''),
      undefined,
      'Bitte versuche es später erneut.',
    ],
  ])('shows %s', async (_label, error, message, expected) => {
    const { getByText } = await render(
      <ErrorWithReloadButton
        error={error}
        message={message}
        isFetching={false}
        refetch={jest.fn()}
      />
    );

    expect(getByText('Ein Fehler ist aufgetreten:')).toBeTruthy();
    expect(getByText(expected)).toBeTruthy();
  });

  it('calls refetch from the labelled reload button', async () => {
    const refetch = jest.fn();
    const { getByLabelText, getByText } = await render(
      <ErrorWithReloadButton
        error={new Error('Netzwerkfehler')}
        isFetching={false}
        refetch={refetch}
      />
    );

    expect(getByText('Neu laden')).toBeTruthy();
    await fireEvent.press(getByLabelText('Erneut laden'));

    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('shows the reloading state while fetching', async () => {
    const { getByText } = await render(
      <ErrorWithReloadButton
        error={new Error('Netzwerkfehler')}
        isFetching
        refetch={jest.fn()}
      />
    );

    expect(getByText('Wird neu geladen…')).toBeTruthy();
  });
});
