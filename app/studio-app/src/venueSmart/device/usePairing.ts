import { useCallback, useEffect, useRef, useState } from 'react';
import { logs } from '@duncit/logs';
import { venuePairingCode, venuePairingCodeFromQr } from '@duncit/utils';

import { errorCode } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

import { useDeviceSessionStore } from './deviceSession.store';
import {
  acceptPairing,
  declinePairing,
  pairingErrorKey,
  previewPairing,
  type PairingPreview,
} from './pairing';

export type PairingStep =
  { kind: 'code' } | { kind: 'review'; code: string; preview: PairingPreview };
export type PairingBusy = 'preview' | 'join' | 'decline' | null;
/** A line under the step: an error, or the calm note after a decline. */
export interface PairingNote {
  key: string;
  tone: 'error' | 'info';
}

export interface Pairing {
  step: PairingStep;
  busy: PairingBusy;
  note: PairingNote | null;
  check: (code: string) => void;
  /** A scanned QR's text (the pairing link or a bare code): its code is checked; any other QR gets the dead-code line. */
  scanned: (payload: string) => void;
  join: () => void;
  decline: () => void;
  changeCode: () => void;
}

/**
 * The pairing flow: the code, then what it joins, then Join or Decline. A code
 * a scanned QR brought (`initialCode`) is checked at once. Joining keeps the
 * session, and the navigator turns this phone into the venue device. Failures
 * show a plain line and are logged by their code only (never the pairing code).
 */
export function usePairing(initialCode: string | null): Pairing {
  const [step, setStep] = useState<PairingStep>({ kind: 'code' });
  const [busy, setBusy] = useState<PairingBusy>(null);
  const [note, setNote] = useState<PairingNote | null>(null);

  const run = useCallback(async (kind: Exclude<PairingBusy, null>, work: () => Promise<void>) => {
    setBusy(kind);
    setNote(null);
    try {
      await work();
    } catch (error: unknown) {
      setNote({ key: pairingErrorKey(error), tone: 'error' });
      logs.mobileApp.warn('venue-device', `pairing-${kind}`, { code: errorCode(error) });
    } finally {
      setBusy(null);
    }
  }, []);

  const check = useCallback(
    (code: string) =>
      fireAndForget(
        run('preview', async () =>
          setStep({ kind: 'review', code, preview: await previewPairing(code) }),
        ),
      ),
    [run],
  );

  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || !initialCode) return;
    asked.current = true;
    check(initialCode);
  }, [initialCode, check]);

  // What the QR scanner (PairQrScanner) read: `duncitvenue://pair?code=XXXXXX`, or the six digits alone.
  const scanned = (payload: string) => {
    const code = venuePairingCodeFromQr(payload) ?? venuePairingCode(payload);
    if (code) check(code);
    else setNote({ key: 'venueSmart.device.pair.invalid', tone: 'error' });
  };

  const join = () => {
    if (step.kind !== 'review') return;
    fireAndForget(
      run('join', async () => {
        await useDeviceSessionStore.getState().start(await acceptPairing(step.code, step.preview));
      }),
    );
  };

  const decline = () => {
    if (step.kind !== 'review') return;
    fireAndForget(
      run('decline', async () => {
        await declinePairing(step.code);
        setStep({ kind: 'code' });
        setNote({ key: 'venueSmart.device.pair.declined', tone: 'info' });
      }),
    );
  };

  const changeCode = () => {
    setStep({ kind: 'code' });
    setNote(null);
  };

  return { step, busy, note, check, scanned, join, decline, changeCode };
}
