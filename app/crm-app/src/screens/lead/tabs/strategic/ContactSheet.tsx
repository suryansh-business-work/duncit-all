import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { formatDateTime } from '@duncit/datetime';
import { STRATEGIC_TYPE_KEY, strategicPlaceText, strategicWebUrl } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { StateView } from '@/components/StateView';
import type {
  StrategicContactDetails,
  StrategicContactRow,
  StrategicEntity,
  StrategicType,
} from '@/features/strategic/strategicTypes';
import { CrmAppStrategicContactDocument } from '@/graphql/strategic';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { copyText } from '@/services/clipboard';
import { DetailRow, type RowValue } from '../parts/DetailRow';
import { LinkText } from '../parts/LinkText';
import { TabAlert } from '../TabAlert';
import { TabSheet } from '../TabSheet';
import { ContactRow } from './ContactRow';
import { CrmStatusChip } from './StrategicChips';
import { WebButton } from './StrategicLinks';

/** What was asked for a contact, and the partner's lead it is logged on. */
export type ContactRequest = (
  leadId: string,
  entity: StrategicEntity,
  contact: StrategicContactRow,
) => void;

interface Props {
  entityId: string;
  onClose: () => void;
  onOpenLead: (leadId: string, type: StrategicType) => void;
  onCall: ContactRequest;
  onAiCall: ContactRequest;
  onEmail: ContactRequest;
}

function PlaceFacts({ details }: Readonly<{ details: StrategicContactDetails }>) {
  const { t } = useTranslation();
  const { entity, website, instagram_url, last_verified_at } = details;
  const booking = details.booking_links.map(strategicWebUrl).filter(Boolean);
  const facts: { label: string; value: RowValue }[] = [
    {
      label: t('strategic.contact.address'),
      value: entity.address || strategicPlaceText(entity) || t('strategic.notKnown'),
    },
    { label: t('strategic.contact.website'), value: strategicWebUrl(website) },
    { label: t('strategic.contact.instagram'), value: strategicWebUrl(instagram_url) },
    {
      label: t('strategic.contact.lastVerified'),
      value: last_verified_at ? formatDateTime(last_verified_at) : '',
    },
  ].filter((fact) => fact.value !== '');
  return (
    <YStack>
      {facts.map((fact) => (
        <DetailRow key={fact.label} label={fact.label} value={fact.value} />
      ))}
      {booking.length > 0 ? (
        <DetailRow
          label={t('strategic.contact.booking')}
          value={
            <YStack>
              {booking.map((url) => (
                <LinkText key={url} href={url} />
              ))}
            </YStack>
          }
        />
      ) : null}
      <DetailRow
        label={t('strategic.contact.verification')}
        value={<CrmStatusChip status={entity.crm_status} />}
      />
    </YStack>
  );
}

/**
 * The portal's contact drawer. It reads the contacts only when opened, because
 * every read is written to the audit log, and nothing is kept once it closes.
 */
export function ContactSheet({
  entityId,
  onClose,
  onOpenLead,
  onCall,
  onAiCall,
  onEmail,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const query = useGqlQuery(CrmAppStrategicContactDocument, { id: entityId });
  const [copied, setCopied] = useState<boolean | null>(null);
  const details = query.data?.strategicContact;
  const entity = details?.entity;
  const leadId = entity?.crm_lead_id;

  return (
    <TabSheet
      open
      title={entity?.name ?? t('strategic.contact.title')}
      subtitle={entity ? t(STRATEGIC_TYPE_KEY[entity.entity_type]) : undefined}
      onClose={onClose}
      testID="strategic-contact-sheet"
    >
      {details && entity ? (
        <>
          {copied === null ? null : (
            <TabAlert tone={copied ? 'success' : 'danger'} testID="strategic-copied">
              {copied ? t('strategic.contact.copied') : t('strategic.contact.copyFailed')}
            </TabAlert>
          )}
          {details.contacts.length === 0 ? <Text>{t('strategic.contact.empty')}</Text> : null}
          {details.contacts.map((contact) => (
            <ContactRow
              key={[contact.source, contact.name, contact.phone, contact.email].join('|')}
              contact={contact}
              actions={
                leadId
                  ? {
                      onCall: (row) => onCall(leadId, entity, row),
                      onAiCall: (row) => onAiCall(leadId, entity, row),
                      onEmail: (row) => onEmail(leadId, entity, row),
                    }
                  : null
              }
              onCopy={async (value) => setCopied(await copyText(value))}
            />
          ))}
          <PlaceFacts details={details} />
          <XStack gap="$2" flexWrap="wrap">
            {leadId ? (
              <DuncitButton
                label={t('strategic.anchor.openCrm')}
                size="sm"
                variant="outline"
                onPress={() => onOpenLead(leadId, entity.entity_type)}
                testID="strategic-contact-crm"
              />
            ) : null}
            <WebButton
              href={details.instagram_url}
              label={t('strategic.contact.openInstagram')}
              testID="strategic-contact-instagram"
            />
            <WebButton
              href={details.website}
              label={t('strategic.contact.openWebsite')}
              testID="strategic-contact-website"
            />
            <WebButton
              href={entity.directions_url}
              label={t('strategic.contact.openMaps')}
              testID="strategic-contact-directions"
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
      ) : (
        <StateView inline loading={query.loading} error={query.error} onRetry={query.refetch} />
      )}
    </TabSheet>
  );
}
