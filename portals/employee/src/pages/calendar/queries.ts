import { gql } from '@apollo/client';
import type { HrCalendarEvent, MyHrCalendar, QueryMyHrCalendarArgs } from '@duncit/gql-types';

/** Employee > My Calendar: one month's holidays, my leave, my team's leave, payday and target due date. The dashboard reads this month. */
export const MY_HR_CALENDAR = gql`
  query MyHrCalendar($month: String!) {
    myHrCalendar(month: $month) {
      month
      weekly_off_days
      events {
        kind
        start_date
        end_date
        name
        detail
        status
        half_day
        ref_month
      }
    }
  }
`;

export type CalendarEvent = Pick<HrCalendarEvent, 'kind' | 'start_date' | 'end_date' | 'name' | 'detail' | 'status' | 'half_day' | 'ref_month'>;
export type CalendarMonth = Pick<MyHrCalendar, 'month' | 'weekly_off_days'> & { events: CalendarEvent[] };
export type MyHrCalendarData = { myHrCalendar: CalendarMonth };
export type MyHrCalendarVars = QueryMyHrCalendarArgs;
