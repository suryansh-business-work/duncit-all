import { useState } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, YStack } from 'tamagui';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { RetryNote } from '@/components/RetryNote';
import { saveLeadNote } from '@/features/leads/saveLeadNote';
import type { LeadKind } from '@/features/leads/leadKinds';
import { PostCallForm, type PostCallValues } from '@/forms/post-call';
import { CrmAppLeadStatusDocument, CrmAppSetLeadStatusDocument } from '@/graphql/leadStages';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { errorMessage } from '@/utils/errors';

interface Props {
  lead: { kind: LeadKind; id: string; name: string };
  /** Called once the stage and the note are saved: the screen closes. */
  onSaved: () => void;
}

/**
 * The call's lead: move it to its next stage and note what was said, then a
 * follow-up reminder or the lead itself.
 */
export function PostCallLead({ lead, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const [error, setError] = useState<string | null>(null);
  const status = useGqlQuery(
    CrmAppLeadStatusDocument,
    { entity_type: lead.kind, id: lead.id },
    { fallbackError: t('crmApp.postCall.statusFailed') },
  );
  const state = status.data?.crmLeadStatus ?? null;

  const submit = async ({ lead_status, note }: PostCallValues) => {
    setError(null);
    try {
      if (state && lead_status && lead_status !== state.lead_status) {
        await gqlRequest(CrmAppSetLeadStatusDocument, {
          entity_type: lead.kind,
          id: lead.id,
          lead_status,
        });
      }
      if (note) await saveLeadNote(lead.kind, lead.id, note);
      haptics.success();
      onSaved();
    } catch (err) {
      haptics.error();
      setError(errorMessage(err, t('crmApp.common.saveFailed')));
    }
  };

  return (
    <YStack gap="$4">
      <Card title={t('crmApp.postCall.outcome')} testID="post-call-outcome">
        {status.loading ? (
          <Text color="$muted" aria-live="polite" testID="post-call-status-loading">
            {t('crmApp.postCall.statusLoading')}
          </Text>
        ) : (
          <YStack gap="$4">
            <RetryNote
              error={status.error}
              onRetry={status.refetch}
              testID="post-call-status-failed"
            />
            {/* Stages read after a retry start the form again, with the suggested stage picked. */}
            <PostCallForm
              key={state ? 'stages' : 'none'}
              status={state}
              onSubmit={submit}
              error={error}
            />
          </YStack>
        )}
      </Card>
      <YStack gap="$2">
        <DuncitButton
          label={t('crmApp.lead.addReminder')}
          onPress={() =>
            navigation.navigate('AddReminder', {
              ...lead,
              title: t('crmApp.postCall.with', { vars: { name: lead.name } }),
            })
          }
          variant="outline"
          testID="post-call-reminder"
          fullWidth
        />
        <DuncitButton
          label={t('crmApp.dialer.openLead', { vars: { name: lead.name } })}
          onPress={() => navigation.navigate('LeadDetail', { kind: lead.kind, id: lead.id })}
          variant="ghost"
          testID="post-call-open"
          fullWidth
        />
      </YStack>
    </YStack>
  );
}
