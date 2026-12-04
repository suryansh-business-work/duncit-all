import { useMemo } from 'react';
import { ScrollView } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { MOBILE } from '@/constants/design';
import { useGroupAdmin } from '@/features/wa-groups/useGroupAdmin';
import { WaGroupPeopleForm, WaGroupPostForm, WaGroupSingleForm } from '@/forms/wa-group';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { GroupHistory } from './GroupHistory';

const SCOPE = 'crm-app/WaGroup';

/**
 * One group, as the portal's group drawer shows it: post into it, change who
 * is in it and who runs it, its name, description and picture, its invite
 * link, and what was said lately.
 */
export function WaGroupScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<AppStackParamList, 'WaGroup'>>();
  const { accountKey, group } = params;
  const groupRef = useMemo(
    () => ({ account_key: accountKey, group_jid: group.group_jid }),
    [accountKey, group.group_jid],
  );
  const admin = useGroupAdmin(groupRef);
  const { busy, pending } = admin;

  return (
    <ScrollView
      contentContainerStyle={{ padding: MOBILE.gutter, gap: 12 }}
      keyboardShouldPersistTaps="handled"
      testID="wa-group"
    >
      <YStack gap="$1">
        <Text fontWeight="700" fontSize="$6" role="heading">
          {group.name || group.group_jid}
        </Text>
        {group.community_name ? <Text color="$muted">{group.community_name}</Text> : null}
      </YStack>
      {admin.error ? (
        <StatusBox tone="danger" message={admin.error} testID="wa-group-error" />
      ) : null}
      {admin.done ? (
        <StatusBox tone="success" message={t('marketing.waHub.done')} testID="wa-group-done" />
      ) : null}
      <Card title={t('marketing.waHub.post')}>
        <WaGroupPostForm busy={busy} onSubmit={admin.post} />
      </Card>
      <Card title={t('marketing.waHub.members')}>
        <WaGroupPeopleForm busy={busy} onSubmit={admin.people} />
      </Card>
      <Card title={t('marketing.waHub.rename')}>
        <WaGroupSingleForm
          kind="text"
          label={t('marketing.waHub.groupName')}
          button={t('marketing.waHub.rename')}
          initial={group.name}
          busy={busy}
          onSubmit={admin.rename}
          testID="wa-group-rename"
        />
        <WaGroupSingleForm
          kind="description"
          label={t('marketing.waHub.description')}
          button={t('marketing.waHub.saveDescription')}
          initial={group.description ?? ''}
          busy={busy}
          onSubmit={admin.describe}
          testID="wa-group-describe"
        />
        <WaGroupSingleForm
          kind="picture"
          label={t('marketing.waHub.picture')}
          button={t('marketing.waHub.setPicture')}
          busy={busy}
          onSubmit={admin.picture}
          testID="wa-group-picture"
        />
      </Card>
      <Card title={t('marketing.waHub.invite')}>
        <Text color="$muted">{t('marketing.waHub.inviteHint')}</Text>
        {admin.invite === null ? null : (
          <StatusBox tone="info" message={admin.invite} testID="wa-group-invite-link" />
        )}
        <XStack gap="$2" flexWrap="wrap">
          <DuncitButton
            label={t('marketing.waHub.showInvite')}
            variant="outline"
            size="sm"
            disabled={busy}
            onPress={() => fireAndForget(admin.showInvite(), logs.crmApp, SCOPE, 'showInvite')}
            testID="wa-group-show-invite"
          />
          <DuncitButton
            label={t('marketing.waHub.resetInvite')}
            variant="outline"
            tone="danger"
            size="sm"
            disabled={busy}
            onPress={admin.resetInvite}
            testID="wa-group-reset-invite"
          />
        </XStack>
      </Card>
      <GroupHistory groupRef={groupRef} />
      {pending ? (
        <ConfirmDialog
          open
          title={t('marketing.waHub.confirmTitle')}
          message={pending.message}
          confirmLabel={t('marketing.waHub.confirm')}
          cancelLabel={t('shell.common.cancel')}
          danger
          busy={busy}
          onConfirm={() => admin.confirm(pending)}
          onCancel={admin.cancel}
          testID="wa-group-confirm"
        />
      ) : null}
    </ScrollView>
  );
}
