import { useMemo, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { DUPLICATE_AUDIENCE_LIST } from '../queries';
import { duplicateListSchema, type DuplicateListValues } from './duplicate-list.types';

const FORM_ID = 'duplicate-audience-list';

interface Props {
  list: { id: string; name: string };
  onClose: () => void;
  onDone: (copy: { id: string; name: string }) => void;
}

/** A Fixed copy of whoever a list holds right now. */
export default function DuplicateListDialog({ list, onClose, onDone }: Readonly<Props>) {
  const { t } = useTranslation();
  const [error, setError] = useState('');
  const schema = useMemo(() => duplicateListSchema(t), [t]);
  const { control, handleSubmit } = useForm<DuplicateListValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: t('marketing.audiences.duplicate.suffix', { vars: { name: list.name } }).slice(0, 120) },
    mode: 'onBlur',
  });
  const [duplicate, { loading }] = useMutation<{ duplicateAudienceListAsFixed: { id: string; name: string } }>(DUPLICATE_AUDIENCE_LIST);

  const submit = async ({ name }: DuplicateListValues) => {
    setError('');
    try {
      const { data } = await duplicate({ variables: { id: list.id, name } });
      if (data) onDone(data.duplicateAudienceListAsFixed);
    } catch (e) {
      setError(parseApiError(e, t('marketing.audiences.duplicate.failed')));
    }
  };

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={loading ? undefined : onClose} aria-labelledby="duplicate-list-title">
      <DialogTitle id="duplicate-list-title">{t('marketing.audiences.duplicate.title')}</DialogTitle>
      <DialogContent>
        <Stack component="form" id={FORM_ID} spacing={2} sx={{ pt: 1 }} onSubmit={handleSubmit(submit)} noValidate>
          <Typography variant="body2">{t('marketing.audiences.duplicate.text', { vars: { name: list.name } })}</Typography>
          {error && <Alert severity="error">{error}</Alert>}
          <RhfTextField control={control} name="name" label={t('marketing.audiences.duplicate.name')} required />
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} disabled={loading}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" form={FORM_ID} variant="contained" loading={loading}>
          {t('marketing.audiences.duplicate.confirm')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
