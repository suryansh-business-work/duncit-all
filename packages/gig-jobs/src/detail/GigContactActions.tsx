import { IconButton, Stack } from '@mui/material';
import CallOutlinedIcon from '@mui/icons-material/CallOutlined';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { gigContactLinks, type GigContact } from '@duncit/utils';

const PILL = { borderRadius: 999, minHeight: 44, flex: 1, bgcolor: 'action.hover', color: 'text.primary' } as const;

/** One-tap call, WhatsApp and mail for a shared contact; a detail it lacks draws no button. */
export default function GigContactActions({ contact }: Readonly<{ contact: GigContact }>) {
  const { t } = useTranslation();
  const links = gigContactLinks(contact);

  return (
    <Stack direction="row" spacing={1}>
      {links.call && (
        <DuncitButton startIcon={<CallOutlinedIcon />} href={links.call} sx={PILL}>
          {t('gigJobs.contact.call')}
        </DuncitButton>
      )}
      {links.whatsapp && (
        <DuncitButton startIcon={<WhatsAppIcon />} href={links.whatsapp} target="_blank" rel="noopener noreferrer" sx={PILL}>
          {t('gigJobs.contact.whatsapp')}
        </DuncitButton>
      )}
      {links.email && (
        <IconButton
          href={links.email}
          aria-label={t('gigJobs.contact.email')}
          sx={{ width: 44, height: 44, bgcolor: 'action.hover' }}
        >
          <EmailOutlinedIcon />
        </IconButton>
      )}
    </Stack>
  );
}
