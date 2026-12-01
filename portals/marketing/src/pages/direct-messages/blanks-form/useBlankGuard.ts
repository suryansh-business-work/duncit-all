import { useState } from 'react';
import { hasPlaceholder } from '@duncit/regex';

/** A message with blanks, and whether filling them in sends it. */
interface Filling {
  text: string;
  sending: boolean;
}

export interface BlankGuardWiring {
  /** Put words in the message box. */
  place: (text: string) => void;
  /** Send them. `asWritten` is the sender saying the brackets in them are meant. */
  deliver: (text: string, asWritten: boolean) => Promise<void>;
}

/**
 * Stands between a message box and the person: an AI draft with blanks asks for
 * them before it goes into the box, and nothing with a blank is sent unasked.
 */
export function useBlankGuard({ place, deliver }: BlankGuardWiring) {
  const [filling, setFilling] = useState<Filling | null>(null);

  const filled = async (text: string, sending: boolean) => {
    setFilling(null);
    place(text);
    if (sending) await deliver(text, false);
  };
  const asWritten = async ({ text, sending }: Filling) => {
    setFilling(null);
    if (sending) await deliver(text, true);
    else place(text);
  };

  return {
    /** A draft for the box. */
    offer: (text: string): void => {
      if (hasPlaceholder(text)) setFilling({ text, sending: false });
      else place(text);
    },
    /** What is in the box, to send. */
    send: async (text: string): Promise<void> => {
      if (hasPlaceholder(text)) setFilling({ text, sending: true });
      else await deliver(text, false);
    },
    /** What BlanksDialog is drawn with; null while there is nothing to ask. */
    dialog: filling && {
      ...filling,
      onFilled: (text: string) => filled(text, filling.sending),
      onAsWritten: () => asWritten(filling),
      onCancel: () => setFilling(null),
    },
  };
}
