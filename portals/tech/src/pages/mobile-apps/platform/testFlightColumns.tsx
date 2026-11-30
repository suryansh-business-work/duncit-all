import { Chip, Stack, Tooltip } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import type { useTranslation } from '@duncit/shell';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import { humanState } from '../../app-builds/releases/queries';
import type { TestFlightBuild, TestFlightGroup } from '../queries';

type Translate = ReturnType<typeof useTranslation>['t'];

const STATE_COLOR: Record<string, 'info' | 'success' | 'error'> = {
  PROCESSING: 'info',
  VALID: 'success',
  FAILED: 'error',
  INVALID: 'error',
};

/** TestFlight's builds as Apple shows them: processing, testers' states, and when each expires. */
export function makeTestFlightBuildColumns(t: Translate): DuncitColumn<TestFlightBuild>[] {
  return [
    dateColumn<TestFlightBuild>({ field: 'uploaded_at', headerName: t('techMobile.colUploaded'), width: 165, hide: false }),
    { field: 'version', headerName: t('tech.appBuilds.colVersion'), width: 120, type: 'text', valueGetter: (row) => row.version || '—' },
    { field: 'build_number', headerName: t('tech.appBuilds.releaseColBuild'), width: 120, type: 'text', valueGetter: (row) => row.build_number || '—' },
    {
      field: 'processing_state',
      headerName: t('techMobile.colProcessing'),
      width: 150,
      type: 'text',
      cellRenderer: (row) => (
        <Chip
          size="small"
          color={row.expired ? 'default' : STATE_COLOR[row.processing_state]}
          label={row.expired ? t('techMobile.expired') : humanState(row.processing_state)}
        />
      ),
      valueGetter: (row) => humanState(row.processing_state),
    },
    { field: 'internal_state', headerName: t('techMobile.colInternal'), minWidth: 170, type: 'text', valueGetter: (row) => humanState(row.internal_state) || '—' },
    { field: 'external_state', headerName: t('techMobile.colExternal'), minWidth: 190, type: 'text', valueGetter: (row) => humanState(row.external_state) || '—' },
    dateColumn<TestFlightBuild>({ field: 'expires_at', headerName: t('techMobile.colExpires'), width: 165, hide: false }),
  ];
}

interface GroupActions {
  /** The processed build the buttons give to a group; null when there is none. */
  build: TestFlightBuild | null;
  busy: boolean;
  onAdd: (group: TestFlightGroup, build: TestFlightBuild) => void;
  onDisableLink: (group: TestFlightGroup) => void;
}

/** Tester groups, with the two things that can be done to one from here. */
export function makeTestFlightGroupColumns(t: Translate, actions: GroupActions): DuncitColumn<TestFlightGroup>[] {
  return [
    { field: 'name', headerName: t('techMobile.colGroup'), flex: 1, minWidth: 180, type: 'text', valueGetter: (row) => row.name },
    {
      field: 'internal',
      headerName: t('techMobile.colGroupKind'),
      width: 140,
      type: 'boolean',
      cellRenderer: (row) => <Chip size="small" variant="outlined" label={t(row.internal ? 'techMobile.groupInternal' : 'techMobile.groupExternal')} />,
      valueGetter: (row) => (row.internal ? 'internal' : 'external'),
    },
    {
      field: 'public_link_enabled',
      headerName: t('techMobile.colPublicLink'),
      width: 130,
      type: 'boolean',
      cellRenderer: (row) => (
        <Chip size="small" color={row.public_link_enabled ? 'warning' : 'default'} label={t(row.public_link_enabled ? 'techMobile.linkOn' : 'techMobile.linkOff')} />
      ),
      valueGetter: (row) => (row.public_link_enabled ? 'on' : 'off'),
    },
    {
      field: 'id',
      headerName: t('techMobile.colActions'),
      width: 330,
      type: 'actions',
      cellRenderer: (row) => (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Tooltip title={row.allowed ? '' : t('techMobile.groupNotAllowed')}>
            <span>
              <DuncitButton
                size="small"
                variant="outlined"
                disabled={!row.allowed || !actions.build || actions.busy}
                onClick={() => actions.build && actions.onAdd(row, actions.build)}
                data-testid={`testflight-add-${row.id}`}
              >
                {t('techMobile.giveBuild')}
              </DuncitButton>
            </span>
          </Tooltip>
          {row.public_link_enabled && (
            <DuncitButton
              size="small"
              color="warning"
              variant="outlined"
              disabled={actions.busy}
              onClick={() => actions.onDisableLink(row)}
              data-testid={`testflight-link-${row.id}`}
            >
              {t('techMobile.turnLinkOff')}
            </DuncitButton>
          )}
        </Stack>
      ),
      valueGetter: (row) => row.id,
    },
  ];
}
