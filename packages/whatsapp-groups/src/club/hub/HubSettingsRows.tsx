import { useWatch, type Control } from 'react-hook-form';
import CampaignIcon from '@mui/icons-material/Campaign';
import EditNoteIcon from '@mui/icons-material/EditNote';
import GroupsIcon from '@mui/icons-material/Groups';
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone';
import { useTranslation } from '@duncit/app-settings';
import { clubWaGroupsCaption, clubWaTriggersCaption, type ClubWaView } from '@duncit/forms/schemas';
import { FOLLOWER_MODE_LABEL } from '../settings/FollowerUpdatesField';
import type { SettingsForm, SettingsFormInput } from '../settings/whatsapp-settings.types';
import HubList from './HubList';

interface Props {
  control: Control<SettingsFormInput, unknown, SettingsForm>;
  onOpen: (view: ClubWaView) => void;
}

/** The hub's doors into the settings pages, each summing up what the form holds now. */
export default function HubSettingsRows({ control, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const [destinations, triggers, mode] = useWatch({ control, name: ['destinations', 'triggers', 'follower_update_mode'] });
  return (
    <HubList
      onOpen={onOpen}
      rows={[
        { view: 'groups', icon: <GroupsIcon />, label: t('directory.clubs.whatsapp.groupsTitle'), caption: clubWaGroupsCaption(t, destinations) },
        { view: 'announce', icon: <CampaignIcon />, label: t('directory.clubs.whatsapp.triggersTitle'), caption: clubWaTriggersCaption(t, triggers) },
        { view: 'followers', icon: <NotificationsNoneIcon />, label: t('directory.clubs.whatsapp.followers.title'), caption: t(FOLLOWER_MODE_LABEL[mode]) },
        {
          view: 'templates',
          icon: <EditNoteIcon />,
          label: t('directory.clubs.whatsapp.templatesTitle'),
          caption: `${t('directory.clubs.whatsapp.announcementTemplate')} · ${t('directory.clubs.whatsapp.welcomeTemplate')}`,
        },
      ]}
    />
  );
}
