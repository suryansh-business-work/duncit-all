import { MaterialIcons } from '@expo/vector-icons';
import { splitDraftsByExpiry } from '@duncit/utils';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { withAlpha } from '@duncit/buttons-native';

import { GroupLabel } from '@/components/host-manage/GroupLabel';

import { EmptyLine } from '@/components/host-manage/HostRowParts';
import { RowGroup } from '@/components/host-manage/RowGroup';
import { useAppSettings } from '@/hooks/useAppSettings';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { DraftRow, type DraftRowData } from './DraftRow';

interface Props {
  drafts: readonly DraftRowData[];
  isLoading: boolean;
  onContinue: (id: string) => void;
  onDelete: (id: string) => void;
}

/**
 * Host Studio's Draft pods list — the Tamagui twin of mWeb's HostDraftsCard
 * (rule 27). Drafts the retention sweep deletes within the next 24 hours are
 * lifted out into the warning card at the top; the rest follow below.
 */
export function HostDraftsSection({ drafts, isLoading, onContinue, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const { warning } = useThemeColors();
  const { draftRetentionDays } = useAppSettings();
  const { expiring, rest } = splitDraftsByExpiry(drafts);

  return (
    <YStack gap={12}>
      {drafts.length > 0 ? (
        <XStack
          testID="draft-retention-note"
          gap={12}
          padding={16}
          borderRadius={16}
          alignItems="flex-start"
          backgroundColor={withAlpha(warning, 0.12)}
        >
          <MaterialIcons name="info-outline" size={20} color={warning} />
          <Text flex={1} fontSize={13} color="$color">
            {t('mweb.hostManage.draftRetentionNote', { vars: { days: draftRetentionDays } })}
          </Text>
        </XStack>
      ) : null}
      {isLoading ? (
        <Spinner
          role="progressbar"
          aria-label={t('mweb.a11y.loading')}
          testID="host-manage-loading"
          color="$primary"
        />
      ) : null}
      {!isLoading && drafts.length === 0 ? (
        <RowGroup>
          <EmptyLine testID="host-manage-empty" text={t('mweb.hostManage.noDraftsYet')} />
        </RowGroup>
      ) : null}
      {expiring.length > 0 ? (
        <>
          <GroupLabel text={`${t('mweb.hostManage.draftsExpiringSoon')} (${expiring.length})`} />
          <RowGroup testID="drafts-expiring-panel" rise>
            {expiring.map((draft) => (
              <DraftRow
                key={draft.id}
                draft={draft}
                expiring
                onContinue={onContinue}
                onDelete={onDelete}
              />
            ))}
          </RowGroup>
        </>
      ) : null}
      {rest.length > 0 ? (
        <GroupLabel
          text={`${t(expiring.length > 0 ? 'mweb.hostManage.otherDrafts' : 'mweb.hostManage.draftPods')} (${rest.length})`}
        />
      ) : null}
      {rest.length > 0 ? (
        <RowGroup rise>
          {rest.map((draft) => (
            <DraftRow
              key={draft.id}
              draft={draft}
              expiring={false}
              onContinue={onContinue}
              onDelete={onDelete}
            />
          ))}
        </RowGroup>
      ) : null}
    </YStack>
  );
}
