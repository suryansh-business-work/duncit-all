import { Link } from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import CheckIcon from '@mui/icons-material/Check';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import EventNoteIcon from '@mui/icons-material/EventNote';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { dateColumn, EM_DASH, rowMenuColumn, type DuncitColumn, type RowMenuItem } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import { AREA_LABEL, IMPACT_COLORS, LEVEL_LABEL, optionsOf, SUGGESTION_COLORS, SUGGESTION_LABEL } from '../copy';
import { AREAS, LEVELS, SUGGESTION_STATUSES, type Suggestion, type SuggestionStatus } from '../types';

export interface SuggestionActions {
  open: (row: Suggestion) => void;
  setStatus: (row: Suggestion, status: SuggestionStatus) => void;
  remove: (row: Suggestion) => void;
}

interface Context {
  t: Translate;
  formatDate: (date: Date) => string;
  /** Deleting is a manager's. */
  canManage: boolean;
  actions: SuggestionActions;
}

const MOVES: readonly { status: SuggestionStatus; icon: typeof CheckIcon }[] = [
  { status: 'PLANNED', icon: EventNoteIcon },
  { status: 'IN_PROGRESS', icon: PlayArrowIcon },
  { status: 'DONE', icon: CheckIcon },
  { status: 'DISMISSED', icon: BlockIcon },
];

function menuItems(row: Suggestion, { t, canManage, actions }: Context): RowMenuItem[] {
  const moves = MOVES.filter(({ status }) => status !== row.status).map(({ status, icon: Icon }) => ({
    key: status,
    label: t(SUGGESTION_LABEL[status]),
    icon: <Icon fontSize="small" />,
    onClick: () => actions.setStatus(row, status),
  }));
  if (!canManage) return moves;
  return [...moves, { key: 'delete', label: t('marketing.competitors.delete'), icon: <DeleteOutlineIcon fontSize="small" />, destructive: true, onClick: () => actions.remove(row) }];
}

/** What to do, why, how much it would change, whose it is and by when. */
export function getSuggestionColumns(context: Context): DuncitColumn<Suggestion>[] {
  const { t, formatDate, actions } = context;
  return [
    {
      field: 'title',
      headerName: t('marketing.competitors.suggestions.what'),
      type: 'text',
      flex: 1,
      minWidth: 280,
      filterable: false,
      valueGetter: (row) => row.title,
      cellRenderer: (row) => (
        <Link
          component="button"
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            actions.open(row);
          }}
          noWrap
          sx={{ display: 'block', maxWidth: '100%', textAlign: 'left' }}
        >
          {row.title}
        </Link>
      ),
    },
    { field: 'area', headerName: t('marketing.competitors.suggestions.area'), type: 'enum', options: optionsOf(AREAS, AREA_LABEL, t), width: 140, valueGetter: (row) => t(AREA_LABEL[row.area]) },
    {
      field: 'impact',
      headerName: t('marketing.competitors.suggestions.impact'),
      type: 'enum',
      options: optionsOf(LEVELS, LEVEL_LABEL, t),
      width: 140,
      valueGetter: (row) => t(LEVEL_LABEL[row.impact]),
      cellRenderer: (row) => <StatusChip status={row.impact} colorMap={IMPACT_COLORS} label={t(LEVEL_LABEL[row.impact])} />,
    },
    { field: 'effort', headerName: t('marketing.competitors.suggestions.effort'), type: 'enum', options: optionsOf(LEVELS, LEVEL_LABEL, t), width: 120, sortable: false, valueGetter: (row) => t(LEVEL_LABEL[row.effort]) },
    {
      field: 'status',
      headerName: t('marketing.competitors.statusTitle'),
      type: 'enum',
      options: optionsOf(SUGGESTION_STATUSES, SUGGESTION_LABEL, t),
      width: 140,
      valueGetter: (row) => t(SUGGESTION_LABEL[row.status]),
      cellRenderer: (row) => <StatusChip status={row.status} colorMap={SUGGESTION_COLORS} label={t(SUGGESTION_LABEL[row.status])} />,
    },
    { field: 'competitors', headerName: t('marketing.competitors.competitors'), type: 'text', width: 200, sortable: false, filterable: false, valueGetter: (row) => row.competitor_names.join(', ') || EM_DASH },
    { field: 'assignee_name', headerName: t('marketing.competitors.suggestions.owner'), type: 'text', width: 160, sortable: false, filterable: false, valueGetter: (row) => row.assignee_name || EM_DASH },
    dateColumn<Suggestion>({ field: 'due_at', headerName: t('marketing.competitors.suggestions.due'), hide: false, width: 140, formatDate }),
    { field: 'times_suggested', headerName: t('marketing.competitors.suggestions.times'), type: 'number', width: 130, valueGetter: (row) => row.times_suggested },
    dateColumn<Suggestion>({ field: 'created_at', headerName: t('marketing.competitors.added'), hide: false, width: 140, formatDate }),
    rowMenuColumn<Suggestion>({ ariaLabel: (row) => t('marketing.competitors.optionsFor', { vars: { name: row.title } }), items: (row) => menuItems(row, context) }),
  ];
}
