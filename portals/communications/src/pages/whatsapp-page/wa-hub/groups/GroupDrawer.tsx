import { useState } from 'react';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { Alert, Box, Divider, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { notifyError } from '@duncit/dialogs';
import { DetailsDrawer } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { PeopleForm, PostToGroupForm, SingleValueForm } from './group-forms';
import { useGroupActions } from './useGroupActions';
import { WA_GROUP_HISTORY, WA_GROUP_INVITE_LINK, type GroupRow } from '../queries';

interface Props {
  group: GroupRow;
  accountKey: string;
  onClose: () => void;
}

function Section({ title, children }: Readonly<{ title: string; children: React.ReactNode }>) {
  return (
    <Box>
      <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

/** One group: post into it, change who is in it and who runs it, its name, description and picture, its invite link, what was said lately. */
export default function GroupDrawer({ group, accountKey, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const ref = { account_key: accountKey, group_jid: group.group_jid };
  const actions = useGroupActions(ref);
  const [invite, setInvite] = useState<string | null>(null);
  const history = useQuery(WA_GROUP_HISTORY, { variables: { input: ref, limit: 20 }, fetchPolicy: 'network-only' });

  const showInvite = async () => {
    try {
      const { data } = await client.query({ query: WA_GROUP_INVITE_LINK, variables: { input: ref }, fetchPolicy: 'network-only' });
      setInvite(data?.waGroupInviteLink ?? '');
    } catch (error) {
      notifyError(t('marketing.waHub.failed', { vars: { reason: parseApiError(error) } }));
    }
  };
  const resetInvite = async () => {
    const link = await actions.resetInvite();
    if (link !== null) setInvite(link);
  };

  return (
    <DetailsDrawer open title={group.name || group.group_jid} subtitle={group.community_name ?? undefined} closeLabel={t('marketing.waHub.close')} onClose={onClose}>
      <Stack spacing={3} divider={<Divider flexItem />} data-testid="wa-hub-group-drawer">
        <Section title={t('marketing.waHub.post')}>
          <PostToGroupForm busy={actions.busy} onSubmit={actions.post} />
        </Section>
        <Section title={t('marketing.waHub.members')}>
          <PeopleForm busy={actions.busy} onSubmit={actions.people} />
        </Section>
        <Section title={t('marketing.waHub.rename')}>
          <Stack spacing={2}>
            <SingleValueForm kind="text" label={t('marketing.waHub.groupName')} button={t('marketing.waHub.rename')} initial={group.name} busy={actions.busy} onSubmit={actions.rename} testId="wa-hub-rename" />
            <SingleValueForm kind="description" label={t('marketing.waHub.description')} button={t('marketing.waHub.saveDescription')} initial={group.description ?? ''} busy={actions.busy} onSubmit={actions.describe} testId="wa-hub-describe" />
            <SingleValueForm kind="picture" label={t('marketing.waHub.picture')} button={t('marketing.waHub.setPicture')} busy={actions.busy} onSubmit={actions.picture} testId="wa-hub-picture" />
          </Stack>
        </Section>
        <Section title={t('marketing.waHub.invite')}>
          <Stack spacing={1}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('marketing.waHub.inviteHint')}
            </Typography>
            {invite !== null && <Alert severity="info" data-testid="wa-hub-invite-link">{invite}</Alert>}
            <Stack direction="row" spacing={1}>
              <DuncitButton variant="outlined" onClick={showInvite}>
                {t('marketing.waHub.showInvite')}
              </DuncitButton>
              <DuncitButton variant="outlined" color="error" disabled={actions.busy} onClick={resetInvite}>
                {t('marketing.waHub.resetInvite')}
              </DuncitButton>
            </Stack>
          </Stack>
        </Section>
        <Section title={t('marketing.waHub.recent')}>
          {history.error && <Alert severity="error">{parseApiError(history.error)}</Alert>}
          {history.data?.waGroupHistory.length === 0 && <Typography variant="body2">{t('marketing.waHub.noRecent')}</Typography>}
          <Stack spacing={1}>
            {history.data?.waGroupHistory.map((message) => (
              <Box key={message.id} sx={{ bgcolor: 'action.hover', borderRadius: 2, p: 1.5 }}>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {message.from_me ? t('marketing.waHub.fromMe') : message.author_name || message.author} · {message.sent_at ? formatDateTime(message.sent_at) : ''}
                </Typography>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                  {message.text || message.kind}
                </Typography>
              </Box>
            ))}
          </Stack>
        </Section>
      </Stack>
    </DetailsDrawer>
  );
}
