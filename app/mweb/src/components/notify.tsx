import { useEffect, useState } from 'react';
import { Alert, Snackbar } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { VENUE_TOAST_LIST_VAR, VENUE_TOAST_ROOM } from './venue-request-toast/toastRoom';

type Severity = 'info' | 'success' | 'warning' | 'error';
const EVENT = 'duncit:notify';
/** The menu's published offset already counts the card; without a menu the card's room is added here. */
const SNACKBAR_BOTTOM = `calc(var(--duncit-bottom-nav-overlay-offset, calc(88px + ${VENUE_TOAST_ROOM})) + var(${VENUE_TOAST_LIST_VAR}, 0px))`;

/** One thing the reader can do about the notification, e.g. "Go to cart". */
export interface NotifyAction {
  label: string;
  onClick: () => void;
}

interface Payload {
  message: string;
  severity: Severity;
  duration?: number;
  action?: NotifyAction;
}

/** Imperative notification — replaces window.alert() across the mWeb app. A
 * new one replaces the one on screen, so repeated calls never stack. */
export function notify(
  message: string,
  severity: Severity = 'info',
  duration = 4000,
  action?: NotifyAction,
) {
  if (globalThis.window === undefined) return;
  globalThis.dispatchEvent(
    new CustomEvent<Payload>(EVENT, { detail: { message, severity, duration, action } })
  );
}

export const notifyError = (msg: string) => notify(msg, 'error');
export const notifySuccess = (msg: string) => notify(msg, 'success');

export function NotifyHost() {
  const [item, setItem] = useState<Payload | null>(null);
  // Closing only hides it: the words and the colour stay while it fades out.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<Payload>).detail;
      if (!detail?.message?.trim()) return;
      setItem(detail);
      setOpen(true);
    };
    globalThis.addEventListener(EVENT, handler);
    return () => globalThis.removeEventListener(EVENT, handler);
  }, []);
  const action = item?.action;
  return (
    <Snackbar
      data-testid="notify-host"
      open={open}
      autoHideDuration={item?.duration ?? 4000}
      onClose={(_, reason) => {
        if (reason === 'clickaway') return;
        setOpen(false);
      }}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      // Above the bottom menu and the venue's waiting-requests card, its open list included.
      sx={{ bottom: `${SNACKBAR_BOTTOM} !important` }}
    >
      <Alert
        data-testid="notify-host-alert"
        severity={item?.severity ?? 'info'}
        onClose={() => setOpen(false)}
        variant="filled"
        sx={{ width: '100%' }}
        // MUI draws `action` in place of the close icon; the snackbar still
        // hides itself, and pressing the action closes it.
        action={
          action && (
            <DuncitButton
              data-testid="notify-host-action"
              color="inherit"
              size="small"
              onClick={() => {
                setOpen(false);
                action.onClick();
              }}
            >
              {action.label}
            </DuncitButton>
          )
        }
      >
        {item?.message}
      </Alert>
    </Snackbar>
  );
}
