import { useEffect, useMemo, useState } from 'react';
import { Text, YStack } from 'tamagui';
import {
  PHONE_OTP_FLAG,
  buildContactChangeLabels,
  contactChangeNeedsOtp,
  contactDraftFrom,
  contactSubmitAction,
  type ContactChannel,
  type ContactDraft,
  type ContactSnapshot,
} from '@duncit/utils';

import { DuncitDialog } from '@/components/DuncitDialog';
import { useContactChange } from '@/hooks/useContactChange';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useTranslation } from '@/hooks/useTranslation';
import { ContactOtpStep } from './ContactOtpStep';
import { ContactValueStep } from './ContactValueStep';

interface Props {
  /** Null while nothing is being changed — that is also what closes the sheet. */
  channel: ContactChannel | null;
  /** What the account holds now, so the box opens on the current value. */
  snapshot: ContactSnapshot;
  onClose: () => void;
  /** Called with the value just stored, and whether a code proved it. */
  onSaved: (channel: ContactChannel, draft: ContactDraft, verified: boolean) => void;
}

/**
 * Changing one contact detail. Tamagui twin of mWeb's <ChangeContactDialog/>.
 *
 * One sheet for all three channels rather than three: the refusals and the
 * wording are identical, and only the box in step one differs — which is a
 * prop, not a screen. The address and the WhatsApp number are proved by a code
 * sent to the new value. The contact number follows PHONE_OTP_FLAG: on, an SMS
 * code proves it the same way; off, it is stored the moment step one is
 * submitted, with no second step and nothing to explain about a code. The
 * logic both surfaces drive lives in @duncit/utils (rule 40).
 */
export function ChangeContactSheet({ channel, snapshot, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const labels = useMemo(() => buildContactChangeLabels(t), [t]);
  const phoneOtp = useFeatureFlag(PHONE_OTP_FLAG);
  // Held here, not in the step, so the code box still knows which value the
  // code was sent for when it comes to confirm it.
  const [draft, setDraft] = useState<ContactDraft | null>(null);

  const active = channel;
  const change = useContactChange(active ?? 'EMAIL', () => {
    if (active && draft) onSaved(active, draft, true);
    onClose();
  });
  const { reset, noteEdit } = change;

  // A sheet opened for a second channel must not inherit the first one's
  // half-finished code.
  useEffect(() => {
    reset();
    setDraft(null);
  }, [active, reset]);

  if (!active) return null;

  const copy = labels.channel(active);
  const { state } = change;
  const needsCode = contactChangeNeedsOtp(active, phoneOtp);

  const handleSend = async (next: ContactDraft) => {
    const action = contactSubmitAction(snapshot, active, next, phoneOtp);
    if (action === 'UNCHANGED') {
      change.setError(labels.unchanged);
      return;
    }
    setDraft(next);
    if (action === 'SEND_CODE') {
      change.sendCode(next);
      return;
    }
    // Closed here, not from the hook: only this sheet holds what was stored.
    if (await change.saveWithoutCode(next)) {
      onSaved(active, next, false);
      onClose();
    }
  };

  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID="change-contact-sheet"
      title={copy.changeTitle}
      closeLabel={labels.cancel}
    >
      <YStack gap={12}>
        {state.error ? (
          <Text fontSize={13} color="$danger" testID="contact-change-error" role="alert">
            {state.error}
          </Text>
        ) : null}
        {state.step === 'ENTER' ? (
          <ContactValueStep
            channel={active}
            labels={labels}
            // The draft they already typed, when there is one: "Change this"
            // exists to fix a typo, and reseeding from the account would throw
            // away the number they came back to correct.
            defaultValues={draft ?? contactDraftFrom(snapshot, active)}
            snapshot={snapshot}
            edited={state.edited}
            busy={state.sending}
            blocked={!!state.error}
            phoneOtp={phoneOtp}
            onSend={handleSend}
            onEdit={noteEdit}
          />
        ) : (
          <ContactOtpStep
            labels={labels}
            sentTo={state.sentTo}
            testCode={state.testCode}
            busy={state.verifying}
            timer={change.timer}
            resending={state.sending}
            onResend={() => draft && change.sendCode(draft)}
            onVerify={(otp) => draft && change.verify(draft, otp)}
            onEditValue={change.editValue}
          />
        )}
        {needsCode ? (
          <Text fontSize={12} color="$muted">
            {labels.whyOtp}
          </Text>
        ) : null}
      </YStack>
    </DuncitDialog>
  );
}
