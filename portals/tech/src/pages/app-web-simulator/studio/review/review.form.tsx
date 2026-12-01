import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { BLANK_REVIEW, REVIEW_NOTE_MAX, reviewSchema, type ReviewForm } from './review.types';

interface Props {
  busy: boolean;
  /** What the person decided, and the note they wrote with it. */
  onDecide: (approve: boolean, note: string) => Promise<void>;
}

/** A person decides: approve or reject, with a note. */
export default function ReviewFormBody({ busy, onDecide }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(
    () => reviewSchema({ noteTooLong: t('simulatorStudio.review.noteTooLong', { vars: { max: REVIEW_NOTE_MAX } }) }),
    [t],
  );
  const { control, handleSubmit } = useForm<ReviewForm>({ resolver: zodResolver(schema), defaultValues: BLANK_REVIEW });
  const decide = (approve: boolean) => handleSubmit(({ note }) => onDecide(approve, note));

  return (
    <Stack component="form" noValidate spacing={1} aria-label={t('simulatorStudio.review.formLabel')} onSubmit={decide(true)}>
      <RhfTextField control={control} name="note" label={t('simulatorStudio.review.note')} multiline minRows={2} />
      <Stack direction="row" spacing={1}>
        <DuncitButton type="submit" variant="contained" color="success" startIcon={<CheckIcon />} loading={busy}>
          {t('simulatorStudio.review.approve')}
        </DuncitButton>
        <DuncitButton variant="outlined" color="error" startIcon={<CloseIcon />} disabled={busy} onClick={decide(false)}>
          {t('simulatorStudio.review.reject')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
