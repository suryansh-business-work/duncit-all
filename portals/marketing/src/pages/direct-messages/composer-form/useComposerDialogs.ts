import { useState } from 'react';
import { useBlankGuard, type BlankGuardWiring } from '../blanks-form';
import { DEFAULT_REPLY_OPTIONS, type SocialReplyOptions } from '../reply-options-form';

interface Wiring extends BlankGuardWiring {
  /** The AI's draft, or null when there is none. */
  onSuggest: (options: SocialReplyOptions) => Promise<string | null>;
}

/**
 * What stands between the message box and the AI, and between the box and the
 * person: how to write the suggestion is asked first, and a message that still
 * has blanks asks for them before it goes into the box or out.
 */
export function useComposerDialogs({ onSuggest, place, deliver }: Wiring) {
  const [asking, setAsking] = useState(false);
  const [options, setOptions] = useState<SocialReplyOptions>({ ...DEFAULT_REPLY_OPTIONS });
  const guard = useBlankGuard({ place, deliver });

  const suggest = async (picked: SocialReplyOptions) => {
    setOptions(picked);
    const draft = await onSuggest(picked);
    // Refused or empty: why is already on screen, and the options stay open to be changed.
    if (!draft) return;
    setAsking(false);
    guard.offer(draft);
  };

  return {
    ...guard,
    ask: () => setAsking(true),
    asking: asking ? { initial: options, onSubmit: suggest, onCancel: () => setAsking(false) } : null,
  };
}
