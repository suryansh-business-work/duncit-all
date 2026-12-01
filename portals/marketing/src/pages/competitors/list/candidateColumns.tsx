import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { actionsColumn, dateColumn, EM_DASH, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import { OutLink, ScoreChip } from '../bits';
import { CANDIDATE_COLORS, CANDIDATE_LABEL, optionsOf } from '../copy';
import { CANDIDATE_STATUSES, type Candidate } from '../types';

interface Context {
  t: Translate;
  formatDateTime: (date: Date) => string;
  actions: { add: (row: Candidate) => void; dismiss: (row: Candidate) => void };
}

/** A site's address without the scheme: what a reader recognises it by. */
const shortAddress = (url: string): string => url.replace(/^https?:\/\/(?:www\.)?/i, '').replace(/\/$/, '');

/** The competitor's own site and accounts, as the search found them. */
function Places({ row }: Readonly<{ row: Candidate }>) {
  const places = [row.website, ...row.links].filter((url, index, all) => url && all.indexOf(url) === index);
  if (places.length === 0) return <span>{EM_DASH}</span>;
  return (
    <Stack component="span" direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      {places.map((url) => (
        <OutLink key={url} url={url}>
          {shortAddress(url)}
        </OutLink>
      ))}
    </Stack>
  );
}

/** Possible competitors: what each is, how close, where it is found, and the two answers to it. */
export function getCandidateColumns({ t, formatDateTime, actions }: Context): DuncitColumn<Candidate>[] {
  return [
    { field: 'name', headerName: t('marketing.competitors.name'), type: 'text', minWidth: 180, flex: 1, filterable: false, valueGetter: (row) => row.name },
    { field: 'fit_score', headerName: t('marketing.competitors.found.fit'), type: 'number', width: 160, valueGetter: (row) => row.fit_score, cellRenderer: (row) => <ScoreChip score={row.fit_score} /> },
    { field: 'why', headerName: t('marketing.competitors.found.why'), type: 'text', flex: 2, minWidth: 260, sortable: false, filterable: false, valueGetter: (row) => row.why },
    { field: 'city', headerName: t('marketing.competitors.city'), type: 'text', width: 130, valueGetter: (row) => row.city },
    { field: 'website', headerName: t('marketing.competitors.found.places'), type: 'text', minWidth: 220, sortable: false, filterable: false, valueGetter: (row) => row.website, cellRenderer: (row) => <Places row={row} /> },
    {
      field: 'status',
      headerName: t('marketing.competitors.statusTitle'),
      type: 'enum',
      options: optionsOf(CANDIDATE_STATUSES, CANDIDATE_LABEL, t),
      width: 130,
      valueGetter: (row) => t(CANDIDATE_LABEL[row.status]),
      cellRenderer: (row) => <StatusChip status={row.status} colorMap={CANDIDATE_COLORS} label={t(CANDIDATE_LABEL[row.status])} />,
    },
    dateColumn<Candidate>({ field: 'created_at', headerName: t('marketing.competitors.found.foundOn'), hide: false, width: 170, formatDate: formatDateTime }),
    actionsColumn<Candidate>({
      width: 220,
      renderExtra: (row) =>
        row.status === 'ADDED' ? null : (
          <>
            <DuncitButton size="small" onClick={() => actions.add(row)} aria-label={t('marketing.competitors.found.addName', { vars: { name: row.name } })}>
              {t('marketing.competitors.found.add')}
            </DuncitButton>
            {row.status === 'NEW' && (
              <DuncitButton size="small" color="inherit" onClick={() => actions.dismiss(row)} aria-label={t('marketing.competitors.found.dismissName', { vars: { name: row.name } })}>
                {t('marketing.competitors.found.dismiss')}
              </DuncitButton>
            )}
          </>
        ),
    }),
  ];
}
