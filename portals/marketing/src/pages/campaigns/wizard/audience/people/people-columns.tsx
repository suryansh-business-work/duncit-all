import { Chip, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { EM_DASH, type DuncitColumn } from '@duncit/table';
import { CAMPAIGN_PERSON_TYPES, CAMPAIGN_SKIP_REASONS } from '@duncit/utils';
import { isAppChannel, type CampaignChannel } from '../../../channels';
import { personLabel, skipReasonLabel, type T } from '../../../labels';
import type { CampaignAudiencePart, CampaignAudiencePerson } from '../../../queries';
import { moveOf } from './moves';
import { moveText, personName } from './people-copy';

type Column = DuncitColumn<CampaignAudiencePerson>;

interface Args {
  t: T;
  channel: CampaignChannel;
  part: CampaignAudiencePart;
  onMove: (person: CampaignAudiencePerson) => void;
}

const forcedText = (t: T, { forced }: CampaignAudiencePerson): string => (forced ? t('marketing.campaigns.audiencePeople.byHand') : EM_DASH);

const reasonColumn = (t: T): Column => ({
  field: 'reason',
  headerName: t('marketing.campaigns.recipient.reason'),
  type: 'enum',
  flex: 1,
  minWidth: 220,
  options: CAMPAIGN_SKIP_REASONS.map((value) => ({ value, label: skipReasonLabel(t, value) })),
  valueGetter: ({ reason }) => (reason ? skipReasonLabel(t, reason) : EM_DASH),
});

/** Neither sorted nor filtered: a seat that does not see a lead's address cannot look one up by it. */
const addressColumn = (t: T): Column => ({
  field: 'address',
  headerName: t('marketing.campaigns.recipient.address'),
  type: 'text',
  minWidth: 190,
  sortable: false,
  filterable: false,
  valueGetter: (row) => row.address || EM_DASH,
});

/** The one thing that can be done with a person, or that nothing can. */
function MoveCell({ t, row, onMove }: Readonly<{ t: T; row: CampaignAudiencePerson; onMove: Args['onMove'] }>) {
  const move = moveOf(row);
  if (!move) {
    return (
      <Typography variant="caption" component="span" sx={{ color: 'text.secondary' }}>
        {t('marketing.campaigns.audiencePeople.locked')}
      </Typography>
    );
  }
  const { label, spoken } = moveText(t, move, personName(t, row));
  return (
    <DuncitButton size="small" color={move === 'REMOVE' ? 'error' : 'primary'} aria-label={spoken} onClick={() => onMove(row)}>
      {label}
    </DuncitButton>
  );
}

/** Who they are, why they are left out, whether somebody added them, and what can be done with them. */
export function peopleColumns({ t, channel, part, onMove }: Args): Column[] {
  return [
    { field: 'name', headerName: t('marketing.campaigns.recipient.name'), type: 'text', flex: 1, minWidth: 160, valueGetter: (row) => row.name || EM_DASH },
    ...(isAppChannel(channel) ? [] : [addressColumn(t)]),
    {
      field: 'person_type',
      headerName: t('marketing.campaigns.recipient.type'),
      type: 'enum',
      width: 160,
      options: CAMPAIGN_PERSON_TYPES.map((value) => ({ value, label: personLabel(t, value) })),
      valueGetter: (row) => personLabel(t, row.person_type),
    },
    ...(part === 'LEFT_OUT' ? [reasonColumn(t)] : []),
    {
      field: 'forced',
      headerName: t('marketing.campaigns.audiencePeople.byHand'),
      type: 'boolean',
      width: 150,
      sortable: false,
      valueGetter: (row) => forcedText(t, row),
      cellRenderer: (row) => (row.forced ? <Chip size="small" color="warning" label={forcedText(t, row)} /> : EM_DASH),
    },
    {
      field: 'actions',
      headerName: t('shell.common.actions'),
      type: 'actions',
      width: 150,
      cellRenderer: (row) => <MoveCell t={t} row={row} onMove={onMove} />,
    },
  ];
}
