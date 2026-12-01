import { useCallback, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { useSearchParams } from 'react-router';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import PageHeader from '../../ask-duncit/shared/PageHeader';
import { AI_LIMIT_PEOPLE_TABLE, type Allowance } from '../queries';
import LimitDialogs from '../shared/LimitDialogs';
import { useLimitActions } from '../shared/useLimitActions';
import FindPersonDialog from './FindPersonDialog';
import PeopleTable from './PeopleTable';
import PersonDrawer from './PersonDrawer';

/** The person whose details are open, kept in the address so an email can link to them. */
function usePersonParam(): [string | null, (userId: string | null) => void] {
  const [params, setParams] = useSearchParams();
  const setPerson = useCallback(
    (userId: string | null) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (userId) next.set('user', userId);
          else next.delete('user');
          return next;
        },
        { replace: true }
      ),
    [setParams]
  );
  return [params.get('user'), setPerson];
}

/**
 * Usage & Limits › People — everybody who used AI this period and everybody
 * with a limit of their own: what they used, what is left, and what to do.
 */
export default function AiLimitPeoplePage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const [finding, setFinding] = useState(false);
  const [personId, setPersonId] = usePersonParam();
  const fetchRows = useApolloTableFetch<Allowance>(client, AI_LIMIT_PEOPLE_TABLE, 'aiLimitPeopleTable');
  const reload = useCallback(() => refetchRef.current?.(), []);
  const actions = useLimitActions(reload);
  const open = useCallback((row: Allowance) => setPersonId(row.key), [setPersonId]);

  return (
    <Stack>
      <PageHeader
        title={t('ai.limits.people.title')}
        subtitle={t('ai.limits.people.subtitle')}
        actions={
          <DuncitButton variant="contained" onClick={() => setFinding(true)} data-testid="ai-limit-find">
            {t('ai.limits.people.setFor')}
          </DuncitButton>
        }
      />
      <PeopleTable fetchRows={fetchRows} refetchRef={refetchRef} actions={actions} onOpen={open} />
      <PersonDrawer userId={personId} onClose={() => setPersonId(null)} />
      {finding && (
        <FindPersonDialog
          onClose={() => setFinding(false)}
          onPick={(row) => {
            setFinding(false);
            actions.openLimit(row);
          }}
        />
      )}
      <LimitDialogs actions={actions} />
    </Stack>
  );
}
