import { render, screen } from '@testing-library/react-native';
import { createCanteenDayScreen } from '@/components/canteen/CanteenDayScreen';
import { CanteenDaysProvider } from '@/context/CanteenDaysContext';

// Prints the date the screen hands to the day view.
jest.mock('@/components/canteen/CanteenDayView', () => {
  const { Text } = require('react-native');
  const { format } = require('date-fns');
  return {
    __esModule: true,
    default: ({ date }: { date: Date }) => (
      <Text>{format(date, 'yyyy-MM-dd')}</Text>
    ),
  };
});

const MONDAY_WEEK = [26, 27, 28, 29, 30].map((d) => new Date(2026, 9, d));
const TUESDAY_WEEK = [27, 28, 29, 30]
  .map((d) => new Date(2026, 9, d))
  .concat(new Date(2026, 10, 2));

describe('createCanteenDayScreen', () => {
  it('shows the day the canteen layout assigned to its tab', async () => {
    const DayTwo = createCanteenDayScreen(2);
    await render(
      <CanteenDaysProvider value={MONDAY_WEEK}>
        <DayTwo />
      </CanteenDaysProvider>
    );

    expect(screen.getByText('2026-10-28')).toBeTruthy();
  });

  it('follows the layout to the next day', async () => {
    const DayTwo = createCanteenDayScreen(2);
    const { rerender } = await render(
      <CanteenDaysProvider value={MONDAY_WEEK}>
        <DayTwo />
      </CanteenDaysProvider>
    );

    await rerender(
      <CanteenDaysProvider value={TUESDAY_WEEK}>
        <DayTwo />
      </CanteenDaysProvider>
    );

    expect(screen.getByText('2026-10-29')).toBeTruthy();
  });
});
