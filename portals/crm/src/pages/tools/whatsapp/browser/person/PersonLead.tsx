import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert } from '@mui/material';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { waSelection } from '@duncit/utils';
import AddToLeadsDialog from '../AddToLeadsDialog';
import type { ContactDetail } from '../browser.gql';
import type { useLeadOfPhone } from './useLeadOfPhone';

interface Props {
  contact: ContactDetail;
  lead: ReturnType<typeof useLeadOfPhone>;
  onAdded: () => void;
}

/** Whether the person is a lead, with the link to it; otherwise the button that makes them one. */
export default function PersonLead({ contact, lead, onAdded }: Readonly<Props>) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  if (!contact.phone) return <Alert severity="warning">{t('crmWaGen.person.noNumber')}</Alert>;
  if (contact.is_lead) {
    const link = lead.lead ? (
      <DuncitButton size="small" color="inherit" component={RouterLink} to={`/user-leads/${lead.lead.id}`}>
        {t('crmWaGen.person.openLead')}
      </DuncitButton>
    ) : undefined;
    return (
      <Alert severity="success" action={link}>
        {lead.missing ? t('crmWaGen.person.leadGone') : t('crmWaGen.person.alreadyLead')}
      </Alert>
    );
  }
  return (
    <>
      <DuncitButton variant="contained" startIcon={<PersonAddIcon />} onClick={() => setAdding(true)} sx={{ alignSelf: 'flex-start' }}>
        {t('crmWaGen.person.addLead')}
      </DuncitButton>
      {adding ? <AddToLeadsDialog selection={() => waSelection([contact.id], false, {})} count={1} onClose={() => setAdding(false)} onAdded={onAdded} /> : null}
    </>
  );
}
