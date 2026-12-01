import { useId } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { ADD_COMPETITOR_SOURCE } from '../queries';
import { useAction } from '../useAction';
import type { Owner } from '../types';
import SourceForm, { toSourceInput } from './source.form';
import type { SourceFormValues } from './source.types';

interface Props {
  open: boolean;
  owner: Owner;
  ownerId: string;
  onClose: () => void;
  onSaved: () => void;
}

/** Add an account, a link or a WhatsApp group to a competitor, or to our own side of a business. */
export default function SourceDialog({ open, owner, ownerId, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const { busy, run } = useAction();
  const [add] = useMutation(ADD_COMPETITOR_SOURCE);

  const save = async (values: SourceFormValues) => {
    const done = await run('addSource', () => add({ variables: { input: toSourceInput(values, owner, ownerId) } }), t('marketing.competitors.form.sourceAdded'));
    if (done) {
      onSaved();
      onClose();
    }
    return done;
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="source-dialog">
      <DialogTitle id={titleId}>{t('marketing.competitors.addSource')}</DialogTitle>
      <DialogContent>{open && <SourceForm owner={owner} busy={busy} onSubmit={save} onCancel={onClose} />}</DialogContent>
    </Dialog>
  );
}
