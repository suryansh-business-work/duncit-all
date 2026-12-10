import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import {
  makeVenueOfferRejectSchema,
  venueOfferRejectDefaults,
  type VenueOfferRejectValues,
} from '@duncit/forms/schemas';

import { FormTextField } from '@/components/FormTextField';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import type { AnswerChoice, AnswerCopy } from './answer-copy';
import { AnswerSheetFrame } from './AnswerSheetFrame';

interface Props {
  /** The answer being confirmed. Mounted per answer, so every one starts blank. */
  choice: AnswerChoice;
  /** The sheet's words for that answer (`offerAnswerCopy`). */
  copy: AnswerCopy;
  busy: boolean;
  /** Why the server refused the answer; the sheet stays open to show it. */
  error: string | null;
  onClose: () => void;
  /** The reason typed (always '' for an accept). */
  onConfirm: (reason: string) => void;
}

/**
 * Accept — one confirmation naming exactly what goes live — or reject, with an
 * optional reason for the other side (`makeVenueOfferRejectSchema`, the same
 * rule the web reads). The app's own sheet, never the platform alert (rule 28).
 * mWeb twin: AnswerOfferDialog.
 */
export function OfferAnswerSheet({
  choice,
  copy,
  busy,
  error,
  onClose,
  onConfirm,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const accept = choice === 'accept';
  const schema = useMemo(() => makeVenueOfferRejectSchema(t), [t]);
  const { control, handleSubmit } = useForm<
    VenueOfferRejectValues,
    unknown,
    VenueOfferRejectValues
  >({
    resolver: formResolver<VenueOfferRejectValues>(schema),
    defaultValues: venueOfferRejectDefaults,
  });
  const submit = handleSubmit((values) => onConfirm(accept ? '' : values.reason.trim()));

  return (
    <AnswerSheetFrame
      testID="offer-answer-sheet"
      copy={copy}
      confirmLabel={accept ? t('availability.offers.accept') : t('availability.offers.reject')}
      destructive={!accept}
      busy={busy}
      error={error}
      onClose={onClose}
      onSubmit={submit}
    >
      {accept ? null : (
        <FormTextField
          control={control}
          name="reason"
          label={copy.reasonLabel}
          multiline
          numberOfLines={3}
        />
      )}
    </AnswerSheetFrame>
  );
}
