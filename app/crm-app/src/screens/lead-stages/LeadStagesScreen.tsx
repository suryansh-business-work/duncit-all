import { useCallback, useState } from 'react';
import { ScrollView } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { XStack, YStack } from 'tamagui';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SelectChip } from '@/components/mobile/SelectChip';
import { MOBILE } from '@/constants/design';
import { LEAD_KINDS, type LeadKind } from '@/features/leads/leadKinds';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { StagesEditor } from './StagesEditor';

/**
 * CRM › Leads › Settings › Lead Stages: the stages each lead type moves
 * through — the lists lead forms, lead lists, campaign audiences and the funnel
 * use. One type at a time; leaving a type with unsaved changes asks first.
 */
export function LeadStagesScreen() {
  const { t } = useTranslation();
  const route = useRoute<RouteProp<AppStackParamList, 'LeadStages'>>();
  const [kind, setKind] = useState<LeadKind>(route.params?.leadType ?? 'VENUE_LEAD');
  const [dirty, setDirty] = useState(false);
  // The type asked for while there were unsaved changes, and whether the leave dialog is open.
  const [pending, setPending] = useState<LeadKind>(kind);
  const [asking, setAsking] = useState(false);
  const onDirty = useCallback((value: boolean) => setDirty(value), []);

  const choose = (next: LeadKind) => {
    if (next === kind) return;
    if (dirty) {
      setPending(next);
      setAsking(true);
    } else setKind(next);
  };
  const leave = () => {
    setKind(pending);
    setDirty(false);
    setAsking(false);
  };

  return (
    <YStack flex={1} backgroundColor="$background">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ paddingHorizontal: MOBILE.gutter, paddingVertical: 8 }}
      >
        <XStack gap="$2" role="radiogroup" aria-label={t('crmFunnel.common.typesAria')}>
          {LEAD_KINDS.map((k) => (
            <SelectChip
              key={k}
              label={t(`crmApp.kind.${k}`)}
              onPress={() => choose(k)}
              selected={kind === k}
              testID={`stages-type-${k}`}
            />
          ))}
        </XStack>
      </ScrollView>
      {/* Mounted fresh per type, so one type's draft never leaks into another's. */}
      <StagesEditor key={kind} kind={kind} onDirty={onDirty} />
      <ConfirmDialog
        open={asking}
        title={t('crmFunnel.stages.discard')}
        message={t('crmFunnel.stages.unsaved')}
        confirmLabel={t('crmFunnel.stages.discard')}
        cancelLabel={t('crmFunnel.common.cancel')}
        danger
        onConfirm={leave}
        onCancel={() => setAsking(false)}
        testID="stages-leave"
      />
    </YStack>
  );
}
