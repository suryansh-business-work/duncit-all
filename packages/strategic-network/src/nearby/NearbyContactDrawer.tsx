import type { ReactNode } from 'react';
import { Link, Stack, Typography } from '@mui/material';
import { useQuery } from '@apollo/client/react';
import { DetailsDrawer, QueryGuard } from '@duncit/ui';
import { NEARBY_TYPE_KEY, nearbyAddressText, strategicWebUrl } from '@duncit/utils';
import ContactRow from '../drawers/ContactRow';
import FactList, { type Fact } from '../FactList';
import { useTranslation } from '../i18n';
import LinkButton from '../LinkButton';
import type { NearbyContact } from '../types';
import { CrmCell } from './nearbyColumns';
import { NEARBY_CONTACT } from './nearbyQueries';

/** A portal's own call, WhatsApp and email buttons for a match. */
export type NearbyContactActions = (details: NearbyContact) => ReactNode;

const web = (url: string) => (
  <Link href={url} target="_blank" rel="noopener noreferrer">
    {url}
  </Link>
);

function Details({ details, actions }: Readonly<{ details: NearbyContact; actions?: NearbyContactActions }>) {
  const { t } = useTranslation();
  const { match, contacts } = details;
  const links = [
    { label: t('strategic.contact.website'), url: strategicWebUrl(details.website) },
    { label: t('strategic.contact.instagram'), url: strategicWebUrl(details.instagram_url) },
  ].flatMap(({ label, url }): Fact[] => (url ? [{ label, value: web(url) }] : []));
  const own = actions?.(details);
  return (
    <Stack spacing={2}>
      {own}
      {contacts.length > 0 ? (
        <Stack component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {contacts.map((contact) => (
            <ContactRow key={[contact.source, contact.name, contact.phone, contact.email, contact.whatsapp].join('|')} contact={contact} />
          ))}
        </Stack>
      ) : (
        <Typography variant="body2">{t('strategic.contact.empty')}</Typography>
      )}
      <FactList facts={[{ label: t('strategic.contact.address'), value: nearbyAddressText(t, match) }, ...links, { label: t('strategic.nearby.columns.crmStatus'), value: <CrmCell row={match} /> }]} />
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        <LinkButton href={match.crm_url}>{t('strategic.anchor.openCrm')}</LinkButton>
        <LinkButton href={match.directions_url}>{t('strategic.contact.openMaps')}</LinkButton>
      </Stack>
      {own ? null : (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('strategic.contact.actionsHint')}
        </Typography>
      )}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('strategic.contact.audited')}
      </Typography>
    </Stack>
  );
}

interface Props {
  anchorId: string;
  recordId: string;
  onClose: () => void;
  actions?: NearbyContactActions;
}

/** Mounted only while open: every read is written to the audit log, and nothing of it stays in the browser's cache. */
export default function NearbyContactDrawer({ anchorId, recordId, onClose, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ strategicNearbyContact: NearbyContact }>(NEARBY_CONTACT, { variables: { anchor_id: anchorId, record_id: recordId }, fetchPolicy: 'no-cache' });
  const details = data?.strategicNearbyContact;
  return (
    <DetailsDrawer
      open
      title={details?.match.name ?? t('strategic.contact.title')}
      subtitle={details ? t(NEARBY_TYPE_KEY[details.match.entity_type]) : undefined}
      closeLabel={t('strategic.close')}
      onClose={onClose}
    >
      <QueryGuard loading={loading} loadingLabel={t('strategic.contact.loading')} error={error}>
        {details ? <Details details={details} actions={actions} /> : null}
      </QueryGuard>
    </DetailsDrawer>
  );
}
