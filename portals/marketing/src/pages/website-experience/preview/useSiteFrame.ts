import { useEffect, useRef, useState } from 'react';
import { readSiteMessage, sendToSite, type FrameState, type PortalMessage, type PreviewMode, type PreviewTheme } from './bridge';

/** How long a website has to answer before the panel says that it does not. */
export const ANSWER_MS = 15_000;

/** One thing to ask of the page. A new `id` sends it, the same words or not. */
export interface FrameCommand {
  id: number;
  message: PortalMessage;
}

interface Args {
  url: string;
  origin: string;
  /** Unsaved work to draw instead of what the page was opened with; null for none. */
  config: unknown;
  mode: PreviewMode;
  theme: PreviewTheme;
  command?: FrameCommand | null;
  onState?: (state: FrameState) => void;
}

/**
 * One preview frame's talk with the website in it: once the page says it is
 * ready it is sent the work, the mode and the theme, and again whenever one of
 * them changes; what it drew comes back through `onState`.
 */
export function useSiteFrame({ url, origin, config, mode, theme, command, onState }: Readonly<Args>) {
  const frame = useRef<HTMLIFrameElement>(null);
  // A page that was opened again says so again, and is sent everything again.
  const [opened, setOpened] = useState<{ url: string } | null>(null);
  const [late, setLate] = useState('');
  const ready = opened?.url === url ? opened : null;
  const lastCommand = useRef<FrameCommand | null>(null);

  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.origin !== origin) return;
      const message = readSiteMessage(event, origin, frame.current?.contentWindow);
      if (message?.type === 'ready') setOpened({ url });
      else if (message) onState?.({ rendered: message.rendered, hidden: message.hidden, errors: message.errors });
    };
    globalThis.addEventListener('message', listen);
    return () => globalThis.removeEventListener('message', listen);
  }, [onState, origin, url]);

  useEffect(() => {
    const timer = setTimeout(() => setLate(url), ANSWER_MS);
    return () => clearTimeout(timer);
  }, [url]);

  useEffect(() => {
    if (ready && config) sendToSite(frame.current?.contentWindow, origin, { type: 'config', config });
  }, [config, origin, ready]);

  useEffect(() => {
    if (ready) sendToSite(frame.current?.contentWindow, origin, { type: 'mode', mode });
  }, [mode, origin, ready]);

  useEffect(() => {
    if (ready) sendToSite(frame.current?.contentWindow, origin, { type: 'theme', theme });
  }, [origin, ready, theme]);

  useEffect(() => {
    // Once for each command: being ready again does not repeat the last one.
    if (!command || lastCommand.current === command) return;
    lastCommand.current = command;
    if (ready) sendToSite(frame.current?.contentWindow, origin, command.message);
  }, [command, origin, ready]);

  return { frame, ready: Boolean(ready), silent: !ready && late === url };
}
