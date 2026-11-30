import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import PeriodFields from '../PeriodFields';
import { blankPeriod, type PeriodValues } from '../period';
import { chatReviewSchema, type ChatReviewFormProps } from './chat-review.types';

/** Which days the AI reviews. */
export default function ChatReviewForm({ busy, onSubmit }: Readonly<ChatReviewFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => chatReviewSchema(t), [t]);
  const { control, handleSubmit } = useForm<PeriodValues>({ defaultValues: blankPeriod(), resolver: zodResolver(schema) });
  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} data-testid="chat-review-form">
      <Stack spacing={1} sx={{ pt: 1 }}>
        <PeriodFields control={control} />
        <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
          <DuncitButton type="submit" variant="contained" startIcon={<AutoAwesomeIcon />} loading={busy} data-testid="chat-review-submit">
            {t('marketing.chats.reviewRun')}
          </DuncitButton>
        </Stack>
      </Stack>
    </form>
  );
}
