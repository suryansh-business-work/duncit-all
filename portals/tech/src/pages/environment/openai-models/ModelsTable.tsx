import { useMemo, type RefObject } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { OpenAiModelKind } from '@duncit/gql-types';
import { effortLabel } from '@duncit/shell';
import { DuncitTable, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { DuncitTabs, useTabParam } from '@duncit/tabs';
import { EffortCell, EnabledCell, ModelCell, PriceCell, WarningsCell, effortValue, warningsValue, type Translate } from './cells';
import { TABLE_KINDS, kindLabel } from './kinds';
import { OPENAI_MODELS_TABLE, type ModelRow } from './queries';
import type { ModelActions } from './useModelActions';

const EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
const ALL = 'ALL';

type TableActions = Pick<ModelActions, 'toggle' | 'setEffort' | 'pending'>;

function columnsFor(actions: TableActions, t: Translate, formatDate: (value: string) => string): DuncitColumn<ModelRow>[] {
  const date = (value: string | null | undefined) => (value ? formatDate(value) : '');
  return [
    { field: 'model_id', headerName: t('tech.openAiModels.col.model'), type: 'text', flex: 1, minWidth: 210, cellRenderer: (m) => <ModelCell model={m} t={t} />, valueGetter: (m) => m.id },
    { field: 'enabled', headerName: t('tech.openAiModels.col.enabled'), type: 'boolean', width: 110, cellRenderer: (m) => <EnabledCell model={m} actions={actions} t={t} />, valueGetter: (m) => m.enabled },
    {
      field: 'efforts',
      headerName: t('tech.openAiModels.col.effort'),
      type: 'enum',
      options: EFFORTS.map((value) => ({ value, label: effortLabel(value, t) })),
      sortable: false,
      width: 190,
      cellRenderer: (m) => <EffortCell model={m} actions={actions} t={t} />,
      valueGetter: (m) => effortValue(m, t),
    },
    { field: 'input_per_1m', headerName: t('tech.openAiModels.col.input'), type: 'number', width: 130, cellRenderer: (m) => <PriceCell value={m.input_per_1m} high={m.high_cost} />, valueGetter: (m) => m.input_per_1m ?? '' },
    { field: 'output_per_1m', headerName: t('tech.openAiModels.col.output'), type: 'number', width: 130, cellRenderer: (m) => <PriceCell value={m.output_per_1m} high={m.high_cost} />, valueGetter: (m) => m.output_per_1m ?? '' },
    { field: 'warnings', headerName: t('tech.openAiModels.col.warnings'), type: 'text', sortable: false, filterable: false, flex: 1, minWidth: 220, cellRenderer: (m) => <WarningsCell model={m} t={t} />, valueGetter: (m) => warningsValue(m, t) },
    { field: 'kinds', headerName: t('tech.openAiModels.col.use'), type: 'enum', options: TABLE_KINDS.map((value) => ({ value, label: kindLabel(value, t) })), sortable: false, hide: true, width: 200, valueGetter: (m) => m.kinds.map((kind) => kindLabel(kind, t)).join(', ') },
    { field: 'context_tokens', headerName: t('tech.openAiModels.col.context'), type: 'number', hide: true, width: 140, valueGetter: (m) => m.context_tokens ?? '' },
    { field: 'shutdown_date', headerName: t('tech.openAiModels.col.shutdown'), type: 'date', filterable: false, hide: true, width: 140, valueGetter: (m) => date(m.shutdown_date) },
    { field: 'released_at', headerName: t('tech.openAiModels.col.released'), type: 'date', width: 140, valueGetter: (m) => date(m.released_at) },
    { field: 'price_source', headerName: t('tech.openAiModels.col.priceSource'), type: 'text', sortable: false, filterable: false, hide: true, width: 160, valueGetter: (m) => (m.price_source === 'OPENAI' ? t('tech.openAiModels.sourceOpenAi') : t('tech.openAiModels.sourceFeed')) },
    { field: 'updated_by_name', headerName: t('tech.openAiModels.col.changedBy'), type: 'text', sortable: false, filterable: false, hide: true, width: 160, valueGetter: (m) => m.updated_by_name ?? '' },
  ];
}

interface Props {
  actions: TableActions;
  refetchRef: RefObject<(() => void) | null>;
}

/** Every model OpenAI lists for the key, with its switch, effort, live price and warnings. */
export default function ModelsTable({ actions, refetchRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const client = useApolloClient();
  const tabs = useTabParam<OpenAiModelKind | typeof ALL>({
    items: [{ value: ALL, label: t('tech.openAiModels.allKinds') }, ...TABLE_KINDS.map((value) => ({ value, label: kindLabel(value, t) }))],
    fallback: ALL,
    param: 'modelkind',
  });
  const kind = tabs.value;
  const extraFilters = useMemo(() => (kind === ALL ? [] : [{ field: 'kinds', op: 'eq' as const, value: kind }]), [kind]);
  const fetchRows = useApolloTableFetch<ModelRow>(client, OPENAI_MODELS_TABLE, 'openAiModelsTable', { extraFilters }, [extraFilters]);
  const columns = useMemo(() => columnsFor(actions, t, formatDate), [actions, t, formatDate]);

  return (
    <Stack spacing={1.5}>
      <Stack>
        <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
          {t('tech.openAiModels.tableTitle')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('tech.openAiModels.tableSubtitle')}
        </Typography>
      </Stack>
      <DuncitTabs {...tabs} variant="scrollable" scrollButtons="auto" />
      <DuncitTable<ModelRow>
        ariaLabel={t('tech.openAiModels.tableTitle')}
        tableId="tech-openai-models"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={rowId}
        emptyText={t('tech.openAiModels.empty')}
        defaultSort={{ field: 'enabled', dir: 'desc' }}
        refetchRef={refetchRef}
      />
    </Stack>
  );
}

const rowId = (model: ModelRow) => model.id;
