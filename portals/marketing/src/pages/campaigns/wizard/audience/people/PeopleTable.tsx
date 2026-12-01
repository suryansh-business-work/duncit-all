import { useEffect, useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { DuncitButton } from '@duncit/buttons';
import { DuncitTable, tableQueryToGql, useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import type { CampaignChannel } from '../../../channels';
import { CAMPAIGN_AUDIENCE_PEOPLE, type CampaignAudiencePart, type CampaignAudiencePerson } from '../../../queries';
import { useCampaignNumbers } from '../../../rates';
import type { AudienceValue } from '../audience';
import { moveOf } from './moves';
import { peopleColumns } from './people-columns';
import { useMovePeople } from './useMovePeople';

interface Props {
  channel: CampaignChannel;
  part: CampaignAudiencePart;
  /** What the check was asked, so the list is of the very people it counted. */
  asked: Record<string, unknown>;
  value: AudienceValue;
  onChange: (value: AudienceValue) => void;
}

const getRowId = (row: CampaignAudiencePerson) => row.id;

/** Whether ticking somebody does anything: a person nobody may add stays where they are. */
const isMovable = (person: CampaignAudiencePerson): boolean => {
  const move = moveOf(person);
  return move !== null && move !== 'UNFORCE';
};

/** Everybody the campaign reaches, or everybody it leaves out and why, to be moved one by one or several at once. */
export default function PeopleTable({ channel, part, asked, value, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const numbers = useCampaignNumbers();
  const move = useMovePeople({ channel, value, onChange });
  const [ticked, setTicked] = useState<CampaignAudiencePerson[]>([]);
  const clearRef = useRef<(() => void) | null>(null);
  const refetchRef = useRef<(() => void) | null>(null);
  const latest = useRef({ asked, move });
  latest.current = { asked, move };

  // Once somebody is moved the same page is read again: a new source would go back to the first one.
  const question = JSON.stringify(asked);
  const answered = useRef(question);
  useEffect(() => {
    if (answered.current === question) return;
    answered.current = question;
    refetchRef.current?.();
  }, [question]);

  const fetchRows = useApolloTableFetch<CampaignAudiencePerson>(
    client,
    CAMPAIGN_AUDIENCE_PEOPLE,
    'campaignAudiencePeople',
    { buildVariables: (query) => ({ ...tableQueryToGql(query), ...latest.current.asked, part }) },
    [part],
  );
  const columns = useMemo(() => peopleColumns({ t, channel, part, onMove: (person) => latest.current.move([person]) }), [channel, part, t]);
  const selection = useMemo(() => ({ onChange: setTicked, clearRef }), []);

  const wanted = ticked.filter(isMovable);
  const moveTicked = async () => {
    if (!(await move(wanted))) return;
    clearRef.current?.();
    setTicked([]);
  };
  const several = { count: wanted.length, vars: { n: numbers.count(wanted.length) } };
  const reached = part === 'REACHED';

  return (
    <DuncitTable<CampaignAudiencePerson>
      ariaLabel={reached ? t('marketing.campaigns.audiencePeople.gets') : t('marketing.campaigns.review.leftOut')}
      tableId={`marketing-campaign-audience-${part.toLowerCase()}`}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      refetchRef={refetchRef}
      selection={selection}
      emptyText={reached ? t('marketing.campaigns.audiencePeople.nobodyGets') : t('marketing.campaigns.audiencePeople.nobodyLeftOut')}
      searchPlaceholder={t('marketing.campaigns.audiencePeople.search')}
      toolbarActions={
        wanted.length > 0 && (
          <DuncitButton size="small" variant="outlined" color={reached ? 'error' : 'primary'} onClick={moveTicked}>
            {reached ? t('marketing.campaigns.audiencePeople.removeMany', several) : t('marketing.campaigns.audiencePeople.addMany', several)}
          </DuncitButton>
        )
      }
    />
  );
}
