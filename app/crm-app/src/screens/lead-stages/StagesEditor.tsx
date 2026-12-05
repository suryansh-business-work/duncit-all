import { useEffect } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { usePullRefresh } from '@/components/list-controls';
import { ActionBar } from '@/components/mobile/ActionBar';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import { useStagesEditor } from '@/features/lead-stages/useStagesEditor';
import type { LeadKind } from '@/features/leads/leadKinds';
import { useTranslation } from '@/hooks/useTranslation';
import { ReassignSheet } from './ReassignSheet';
import { StageEditSheet } from './StageEditSheet';
import { StageRow } from './StageRow';
import { StagesNotices } from './StagesNotices';
import { SuggestStagesSheet } from './SuggestStagesSheet';

interface Props {
  kind: LeadKind;
  /** Told whenever the draft gains or loses unsaved changes. */
  onDirty: (dirty: boolean) => void;
}

/**
 * One lead type's stage list being edited: the stages in funnel order, add /
 * add lost / suggest with AI, and — while there are unsaved changes — the bar
 * with Save and Discard at the bottom.
 */
export function StagesEditor({ kind, onDirty }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const editor = useStagesEditor(kind);
  const { dirty, stages, saved, actions, ai } = editor;
  useEffect(() => onDirty(dirty), [dirty, onDirty]);
  const pull = usePullRefresh(editor.refetch, 'crm-app/LeadStages');
  const icon = (name: keyof typeof MaterialIcons.glyphMap) => (
    <MaterialIcons name={name} size={MOBILE.iconSm} color={theme.accentText?.val} />
  );
  const leadsIn = (id: string | null) => saved.find((s) => s.id === id)?.lead_count ?? null;

  return (
    <YStack flex={1}>
      <ScrollView
        contentContainerStyle={{ padding: MOBILE.gutter, paddingTop: 0, gap: 12 }}
        refreshControl={<RefreshControl {...pull} tintColor={theme.accentText?.val} />}
        testID="stages-scroll"
      >
        {editor.loaded ? null : (
          <StateView
            loading={editor.loading && !editor.error}
            error={editor.error}
            onRetry={editor.refetch}
          />
        )}
        {editor.loaded ? (
          <>
            <Text color="$muted">{t('crmFunnel.stages.subtitle')}</Text>
            <Text color="$muted">{t('crmFunnel.stages.intro')}</Text>
            <Text color="$muted" fontSize="$2">
              {t('crmApp.leadStages.tapToEdit')}
            </Text>
            <StagesNotices
              loadError={editor.error}
              listError={editor.listError}
              problems={actions.problems}
              notice={actions.notice}
            />
            <YStack gap="$2" role="list" testID="stages-list">
              {stages.map((stage, index) => (
                <StageRow
                  key={`${stage.id ?? 'new'}-${index}`}
                  stage={stage}
                  index={index}
                  total={stages.length}
                  leads={leadsIn(stage.id)}
                  error={editor.rowError(index)}
                  onEdit={() => editor.edit(index, stage)}
                  onMove={(direction) => editor.move(index, direction)}
                  onRemove={() => editor.remove(index)}
                />
              ))}
            </YStack>
            <XStack gap="$2" flexWrap="wrap">
              <DuncitButton
                label={t('crmFunnel.stages.add')}
                variant="outline"
                size="sm"
                icon={icon('add')}
                onPress={() => editor.add('OPEN')}
                testID="stages-add"
              />
              <DuncitButton
                label={t('crmFunnel.stages.addLost')}
                variant="outline"
                size="sm"
                icon={icon('remove-circle-outline')}
                onPress={() => editor.add('LOST')}
                testID="stages-add-lost"
              />
              <DuncitButton
                label={t('crmFunnel.stages.ai.button')}
                variant="soft"
                size="sm"
                icon={icon('auto-awesome')}
                onPress={editor.aiSheet.show}
                testID="stages-ai"
              />
            </XStack>
          </>
        ) : null}
      </ScrollView>
      {dirty ? (
        <ActionBar layout="buttons" testID="stages-unsaved">
          <Text flex={1} color="$muted" fontSize="$2" role="alert">
            {t('crmFunnel.stages.unsaved')}
          </Text>
          <DuncitButton
            label={t('crmFunnel.stages.discard')}
            variant="ghost"
            onPress={editor.discard}
            disabled={actions.busy}
            testID="stages-discard"
          />
          <DuncitButton
            label={actions.busy ? t('crmFunnel.stages.saving') : t('crmFunnel.stages.save')}
            onPress={editor.save}
            loading={actions.busy}
            testID="stages-save"
          />
        </ActionBar>
      ) : null}
      <StageEditSheet
        stage={editor.editing.stage}
        onDone={editor.finishEdit}
        onClose={editor.closeEditor}
      />
      <ReassignSheet
        open={editor.reassign.open}
        control={editor.form.control}
        removed={editor.reassign.removed}
        targets={stages.map((s) => s.name.trim()).filter(Boolean)}
        busy={actions.busy}
        problems={actions.problems}
        onConfirm={editor.save}
        onClose={editor.reassign.close}
      />
      <SuggestStagesSheet
        open={editor.aiSheet.open}
        suggestion={ai.suggestion}
        loading={ai.loading}
        error={ai.error}
        onSuggest={ai.suggest}
        onApply={editor.applySuggestion}
        onClose={editor.aiSheet.close}
      />
    </YStack>
  );
}
