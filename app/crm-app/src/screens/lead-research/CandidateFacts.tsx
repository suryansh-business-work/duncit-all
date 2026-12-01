import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, XStack, YStack } from 'tamagui';
import { CRM_SOURCE_KIND_KEY, crmCandidateInstagram, crmLabelOf } from '@duncit/utils';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { ToneChip } from '@/components/ToneChip';
import { isLeadKind } from '@/features/leads/leadKinds';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { DetailRow } from '@/screens/lead/tabs/parts/DetailRow';
import { LinkText } from '@/screens/lead/tabs/parts/LinkText';
import type { Candidate } from './research.types';

interface Props {
  candidate: Candidate;
}

/** The CRM leads this candidate matches: it can never be added while it does. */
export function CandidateDuplicates({ candidate }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { duplicates } = candidate;
  if (duplicates.length === 0) return null;
  return (
    <Card
      title={t('crm.leadResearch.duplicatesTitle', { count: duplicates.length })}
      testID="candidate-duplicates"
    >
      {duplicates.map((duplicate) => {
        const kind = duplicate.entity_type;
        const opens = isLeadKind(kind);
        return (
          <YStack key={`${kind}:${duplicate.lead_id}`} gap="$0.5">
            <Text
              role={opens ? 'link' : undefined}
              color={opens ? '$accentText' : '$color'}
              fontWeight="600"
              paddingVertical="$1"
              onPress={
                opens
                  ? () => navigation.navigate('LeadDetail', { kind, id: duplicate.lead_id })
                  : undefined
              }
              testID={`duplicate-${duplicate.lead_id}`}
            >
              {duplicate.lead_name}
            </Text>
            <Text color="$muted" fontSize="$2">
              {t('crm.leadResearch.duplicateMatch', {
                vars: { kind: t(`crmApp.kind.${kind}`), match: duplicate.match },
              })}
            </Text>
          </YStack>
        );
      })}
    </Card>
  );
}

/** Where the candidate is, how to reach them and what they do, as found on their public pages. */
export function CandidateFacts({ candidate }: Readonly<Props>) {
  const { t } = useTranslation();
  const place = [candidate.address, candidate.area, candidate.city].filter(Boolean).join(', ');
  const instagram = crmCandidateInstagram(candidate);
  const facts = [
    { key: 'place', label: t('crm.common.location'), value: place },
    { key: 'category', label: t('crm.common.category'), value: candidate.category },
    { key: 'phones', label: t('shell.common.phone'), value: candidate.phones.join(', ') },
    { key: 'emails', label: t('shell.common.email'), value: candidate.emails.join(', ') },
    {
      key: 'website',
      label: t('crm.common.website'),
      value: candidate.website ? { href: candidate.website } : '',
    },
    {
      key: 'instagram',
      label: t('crm.common.instagram'),
      value: instagram ? (
        <LinkText href={instagram.href} label={instagram.label} testID="candidate-instagram" />
      ) : (
        ''
      ),
    },
  ];
  return (
    <Card title={t('crm.leadResearch.details')} testID="candidate-details">
      {facts.map(({ key, label, value }) =>
        value ? (
          <DetailRow key={key} label={label} value={value} testID={`candidate-fact-${key}`} />
        ) : null,
      )}
      {candidate.description ? <Text color="$muted">{candidate.description}</Text> : null}
    </Card>
  );
}

/** The public pages the candidate was found on, with what was read there. */
export function CandidateSources({ candidate }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Card title={t('crm.leadResearch.sourcesFound')} testID="candidate-sources">
      {candidate.sources.length === 0 ? (
        <Text color="$muted">{t('crm.leadResearch.noSources')}</Text>
      ) : null}
      {candidate.sources.map((source) => (
        <YStack key={source.url} gap="$1">
          <XStack alignItems="center" gap="$2">
            <ToneChip label={crmLabelOf(t, CRM_SOURCE_KIND_KEY, source.kind)} tone="default" />
            <YStack flex={1}>
              <LinkText href={source.url} label={source.title || source.url} />
            </YStack>
          </XStack>
          {source.text ? (
            <Text color="$muted" fontSize="$2" numberOfLines={3}>
              {source.text}
            </Text>
          ) : null}
        </YStack>
      ))}
    </Card>
  );
}

/** Who added or rejected the candidate, when, why, and the CRM lead it became. */
export function CandidateDecisionRecord({ candidate }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { decided_at: decidedAt, crm_lead_id: leadId, lead_type: kind } = candidate;
  if (!decidedAt && !leadId) return null;
  return (
    <Card title={t('crm.leadResearch.decision')} testID="candidate-decision">
      {decidedAt ? (
        <Text>
          {t('crm.leadResearch.decidedBy', {
            vars: { name: candidate.decided_by?.name ?? '', date: displayDateTime(decidedAt) },
          })}
        </Text>
      ) : null}
      {candidate.decision_note ? <Text color="$muted">{candidate.decision_note}</Text> : null}
      {leadId && isLeadKind(kind) ? (
        <DuncitButton
          label={t('crm.leadResearch.openLead')}
          onPress={() => navigation.navigate('LeadDetail', { kind, id: leadId })}
          variant="outline"
          testID="candidate-open-lead"
        />
      ) : null}
    </Card>
  );
}
