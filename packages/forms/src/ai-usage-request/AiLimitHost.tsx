import { useEffect, useState } from 'react';
import { listenForAiLimit, type AiLimitNotice } from '@duncit/utils';
import AiLimitDialog from './AiLimitDialog';
import type { AiLimitHostProps } from './ai-usage-request.types';

/**
 * The "AI usage limit reached" dialog, mounted once per app. Opens on the event
 * the transport, a streamed answer or a voice call raises, so no AI screen has
 * to know about limits; a second refusal while it is open changes nothing.
 */
export default function AiLimitHost({ onSeeUsage, ...dialog }: Readonly<AiLimitHostProps>) {
  const [notice, setNotice] = useState<AiLimitNotice | null>(null);
  useEffect(() => listenForAiLimit((next) => setNotice((open) => open ?? next)), []);

  if (!notice) return null;
  const close = () => setNotice(null);
  const seeUsage = onSeeUsage && (() => {
    close();
    onSeeUsage();
  });
  return <AiLimitDialog {...dialog} notice={notice} onClose={close} onSeeUsage={seeUsage} />;
}
