import type { BookingTermsTranslate } from './booking-terms';

/** What moved, already formatted for the reader. Blank parts are left out. */
export interface ScheduleChangeFacts {
  previousWhen: string;
  previousVenue: string;
  newWhen: string;
  newVenue: string;
  /** What giving the spot up pays back. Blank when nothing is left to pay back. */
  refund: string;
}

export interface ScheduleChangeCopy {
  title: string;
  intro: string;
  /** Before, then now. */
  plans: { key: 'before' | 'now'; label: string; value: string }[];
  /** What saying nothing does. */
  silence: string;
  keep: string;
  leave: string;
  confirmTitle: string;
  confirmBody: string;
  confirmYes: string;
  confirmNo: string;
}

const plan = (when: string, venue: string) => [when, venue].filter(Boolean).join(', ');

/** The card a guest answers when a pod they paid for moved to another time or venue. */
export function scheduleChangeCopy(t: BookingTermsTranslate, facts: ScheduleChangeFacts): ScheduleChangeCopy {
  const vars = { refund: facts.refund };
  return {
    title: t('bookingTerms.moved.title'),
    intro: facts.refund ? t('bookingTerms.moved.intro', { vars }) : t('bookingTerms.moved.introNoRefund'),
    plans: [
      {
        key: 'before',
        label: t('bookingTerms.moved.before'),
        value: plan(facts.previousWhen, facts.previousVenue),
      },
      { key: 'now', label: t('bookingTerms.moved.now'), value: plan(facts.newWhen, facts.newVenue) },
    ],
    silence: t('bookingTerms.moved.silence'),
    keep: t('bookingTerms.moved.keep'),
    leave: t('bookingTerms.moved.leave'),
    confirmTitle: t('bookingTerms.moved.confirmTitle'),
    confirmBody: facts.refund
      ? t('bookingTerms.moved.confirmBody', { vars })
      : t('bookingTerms.moved.confirmBodyNoRefund'),
    confirmYes: t('bookingTerms.moved.confirmYes'),
    confirmNo: t('bookingTerms.moved.confirmNo'),
  };
}

/** What the card says once answered. `refund` is what was paid back, blank for nothing. */
export function scheduleChangeAnswered(
  t: BookingTermsTranslate,
  decision: 'ACCEPTED' | 'CANCELLED' | null,
  refund: string,
): string {
  if (decision === 'ACCEPTED') return t('bookingTerms.moved.kept');
  return refund ? t('bookingTerms.moved.left', { vars: { refund } }) : t('bookingTerms.moved.leftNoRefund');
}
