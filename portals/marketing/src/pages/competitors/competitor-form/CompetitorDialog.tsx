import { useId } from 'react';
import { useMutation } from '@apollo/client/react';
import { Dialog, DialogContent, DialogTitle } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { CREATE_COMPETITOR, UPDATE_COMPETITOR } from '../queries';
import { useAction } from '../useAction';
import type { Business, Competitor } from '../types';
import CompetitorForm, { toCompetitorInput } from './competitor.form';
import type { CompetitorFormValues } from './competitor.types';

interface Props {
  open: boolean;
  /** Null to add one. */
  competitor: Competitor | null;
  businesses: readonly Business[];
  businessId: string;
  onClose: () => void;
  onSaved: () => void;
}

/** Add a competitor, or change one. A new one is read as soon as it is saved. */
export default function CompetitorDialog({ open, competitor, businesses, businessId, onClose, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const { busy, run } = useAction();
  const [create] = useMutation(CREATE_COMPETITOR);
  const [update] = useMutation(UPDATE_COMPETITOR);

  const save = async (values: CompetitorFormValues) => {
    const input = toCompetitorInput(values, competitor === null);
    const work = () => (competitor ? update({ variables: { id: competitor.id, input } }) : create({ variables: { input } }));
    const done = await run('save', work, t(competitor ? 'marketing.competitors.saved' : 'marketing.competitors.form.created'));
    if (done) {
      onSaved();
      onClose();
    }
    return done;
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="competitor-dialog">
      <DialogTitle id={titleId}>{competitor ? t('marketing.competitors.form.editTitle', { vars: { name: competitor.name } }) : t('marketing.competitors.add')}</DialogTitle>
      <DialogContent>
        {open && <CompetitorForm competitor={competitor} businesses={businesses} businessId={businessId} busy={busy} onSubmit={save} onCancel={onClose} />}
      </DialogContent>
    </Dialog>
  );
}
