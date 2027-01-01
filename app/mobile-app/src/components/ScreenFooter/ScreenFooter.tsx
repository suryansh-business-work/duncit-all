import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

/** Hands a screen frame the block to keep under its scroll. */
const SetScreenFooter = createContext<((footer: ReactNode) => void) | null>(null);

/**
 * Wraps a screen's scroll so something drawn deep inside it — a form's Save —
 * can stay pinned below it. The frame owns the place, the form owns the button.
 */
export function ScreenFooterProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [footer, setFooter] = useState<ReactNode>(null);
  return (
    <SetScreenFooter.Provider value={setFooter}>
      {children}
      {footer}
    </SetScreenFooter.Provider>
  );
}

/** Pins its children under the screen; with no frame to pin to, draws them in place. */
export function ScreenFooter({ children }: Readonly<{ children: ReactNode }>) {
  const setFooter = useContext(SetScreenFooter);

  useEffect(() => {
    setFooter?.(children);
  }, [children, setFooter]);

  useEffect(() => () => setFooter?.(null), [setFooter]);

  return setFooter ? null : <>{children}</>;
}
