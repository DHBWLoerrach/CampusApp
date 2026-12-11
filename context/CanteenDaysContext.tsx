import { createContext, useContext } from 'react';

// The weekdays behind the canteen tabs, computed once by the canteen layout.
// Tab titles and day screens read the same list, so they always agree on which
// day a tab shows, and the screens re-render when the layout moves to a new day.
const CanteenDaysContext = createContext<Date[] | null>(null);

export const CanteenDaysProvider = CanteenDaysContext.Provider;

export function useCanteenDays(): Date[] | null {
  return useContext(CanteenDaysContext);
}
