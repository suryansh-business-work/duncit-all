import { Alert, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { statusKey, type AisensyTemplate } from '../communications';

interface Props {
  /** The templates submitted from here, by name. */
  names: readonly string[];
  templates: readonly AisensyTemplate[];
  onCreateCampaign: () => void;
}

interface OneProps {
  name: string;
  /** What Meta says of it. */
  status: string;
  onCreateCampaign: () => void;
}

/** Where one of them is with Meta. */
function SubmittedTemplate({ name, status, onCreateCampaign }: Readonly<OneProps>) {
  const { t } = useTranslation();
  const vars = { name };
  if (status === 'REJECTED') return <Alert severity="error">{t('marketing.campaigns.whatsapp.templateRejected', { vars })}</Alert>;
  if (status !== 'APPROVED') return <Alert severity="info">{t('marketing.campaigns.whatsapp.templateInReview', { vars })}</Alert>;
  return (
    <Alert
      severity="success"
      action={
        <DuncitButton size="small" color="inherit" onClick={onCreateCampaign}>
          {t('marketing.campaigns.whatsapp.createCampaign')}
        </DuncitButton>
      }
    >
      {t('marketing.campaigns.whatsapp.templateApproved', { vars })}
    </Alert>
  );
}

/** The templates submitted from here: nothing can be sent on one until Meta approves it, and after that it needs a campaign. */
export default function SubmittedTemplates({ names, templates, onCreateCampaign }: Readonly<Props>) {
  if (names.length === 0) return null;
  // AiSensy may not list a template yet that it has only just taken.
  const statusOf = (name: string): string => statusKey(templates.find((template) => template.name === name)?.status ?? '');
  return (
    <Stack spacing={1}>
      {names.map((name) => (
        <SubmittedTemplate key={name} name={name} status={statusOf(name)} onCreateCampaign={onCreateCampaign} />
      ))}
    </Stack>
  );
}
