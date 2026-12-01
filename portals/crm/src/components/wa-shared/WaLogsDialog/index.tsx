import { useCallback, useRef, useState } from 'react';
import { Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import type { WaGatewayLogRow } from '../waOps.gql';
import LogDetail from './LogDetail';
import LogsTable, { type LogView } from './LogsTable';
import ResolveLogsDialog from './ResolveLogsDialog';

interface Props {
  open: boolean;
  onClose: () => void;
}

function LogsBody() {
  const { t } = useTranslation();
  const [view, setView] = useState<LogView>('open');
  const [ticked, setTicked] = useState<WaGatewayLogRow[]>([]);
  const [current, setCurrent] = useState<WaGatewayLogRow | null>(null);
  const [resolving, setResolving] = useState<readonly string[]>([]);
  const refetchRef = useRef<(() => void) | null>(null);
  const updateRowRef = useRef<((log: WaGatewayLogRow) => void) | null>(null);
  const clearRef = useRef<(() => void) | null>(null);
  const openIds = ticked.filter((log) => !log.resolved_at).map((log) => log.id);

  const changed = useCallback((log: WaGatewayLogRow) => {
    setCurrent(log);
    updateRowRef.current?.(log);
  }, []);
  const resolved = useCallback(() => {
    setResolving([]);
    setCurrent(null);
    clearRef.current?.();
    refetchRef.current?.();
  }, []);

  return (
    <Stack spacing={2}>
      <ToggleButtonGroup
        size="small"
        exclusive
        value={view}
        aria-label={t('crmWaGen.logs.show')}
        onChange={(_event, next: LogView | null) => next && setView(next)}
      >
        <ToggleButton value="open">{t('crmWaGen.logs.showOpen')}</ToggleButton>
        <ToggleButton value="handled">{t('crmWaGen.logs.showHandled')}</ToggleButton>
        <ToggleButton value="all">{t('crmWaGen.logs.showAll')}</ToggleButton>
      </ToggleButtonGroup>
      <LogsTable
        view={view}
        onSelect={setTicked}
        onOpen={setCurrent}
        refetchRef={refetchRef}
        updateRowRef={updateRowRef}
        clearRef={clearRef}
        toolbarActions={
          <DuncitButton size="small" variant="contained" startIcon={<TaskAltIcon />} disabled={openIds.length === 0} onClick={() => setResolving(openIds)}>
            {t('crmWaGen.logs.resolveMany', { count: openIds.length })}
          </DuncitButton>
        }
      />
      <Dialog open={!!current} onClose={() => setCurrent(null)} fullWidth maxWidth="sm" aria-labelledby="wa-log-title">
        <DialogTitle id="wa-log-title">{current?.message}</DialogTitle>
        <DialogContent>{current ? <LogDetail log={current} onChanged={changed} /> : null}</DialogContent>
        <DialogActions>
          <DuncitButton onClick={() => setCurrent(null)}>{t('shell.common.close')}</DuncitButton>
          {current && !current.resolved_at ? (
            <DuncitButton variant="contained" startIcon={<TaskAltIcon />} onClick={() => setResolving([current.id])}>
              {t('crmWaGen.logs.resolve')}
            </DuncitButton>
          ) : null}
        </DialogActions>
      </Dialog>
      <ResolveLogsDialog ids={resolving} onClose={() => setResolving([])} onResolved={resolved} />
    </Stack>
  );
}

/** Errors and warnings of the WhatsApp gateway, full screen, each with what to do about it. */
export default function WaLogsDialog({ open, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onClose={onClose} fullScreen aria-labelledby="wa-logs-title">
      <Stack direction="row" sx={{ alignItems: 'center', pr: 2 }}>
        <DialogTitle id="wa-logs-title" sx={{ flex: 1 }}>
          {t('crmWaGen.logs.title')}
        </DialogTitle>
        <DuncitIconButton aria-label={t('shell.common.close')} onClick={onClose}>
          <CloseIcon />
        </DuncitIconButton>
      </Stack>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>{t('crmWaGen.logs.intro')}</DialogContentText>
        <LogsBody />
      </DialogContent>
    </Dialog>
  );
}
