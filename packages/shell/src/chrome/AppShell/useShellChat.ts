import { useCallback, useState } from 'react';

/**
 * The docked staff chat's open state. It belongs to the layout rather than to
 * the button: the panel is a sibling of the main content, and opening it narrows
 * that content instead of covering it.
 *
 * Stable identities, not inline arrows. The panel keys effects off these —
 * restoring what was open, and showing itself when a call arrives. An arrow
 * rebuilt on every render makes those effects run on every render, which turns
 * "reopen it if it was open" into "reopen it, always", and the close button
 * cannot win.
 */
export function useShellChat() {
  const [chatOpen, setChatOpen] = useState(false);
  const openChat = useCallback(() => setChatOpen(true), []);
  const closeChat = useCallback(() => setChatOpen(false), []);
  const toggleChat = useCallback(() => setChatOpen((current) => !current), []);
  return { chatOpen, openChat, closeChat, toggleChat };
}
