import { Link, Stack, Typography } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import type { StrategicContactRow } from '@duncit/gql-types';
import { strategicContactSourceLabel, strategicWebUrl, strategicWhatsappUrl } from '@duncit/utils';
import FactList, { type Fact } from '../FactList';
import { useTranslation } from '../i18n';
import LinkButton from '../LinkButton';

/** One person or number, where it came from and what can be done with it. Nothing is sent or dialled from here by itself. */
export default function ContactRow({ contact }: Readonly<{ contact: StrategicContactRow }>) {
  const { t } = useTranslation();
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      notifySuccess(t('strategic.contact.copied'));
    } catch {
      notifyError(t('strategic.contact.copyFailed'));
    }
  };
  const verified = contact.whatsapp_verified ? t('strategic.contact.whatsappVerified') : t('strategic.contact.whatsappUnverified');
  const source = strategicWebUrl(contact.source_url);
  const facts: Fact[] = [
    { label: t('strategic.contact.person'), value: [contact.name, contact.role].filter(Boolean).join(', ') },
    { label: t('strategic.contact.phone'), value: contact.phone },
    { label: t('strategic.contact.whatsapp'), value: contact.whatsapp && `${contact.whatsapp} (${verified})` },
    { label: t('strategic.contact.email'), value: contact.email },
  ].filter((fact) => fact.value !== '');

  return (
    <Stack component="li" spacing={1} sx={{ py: 1.5, borderBottom: 1, borderColor: 'divider' }} data-testid="strategic-contact-row">
      <FactList facts={facts} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('strategic.contact.source', { vars: { source: strategicContactSourceLabel(t, contact.source) } })}
        {source ? (
          <>
            {' '}
            <Link href={source} target="_blank" rel="noopener noreferrer">
              {t('strategic.contact.openSource')}
            </Link>
          </>
        ) : null}
      </Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        {contact.phone ? (
          <DuncitButton size="small" startIcon={<ContentCopyIcon />} onClick={() => copy(contact.phone)}>
            {t('strategic.contact.copyPhone')}
          </DuncitButton>
        ) : null}
        {contact.email ? (
          <DuncitButton size="small" startIcon={<ContentCopyIcon />} onClick={() => copy(contact.email)}>
            {t('strategic.contact.copyEmail')}
          </DuncitButton>
        ) : null}
        <LinkButton href={strategicWhatsappUrl(contact.whatsapp)}>{t('strategic.contact.openWhatsapp')}</LinkButton>
      </Stack>
    </Stack>
  );
}
