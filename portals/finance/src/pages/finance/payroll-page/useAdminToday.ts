import { useDateFormat } from '@duncit/app-settings';
import { dayKeyInZone } from '@duncit/utils';

/**
 * Today as a `YYYY-MM-DD` key on the admin time zone's calendar and the
 * admin's chosen clock — the day the server calls "today" when it checks a
 * pay date, whatever zone this browser is in. Always a real day: an unknown
 * zone reads as UTC rather than failing.
 */
export function useAdminToday(): string {
  const { now, timeZone } = useDateFormat({ timeZoneAware: true });
  return dayKeyInZone(now().getTime(), timeZone);
}
