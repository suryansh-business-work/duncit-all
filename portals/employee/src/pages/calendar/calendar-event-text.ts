import {
  HR_CALENDAR_EVENT_KIND_KEYS,
  HR_HALF_DAY_KEYS,
  HR_LEAVE_STATUSES,
  HR_LEAVE_STATUS_KEYS,
  formatMonthKey,
  type HrLeaveStatus,
} from '@duncit/utils';
import type { Translate } from '../../lib/hr-format';
import type { CalendarEvent } from './queries';

export interface CalendarEventText {
  /** What the event is: "Salary for November 2026", "Asha Rao — Casual leave". */
  title: string;
  /** Its standing, when it has one: "Waiting · First half", "Released by Finance". */
  detail: string | null;
}

const isLeaveStatus = (status: string): status is HrLeaveStatus => (HR_LEAVE_STATUSES as readonly string[]).includes(status);

/**
 * The words for one calendar event. The server sends data only (kind, name,
 * leave type, status, the month it is about) so the sentence is written here,
 * in the reader's language. A missing name falls back to the kind's own label.
 */
export function calendarEventText(t: Translate, locale: string, event: CalendarEvent): CalendarEventText {
  const kind = t(HR_CALENDAR_EVENT_KIND_KEYS[event.kind]);
  const name = event.name ?? kind;
  const leaveType = event.detail ?? kind;
  const month = event.ref_month ? formatMonthKey(event.ref_month, locale) : kind;
  const status = event.status && isLeaveStatus(event.status) ? t(HR_LEAVE_STATUS_KEYS[event.status]) : null;
  const half = event.half_day ? t(HR_HALF_DAY_KEYS[event.half_day]) : null;
  const leaveDetail = [status, half].filter(Boolean).join(' · ') || null;

  switch (event.kind) {
    case 'HOLIDAY':
      return { title: name, detail: null };
    case 'LEAVE':
      return { title: name, detail: leaveDetail };
    case 'TEAM_LEAVE':
      return { title: t('employeeSelf.calendar.event.teamLeave', { vars: { name, leaveType } }), detail: leaveDetail };
    case 'PAYDAY':
      return {
        title: t('employeeSelf.calendar.event.payday', { vars: { month } }),
        detail: event.status === 'SCHEDULED' ? t('employeeSelf.calendar.paydayScheduled') : t('employeeSelf.calendar.paydayExpected'),
      };
    default:
      return { title: t('employeeSelf.calendar.event.targetDue', { vars: { month } }), detail: null };
  }
}
