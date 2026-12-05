import { useCallback, useState } from 'react';
import { Stack, Tooltip } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import GroupAddIcon from '@mui/icons-material/GroupAdd';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { ConfirmDialog, notifySuccess } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { QueryGuard } from '@duncit/ui';
import { WA_GROUPS_ENGINE } from '@duncit/utils';
import type { NumberRow } from '../../queries';
import BotsOnNumberDialog from '../BotsOnNumberDialog';
import NumbersBanner from '../NumbersBanner';
import NumbersTable from '../NumbersTable';
import { useNumbersOverview } from '../useNumbersOverview';
import LinkAccountDialog from './LinkAccountDialog';
import { openwaColumns, openwaRowActions } from './openwaRowActions';
import { ADDING, REFRESHING, useOpenwaAccounts } from './useOpenwaAccounts';

const LOG_PAGE = 'OpenwaNumbers';

/**
 * OpenWA's numbers: the WhatsApp accounts linked in the CRM, shared with the bots. Link one more (QR or
 * a code), continue or give up a link, reconnect or disconnect one, and switch bots on for each.
 */
export default function OpenwaNumbersTab() {
  const { t } = useTranslation();
  const numbers = useNumbersOverview('OPENWA');
  const { refetch } = numbers;
  const wa = useOpenwaAccounts(refetch);
  const { start, cancelLinking, add } = wa;
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<NumberRow | null>(null);
  const [botsKey, setBotsKey] = useState<string | null>(null);
  const busy = wa.busy !== null;
  const leavingKey = leaving?.key ?? '';

  const actionsOf = useCallback(
    (row: NumberRow) =>
      openwaRowActions(row, t, {
        busy,
        onBots: (picked) => setBotsKey(picked.key),
        onContinue: (picked) => setLinkingId(picked.key),
        onCancelLinking: (picked) => fireAndForget(cancelLinking(picked.key), logs.portal.agents, LOG_PAGE, 'cancel'),
        onReconnect: (picked) => fireAndForget(start(picked.key, picked.status === 'ERROR'), logs.portal.agents, LOG_PAGE, 'reconnect'),
        onDisconnect: setLeaving,
      }),
    [t, busy, cancelLinking, start],
  );

  const link = async (engine?: string) => {
    const id = await add(engine);
    if (id) setLinkingId(id);
  };
  const disconnect = async () => {
    if (await wa.disconnect(leavingKey)) setLeaving(null);
  };
  const linked = useCallback(() => {
    notifySuccess(t('agents.whatsappBots.link.linked'));
    setLinkingId(null);
    refetch();
  }, [t, refetch]);

  const toolbar = (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      <DuncitButton variant="outlined" startIcon={<RefreshIcon />} loading={wa.busy === REFRESHING} disabled={busy} onClick={() => fireAndForget(wa.refreshAll(), logs.portal.agents, LOG_PAGE, 'refresh')}>
        {t('agents.whatsappBots.openwa.refresh')}
      </DuncitButton>
      {wa.groupsReady ? (
        <Tooltip describeChild title={t('agents.whatsappBots.openwa.linkForGroupsHint')}>
          <DuncitButton variant="outlined" startIcon={<GroupAddIcon />} disabled={busy} onClick={() => fireAndForget(link(WA_GROUPS_ENGINE), logs.portal.agents, LOG_PAGE, 'linkGroups')}>
            {t('agents.whatsappBots.openwa.linkForGroups')}
          </DuncitButton>
        </Tooltip>
      ) : null}
      <DuncitButton variant="contained" startIcon={<AddIcon />} loading={wa.busy === ADDING} disabled={busy} onClick={() => fireAndForget(link(), logs.portal.agents, LOG_PAGE, 'link')}>
        {t('agents.whatsappBots.openwa.link')}
      </DuncitButton>
    </Stack>
  );

  return (
    <Stack spacing={2} data-testid="agents-openwa-numbers">
      <QueryGuard loading={numbers.loading} error={numbers.error}>
        {numbers.overview ? (
          <Stack spacing={2}>
            <NumbersBanner provider="OPENWA" eventsEnabled={numbers.overview.events_enabled} webhookSecretSet={numbers.overview.webhook_secret_set} />
            <NumbersTable provider="OPENWA" rows={numbers.rows} extraColumns={openwaColumns} actionsOf={actionsOf} toolbarActions={toolbar} />
          </Stack>
        ) : null}
      </QueryGuard>
      <LinkAccountDialog key={linkingId ?? 'closed'} accountId={linkingId} busy={busy} onStart={start} onCancelLinking={cancelLinking} onLinked={linked} onClose={() => setLinkingId(null)} />
      <ConfirmDialog
        open={!!leaving}
        title={t('agents.whatsappBots.openwa.disconnectTitle', { vars: { number: leaving?.label ?? '' } })}
        message={t('agents.whatsappBots.openwa.disconnectMessage')}
        confirmLabel={t('agents.whatsappBots.openwa.disconnect')}
        busy={busy}
        onClose={() => setLeaving(null)}
        onConfirm={() => fireAndForget(disconnect(), logs.portal.agents, LOG_PAGE, 'disconnect')}
      />
      <BotsOnNumberDialog provider="OPENWA" number={numbers.rows.find((row) => row.key === botsKey) ?? null} onClose={() => setBotsKey(null)} onChanged={refetch} />
    </Stack>
  );
}
