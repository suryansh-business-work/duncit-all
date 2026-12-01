import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Chip, Link, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useDateFormat } from '@duncit/app-settings';
import { DetailsDrawer, QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import ConversationDrawer from '../shared/ConversationDrawer';
import { ASK_DUNCIT_TURN } from '../shared/accessQueries';
import type { TurnDetail } from '../shared/accessTypes';
import { OUTCOME_COLOR, OUTCOME_KEY } from '../shared/labels';
import TurnAnswer from './TurnAnswer';
import TurnTrace from './TurnTrace';

interface Props {
  turnId: string | null;
  onClose: () => void;
}

/** One question in full: the answer, then everything that went into it. */
export default function TurnDrawer({ turnId, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const { data, loading, error } = useQuery<{ askDuncitTurn: TurnDetail | null }>(ASK_DUNCIT_TURN, {
    variables: { id: turnId },
    skip: !turnId,
    fetchPolicy: 'cache-and-network',
  });
  const detail = data?.askDuncitTurn;

  return (
    <>
      <DetailsDrawer
        open={Boolean(turnId)}
        title={t('ai.askDuncit.turn.title')}
        subtitle={detail ? `${detail.turn.user_name || detail.turn.user_id} · ${formatDateTime(detail.turn.created_at)}` : undefined}
        closeLabel={t('ai.askDuncit.cancel')}
        size="lg"
        onClose={onClose}
      >
        <QueryGuard loading={loading && !detail} error={error} errorText={t('ai.askDuncit.loadFailed')} spinnerSx={{ py: 6 }}>
          {() =>
            detail ? (
              <Stack sx={{ gap: 2.5 }}>
                <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
                  <Chip size="small" color={OUTCOME_COLOR[detail.turn.outcome]} label={t(OUTCOME_KEY[detail.turn.outcome])} />
                  {[detail.turn.role_key, detail.turn.surface, detail.turn.locale, detail.turn.page_route].filter(Boolean).map((label) => (
                    <Chip key={label} size="small" variant="outlined" label={label} />
                  ))}
                </Stack>
                <TurnAnswer detail={detail} />
                <TurnTrace detail={detail} />
                <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
                  <DuncitButton variant="outlined" size="small" onClick={() => setConversationId(detail.turn.conversation_id)}>
                    {t('ai.askDuncit.openConversation')}
                  </DuncitButton>
                  <Link component={RouterLink} to={`/ask-duncit/users?user=${detail.turn.user_id}`}>
                    {t('ai.askDuncit.turn.openPerson')}
                  </Link>
                </Stack>
              </Stack>
            ) : null
          }
        </QueryGuard>
      </DetailsDrawer>
      <ConversationDrawer conversationId={conversationId} onClose={() => setConversationId(null)} />
    </>
  );
}
