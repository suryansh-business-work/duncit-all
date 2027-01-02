import { Controller, useWatch, type Control } from 'react-hook-form';
import { YStack } from 'tamagui';
import {
  clubWaGroupsCaption,
  clubWaTriggersCaption,
  type ClubWaSettingsFormInput,
  type ClubWaSettingsValues,
  type ClubWaView,
} from '@duncit/forms/schemas';

import { SurfaceCard } from '@/components/SurfaceCard';
import { ToggleRow } from '@/components/ToggleRow';
import { NoticeCard } from '@/components/attendance/NoticeCard';
import { NavRow, RowDivider } from '@/components/club-admin/NavRow';
import { useTranslation } from '@/hooks/useTranslation';
import { FOLLOWER_MODE_LABEL } from './clubWhatsapp.labels';

interface Props {
  control: Control<ClubWaSettingsFormInput, unknown, ClubWaSettingsValues>;
  onView: (view: ClubWaView) => void;
}

/** The hub's own part of the form: on or paused, then a row for each settings page. */
export function WhatsappHubFields({ control, onView }: Readonly<Props>) {
  const { t } = useTranslation();
  const [destinations, triggers, mode] = useWatch({
    control,
    name: ['destinations', 'triggers', 'follower_update_mode'],
  });

  return (
    <>
      <SurfaceCard paddingVertical={8}>
        <Controller
          control={control}
          name="enabled"
          render={({ field }) => (
            <ToggleRow
              label={t('directory.clubs.whatsapp.enabled')}
              hint={t('directory.clubs.whatsapp.enabledHint')}
              value={field.value}
              onChange={field.onChange}
              testID="club-wa-enabled"
            />
          )}
        />
        <YStack height={1} marginVertical={8} backgroundColor="$borderColor" />
        <Controller
          control={control}
          name="paused"
          render={({ field }) => (
            <ToggleRow
              label={t('directory.clubs.whatsapp.paused')}
              hint={t('directory.clubs.whatsapp.pausedHint')}
              value={field.value}
              onChange={field.onChange}
              testID="club-wa-paused"
            />
          )}
        />
      </SurfaceCard>
      <NoticeCard tone="note" title={t('directory.clubs.whatsapp.providerNote')} />
      <SurfaceCard padding={0}>
        <NavRow
          testID="club-wa-row-groups"
          icon="groups"
          label={t('directory.clubs.whatsapp.groupsTitle')}
          caption={clubWaGroupsCaption(t, destinations)}
          onPress={() => onView('groups')}
        />
        <RowDivider />
        <NavRow
          testID="club-wa-row-announce"
          icon="campaign"
          label={t('directory.clubs.whatsapp.triggersTitle')}
          caption={clubWaTriggersCaption(t, triggers)}
          onPress={() => onView('announce')}
        />
        <RowDivider />
        <NavRow
          testID="club-wa-row-followers"
          icon="notifications-none"
          label={t('directory.clubs.whatsapp.followers.title')}
          caption={t(FOLLOWER_MODE_LABEL[mode])}
          onPress={() => onView('followers')}
        />
        <RowDivider />
        <NavRow
          testID="club-wa-row-templates"
          icon="edit-note"
          label={t('directory.clubs.whatsapp.templatesTitle')}
          caption={`${t('directory.clubs.whatsapp.announcementTemplate')} · ${t('directory.clubs.whatsapp.welcomeTemplate')}`}
          onPress={() => onView('templates')}
        />
      </SurfaceCard>
    </>
  );
}
