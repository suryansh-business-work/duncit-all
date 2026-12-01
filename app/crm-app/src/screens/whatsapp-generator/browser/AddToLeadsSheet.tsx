import { useState } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { useWaAction } from '@/features/wa/useWaAction';
import { useWaLists } from '@/features/wa/useWaLists';
import type { AddLeadsResult } from '@/features/whatsapp-generator/types';
import { WaAddLeadsForm, type WaAddLeadsValues } from '@/forms/wa-add-leads';
import type { WaSelectionInput } from '@/generated/graphql/graphql';
import { CrmAppWhatsappAddToLeadsDocument } from '@/graphql/whatsappGenerator';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import type { AppStackParamList } from '@/navigation/types';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';
import { LeadListSheet } from '@/screens/leads/LeadListSheet';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';

interface Props {
  /** Who to add. */
  selection: WaSelectionInput;
  /** How many people that is. */
  count: number;
  onClose: () => void;
  onAdded: () => void;
}

/** What happened, one line per count that is not zero. */
function resultLines(t: Translate, result: AddLeadsResult): string[] {
  const lines: [number, string][] = [
    [result.added, t('crmWaGen.add.added', { count: result.added })],
    [result.already_leads, t('crmWaGen.add.already', { count: result.already_leads })],
    [result.skipped_hidden, t('crmWaGen.add.hidden', { count: result.skipped_hidden })],
    [result.skipped_invalid, t('crmWaGen.add.invalid', { count: result.skipped_invalid })],
  ];
  return lines.filter(([count]) => count > 0).map(([, line]) => line);
}

/** Turn the selected people into leads, with tags and a manual list; then say what happened. */
export function AddToLeadsSheet({ selection, count, onClose, onAdded }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { run, busy, error } = useWaAction('AddToLeads');
  // Fixed while the sheet is open: who was counted is who is added.
  const [chosen] = useState({ selection, count });
  const [result, setResult] = useState<AddLeadsResult | null>(null);
  const lists = useWaLists();

  const submit = (values: WaAddLeadsValues) =>
    run('add', async () => {
      const { waAddContactsToLeads } = await gqlRequest(CrmAppWhatsappAddToLeadsDocument, {
        input: {
          selection: chosen.selection,
          tags: values.tags,
          list_id: values.list_id || null,
        },
      });
      setResult(waAddContactsToLeads);
      haptics.success();
      onAdded();
    });

  return (
    <LeadListSheet
      open
      title={
        result ? t('crmWaGen.add.resultTitle') : t('crmWaGen.add.title', { count: chosen.count })
      }
      onClose={onClose}
      busy={busy !== null}
      testID="wa-add-sheet"
    >
      {result ? (
        <>
          <TabAlert tone={result.added > 0 ? 'success' : 'info'} testID="wa-add-result">
            <Text fontWeight="700">
              {result.added > 0 ? t('crmWaGen.add.resultTitle') : t('crmWaGen.add.noneAdded')}
            </Text>
            {resultLines(t, result).map((line) => (
              <Text key={line}>{line}</Text>
            ))}
          </TabAlert>
          <DuncitButton
            label={t('crmWaGen.add.openLeads')}
            onPress={() => {
              onClose();
              navigation.navigate('UserLeads');
            }}
            fullWidth
            testID="wa-add-open-leads"
          />
        </>
      ) : (
        <>
          <Text color="$muted">{t('crmWaGen.add.intro')}</Text>
          <WaAddLeadsForm
            lists={lists.manual}
            listsFailed={Boolean(lists.error)}
            busy={busy !== null}
            error={error}
            onSubmit={(values) =>
              fireAndForget(submit(values), logs.crmApp, 'crm-app/AddToLeads', 'submit')
            }
          />
        </>
      )}
    </LeadListSheet>
  );
}
