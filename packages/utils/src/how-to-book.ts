import type { CommTranslate } from './comm-preference';

export interface BookingStep {
  key: 'pick' | 'book' | 'ticket' | 'enjoy';
  title: string;
  text: string;
}

export interface BookingQuestion {
  key: 'cancel' | 'friend';
  question: string;
  answer: string;
}

export interface BookingGuide {
  steps: BookingStep[];
  questions: BookingQuestion[];
}

/**
 * "How to book a pod", in words mWeb and the native app share. The answers state the booking rules
 * the server keeps (pod.seats, backout and cancel-spot): change a rule there and the words here too.
 */
export function howToBook(t: CommTranslate): BookingGuide {
  return {
    steps: [
      { key: 'pick', title: t('mweb.howToBook.pickTitle'), text: t('mweb.howToBook.pickText') },
      { key: 'book', title: t('mweb.howToBook.bookTitle'), text: t('mweb.howToBook.bookText') },
      { key: 'ticket', title: t('mweb.howToBook.ticketTitle'), text: t('mweb.howToBook.ticketText') },
      { key: 'enjoy', title: t('mweb.howToBook.enjoyTitle'), text: t('mweb.howToBook.enjoyText') },
    ],
    questions: [
      { key: 'cancel', question: t('mweb.howToBook.cancelQuestion'), answer: t('mweb.howToBook.cancelAnswer') },
      { key: 'friend', question: t('mweb.howToBook.friendQuestion'), answer: t('mweb.howToBook.friendAnswer') },
    ],
  };
}
