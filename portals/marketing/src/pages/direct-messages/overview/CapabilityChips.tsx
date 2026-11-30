import { Chip, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { ATTACHMENT_LABEL } from '../copy';
import type { SocialChatChannel } from '../queries';

/** What a chat on this network can carry, as its API allows it. */
export default function CapabilityChips({ channel }: Readonly<{ channel: SocialChatChannel }>) {
  const { t } = useTranslation();
  const can = [
    t('marketing.chats.capText', { vars: { max: channel.max_length.toLocaleString() } }),
    ...channel.attachments.map((rule) => t(ATTACHMENT_LABEL[rule.kind])),
    t('marketing.chats.capEmoji'),
    t('marketing.chats.capLocation'),
    t('marketing.chats.capLinks'),
    ...(channel.can_delete ? [t('marketing.chats.capDelete')] : []),
  ];
  const cannot = [...(channel.can_delete ? [] : [t('marketing.chats.capNoDelete')]), ...(channel.can_edit ? [] : [t('marketing.chats.capNoEdit')])];
  return (
    <Stack direction="row" useFlexGap spacing={0.5} sx={{ flexWrap: 'wrap' }} data-testid={`dm-can-${channel.platform}`}>
      {can.map((label) => (
        <Chip key={label} size="small" color="success" variant="outlined" label={label} />
      ))}
      {cannot.map((label) => (
        <Chip key={label} size="small" variant="outlined" label={label} />
      ))}
    </Stack>
  );
}
