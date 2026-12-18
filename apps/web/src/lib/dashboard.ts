import { addDaysIso, localDayRange, zonedParts } from '@appointly/shared';

/** Time windows the dashboard queries, all in the business's time zone. */
export function dashboardWindows(now: Date, timeZone: string) {
  const today = zonedParts(now, timeZone).date;
  const todayRange = localDayRange(today, timeZone);
  return {
    today,
    todayFrom: todayRange.from,
    todayTo: todayRange.to,
    /** Upcoming: from now to the end of the 7th local day after today. */
    upcomingFrom: now.toISOString(),
    upcomingTo: localDayRange(addDaysIso(today, 7), timeZone).to,
    /** Analytics range for the no-show rate (business-local dates, inclusive). */
    last30From: addDaysIso(today, -29),
  };
}
