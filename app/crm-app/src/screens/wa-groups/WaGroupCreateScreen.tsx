import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { Text } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { FormLayout } from '@/components/mobile/FormLayout';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { useWaAction } from '@/features/wa/useWaAction';
import {
  WaGroupCreateForm,
  useWaGroupCreateForm,
  type WaGroupCreateValues,
} from '@/forms/wa-group';
import { waGroupPhonesOf } from '@/forms/wa-group/wa-group.types';
import { CrmAppWaCreateGroupDocument } from '@/graphql/waGroupAdmin';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';

/** A new group from the number picked, with its first people; the list shows it on the way back. */
export function WaGroupCreateScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<AppStackParamList, 'WaGroupCreate'>>();
  const { run, busy, error } = useWaAction('WaGroupCreate');
  const create = async ({ name, phones }: WaGroupCreateValues) => {
    const ok = await run('create', async () => {
      await gqlRequest(CrmAppWaCreateGroupDocument, {
        input: { account_key: params.accountKey, name, phones: waGroupPhonesOf(phones) },
      });
    });
    if (ok) {
      haptics.success();
      navigation.goBack();
    }
  };
  const { control, submit } = useWaGroupCreateForm(create);
  return (
    <FormLayout
      testID="wa-group-create"
      footer={
        <DuncitButton
          label={t('marketing.waHub.create')}
          loading={busy !== null}
          disabled={busy !== null}
          fullWidth
          onPress={() => fireAndForget(submit(), logs.crmApp, 'crm-app/WaGroupCreate', 'submit')}
          testID="wa-group-create-submit"
        />
      }
    >
      <Text color="$muted">{params.accountLabel}</Text>
      <WaGroupCreateForm control={control} />
      {error ? (
        <StatusBox
          tone="danger"
          message={t('marketing.waHub.failed', { vars: { reason: error } })}
          testID="wa-group-create-error"
        />
      ) : null}
    </FormLayout>
  );
}
