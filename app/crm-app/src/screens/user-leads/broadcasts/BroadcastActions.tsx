import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { CheckRow } from '@/components/CheckRow';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import type { BroadcastRowData } from '@/features/wa-leads/types';
import { useWaAction } from '@/features/wa/useWaAction';
import { CrmAppWaSetBroadcastStatusDocument } from '@/graphql/waBroadcasts';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { haptics } from '@/services/haptics';

type Action = 'START' | 'PAUSE' | 'RESUME' | 'CANCEL';

/** What each status allows; the server refuses the rest. */
const ALLOWED: Readonly<Record<string, readonly Action[]>> = {
  DRAFT: ['START', 'CANCEL'],
  RUNNING: ['PAUSE', 'CANCEL'],
  PAUSED: ['RESUME', 'CANCEL'],
};

interface Words {
  label: string;
  title: string;
  body: string;
  done: string;
}
const WORDS: Readonly<Record<Action, Words>> = {
  START: {
    label: 'crmWaLeads.broadcast.start',
    title: 'crmWaLeads.broadcast.startTitle',
    body: 'crmWaLeads.broadcast.startBody',
    done: 'crmWaLeads.broadcast.startDone',
  },
  PAUSE: {
    label: 'crmWaLeads.broadcast.pause',
    title: 'crmWaLeads.broadcast.pauseTitle',
    body: 'crmWaLeads.broadcast.pauseBody',
    done: 'crmWaLeads.broadcast.pauseDone',
  },
  RESUME: {
    label: 'crmWaLeads.broadcast.resume',
    title: 'crmWaLeads.broadcast.resumeTitle',
    body: 'crmWaLeads.broadcast.resumeBody',
    done: 'crmWaLeads.broadcast.resumeDone',
  },
  CANCEL: {
    label: 'crmWaLeads.broadcast.cancel',
    title: 'crmWaLeads.broadcast.cancelTitle',
    body: 'crmWaLeads.broadcast.cancelBody',
    done: 'crmWaLeads.broadcast.cancelDone',
  },
};

const sends = (action: Action) => action === 'START' || action === 'RESUME';

interface Props {
  broadcast: BroadcastRowData;
  /** True when the number's health says to stop sending. */
  stopped: boolean;
  /** What to say until the first action, e.g. that it was just saved as a draft. */
  notice?: string;
  onChanged: (broadcast: BroadcastRowData) => void;
}

/** Start, pause, resume and cancel, each after a yes. Starting needs the person's own word that it is fine. */
export function BroadcastActions({ broadcast, stopped, notice, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState<Action | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [reminded, setReminded] = useState(false);
  const [status, setStatus] = useState<string | null>(notice ?? null);
  const { run, busy, error, clearError } = useWaAction('WaBroadcast');

  const ask = (action: Action) => {
    setAgreed(false);
    setReminded(false);
    setStatus(null);
    clearError();
    setAsking(action);
  };
  const confirm = async (action: Action) => {
    if (action === 'START' && !agreed) {
      setReminded(true);
      return;
    }
    await run(action, async () => {
      const { waSetBroadcastStatus } = await gqlRequest(CrmAppWaSetBroadcastStatusDocument, {
        id: broadcast.id,
        action,
      });
      setAsking(null);
      setStatus(t(WORDS[action].done));
      haptics.success();
      onChanged(waSetBroadcastStatus);
    });
  };

  return (
    <YStack gap="$2">
      {status ? <StatusBox tone="success" message={status} testID="wa-broadcast-status" /> : null}
      <XStack gap="$2" flexWrap="wrap">
        {(ALLOWED[broadcast.status] ?? []).map((action) => (
          <DuncitButton
            key={action}
            label={t(WORDS[action].label)}
            onPress={() => ask(action)}
            variant={sends(action) ? 'solid' : 'outline'}
            tone={action === 'CANCEL' ? 'danger' : 'primary'}
            size="sm"
            disabled={sends(action) && stopped}
            testID={`wa-broadcast-${action}`}
          />
        ))}
      </XStack>
      {asking ? (
        <ConfirmDialog
          open
          title={t(WORDS[asking].title)}
          message={t(WORDS[asking].body, {
            vars: { name: broadcast.name, pending: broadcast.pending },
          })}
          confirmLabel={t(WORDS[asking].label)}
          cancelLabel={t('shell.common.close')}
          danger={asking === 'CANCEL'}
          busy={busy !== null}
          error={error}
          onConfirm={() =>
            fireAndForget(confirm(asking), logs.crmApp, 'crm-app/WaBroadcast', asking)
          }
          onCancel={() => setAsking(null)}
          testID="wa-broadcast-dialog"
        >
          {asking === 'START' ? (
            <CheckRow
              checked={agreed}
              onChange={setAgreed}
              label={t('crmWaLeads.send.agree')}
              testID="wa-broadcast-agree"
            />
          ) : null}
          {reminded && !agreed ? (
            <Text color="$danger" role="alert">
              {t('crmWaLeads.broadcast.agreeFirst')}
            </Text>
          ) : null}
        </ConfirmDialog>
      ) : null}
    </YStack>
  );
}
