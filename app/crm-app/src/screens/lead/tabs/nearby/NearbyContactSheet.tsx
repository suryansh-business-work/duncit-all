import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { NEARBY_TYPE_KEY, nearbyAddressText, strategicWebUrl } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { StateView } from '@/components/StateView';
import type { NearbyContact } from '@/features/nearby/nearbyTypes';
import { CrmAppNearbyContactDocument } from '@/graphql/strategicNearby';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { copyText } from '@/services/clipboard';
import { DetailRow } from '../parts/DetailRow';
import { ContactRow, type ContactActions } from '../strategic/ContactRow';
import type { ContactRequests } from '../strategic/PartnerContact';
import { WebButton } from '../strategic/StrategicLinks';
import { TabAlert } from '../TabAlert';
import { TabSheet } from '../TabSheet';
import { CrmStatus } from './CrmStatus';

interface PeopleProps {
  contacts: NearbyContact['contacts'];
  actions: ContactActions | null;
}

/** Everyone there is to reach. Nothing is dialled or sent by opening it. */
function People({ contacts, actions }: Readonly<PeopleProps>) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState<boolean | null>(null);
  if (contacts.length === 0) return <Text>{t('strategic.contact.empty')}</Text>;
  return (
    <>
      {copied === null ? null : (
        <TabAlert tone={copied ? 'success' : 'danger'} testID="nearby-copied">
          {copied ? t('strategic.contact.copied') : t('strategic.contact.copyFailed')}
        </TabAlert>
      )}
      {contacts.map((contact) => (
        <ContactRow
          key={[contact.source, contact.name, contact.phone, contact.email].join('|')}
          contact={contact}
          actions={actions}
          onCopy={async (value) => setCopied(await copyText(value))}
        />
      ))}
    </>
  );
}

interface BodyProps extends ContactRequests {
  details: NearbyContact;
}

function Body({ details, onOpenLead, onCall, onAiCall, onEmail }: Readonly<BodyProps>) {
  const { t } = useTranslation();
  const { match, contacts } = details;
  const leadId = match.crm_lead_id;
  const links = [
    { label: t('strategic.contact.website'), href: strategicWebUrl(details.website) },
    { label: t('strategic.contact.instagram'), href: strategicWebUrl(details.instagram_url) },
  ].filter(({ href }) => href !== '');
  const actions: ContactActions | null = leadId
    ? {
        onCall: (contact) => onCall(leadId, match, contact),
        onAiCall: (contact) => onAiCall(leadId, match, contact),
        onEmail: (contact) => onEmail(leadId, match, contact),
      }
    : null;
  return (
    <>
      <People contacts={contacts} actions={actions} />
      <YStack>
        <DetailRow label={t('strategic.contact.address')} value={nearbyAddressText(t, match)} />
        {links.map(({ label, href }) => (
          <DetailRow key={label} label={label} value={{ href }} />
        ))}
        <DetailRow
          label={t('strategic.nearby.columns.crmStatus')}
          value={<CrmStatus match={match} />}
        />
      </YStack>
      <XStack gap="$2" flexWrap="wrap">
        {leadId ? (
          <DuncitButton
            label={t('strategic.anchor.openCrm')}
            size="sm"
            variant="outline"
            onPress={() => onOpenLead(leadId, match.entity_type)}
            testID="nearby-contact-crm"
          />
        ) : null}
        <WebButton
          href={match.directions_url}
          label={t('strategic.contact.openMaps')}
          testID="nearby-contact-directions"
        />
      </XStack>
      {leadId ? null : (
        <Text color="$muted" fontSize="$2">
          {t('strategic.contact.actionsHint')}
        </Text>
      )}
      <Text color="$muted" fontSize="$2">
        {t('strategic.contact.audited')}
      </Text>
    </>
  );
}

interface Props extends ContactRequests {
  anchorId: string;
  recordId: string;
  onClose: () => void;
}

/** Mounted only while open: every read is written to the audit log, and nothing of it is kept once it closes. */
export function NearbyContactSheet({ anchorId, recordId, onClose, ...requests }: Readonly<Props>) {
  const { t } = useTranslation();
  const query = useGqlQuery(CrmAppNearbyContactDocument, {
    anchor_id: anchorId,
    record_id: recordId,
  });
  const details = query.data?.strategicNearbyContact;
  return (
    <TabSheet
      open
      title={details?.match.name ?? t('strategic.contact.title')}
      subtitle={details ? t(NEARBY_TYPE_KEY[details.match.entity_type]) : undefined}
      onClose={onClose}
      testID="nearby-contact-sheet"
    >
      {details ? (
        <Body details={details} {...requests} />
      ) : (
        <StateView inline loading={query.loading} error={query.error} onRetry={query.refetch} />
      )}
    </TabSheet>
  );
}
