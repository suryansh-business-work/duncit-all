import { useId } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { CREATE_COMPETITOR_SUGGESTION } from '../queries';
import { useAction } from '../useAction';
import SuggestionForm from './suggestion.form';
import type { SuggestionFormValues } from './suggestion.types';

interface Props {
  open: boolean;
  businessId: string;
  onClose: () => void;
  onSaved: () => void;
}

/** Write a suggestion for one business. */
export default function SuggestionDialog({ open, businessId, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const { busy, run } = useAction();
  const [create] = useMutation(CREATE_COMPETITOR_SUGGESTION);
  const save = async (values: SuggestionFormValues) => {
    const done = await run('suggestion', () => create({ variables: { input: { ...values, business_id: businessId } } }), t('marketing.competitors.saved'));
    if (done) {
      onSaved();
      onClose();
    }
    return done;
  };
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="suggestion-dialog">
      <DialogTitle id={titleId}>{t('marketing.competitors.suggestions.add')}</DialogTitle>
      <DialogContent>{open && <SuggestionForm busy={busy} onSubmit={save} onCancel={onClose} />}</DialogContent>
    </Dialog>
  );
}
