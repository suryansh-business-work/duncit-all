import { useState } from 'react';
import { StackActions, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { Text } from 'tamagui';

import { FormLayout } from '@/components/mobile/FormLayout';
import { scheduleLinkOf } from '@/features/notetaker/leadLink';
import {
  NotetakerScheduleForm,
  toNotetakerScheduleInput,
  type NotetakerScheduleValues,
} from '@/forms/notetaker-schedule';
import { CrmAppScheduleNotetakerDocument } from '@/graphql/notetaker';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';
import { errorMessage } from '@/utils/errors';

/**
 * Send the CRM note taker to a Google Meet, now or at a time; about a lead
 * when opened from its Meetings tab. Sent, the meeting's own screen replaces this one.
 */
export function NotetakerScheduleScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<AppStackParamList, 'NotetakerSchedule'>>();
  const [error, setError] = useState<string | null>(null);
  const lead = params?.lead;

  const submit = async (values: NotetakerScheduleValues) => {
    setError(null);
    try {
      const { scheduleNotetakerMeeting } = await gqlRequest(CrmAppScheduleNotetakerDocument, {
        input: toNotetakerScheduleInput(values, 'CRM', scheduleLinkOf(lead)),
      });
      haptics.success();
      navigation.dispatch(
        StackActions.replace('NotetakerMeeting', { id: scheduleNotetakerMeeting.id }),
      );
    } catch (err) {
      haptics.error();
      setError(errorMessage(err, t('crmApp.common.saveFailed')));
    }
  };

  return (
    <FormLayout testID="notetaker-schedule-screen">
      {lead ? (
        <Text color="$muted" testID="notetaker-schedule-about">
          {t('notetaker.schedule.about', { vars: { label: lead.label } })}
        </Text>
      ) : null}
      <NotetakerScheduleForm onSubmit={submit} joinNow={params?.joinNow ?? false} error={error} />
    </FormLayout>
  );
}
