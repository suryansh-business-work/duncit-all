import { useId } from 'react';
import { Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { AiLimitForm } from '../../../forms/ai-limit';
import { AiLimitExtraForm } from '../../../forms/ai-limit-extra';
import type { LimitActions } from './useLimitActions';

const FORM_ID = 'ai-limit-form';

/** The dialogs the limit actions open: change a limit, or give extra for this period. */
export default function LimitDialogs({ actions }: Readonly<{ actions: LimitActions }>) {
  const { t } = useTranslation();
  const titleId = useId();
  const { dialog } = actions;
  if (!dialog) return null;
  const name = dialog.row.name || dialog.row.key;
  const title = dialog.kind === 'limit' ? t('ai.limits.changeTitle', { vars: { name } }) : t('ai.limits.extraTitle', { vars: { name } });
  return (
    <Dialog open onClose={actions.closeDialog} fullWidth maxWidth="xs" aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent>
        {dialog.kind === 'limit' ? (
          <AiLimitForm formId={FORM_ID} row={dialog.row} onSubmit={(values) => actions.saveLimit(dialog.row, values)} />
        ) : (
          <AiLimitExtraForm formId={FORM_ID} onSubmit={(values) => actions.saveExtra(dialog.row, values)} />
        )}
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={actions.closeDialog}>{t('ai.limits.cancel')}</DuncitButton>
        <DuncitButton type="submit" form={FORM_ID} variant="contained">
          {t('ai.limits.save')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
