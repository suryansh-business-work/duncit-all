import { useRef, type ChangeEvent } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifyError } from '@duncit/dialogs';
import { SectionCard } from '@duncit/ui';
import { downloadTextFile } from '@duncit/utils';
import { fileStamp } from '../common/format';
import { reportFailure } from '../common/notify';
import { useReasonPrompt } from '../common/useReasonPrompt';
import { EXPORT_CLICKSTREAM_CONFIG, IMPORT_CLICKSTREAM_CONFIG, RESET_CLICKSTREAM_CONFIG } from './queries';
import { useConfigChange } from './useConfigChange';
import { run } from '../common/run';

/** The largest configuration file read in the browser. */
export const MAX_IMPORT_BYTES = 1024 * 1024;

/** Whether a file's text is a JSON object (the server validates every field again). */
export function isConfigJson(text: string): boolean {
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

/** Import / Export: the configuration as a JSON file (rules naming one person left out), loading one back, and the defaults. */
export default function ImportExportTab({ canManage }: Readonly<{ canManage: boolean }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fileInput = useRef<HTMLInputElement | null>(null);
  const { ask, dialog } = useReasonPrompt();
  const importConfig = useConfigChange(IMPORT_CLICKSTREAM_CONFIG, 'importClickstreamConfig');
  const reset = useConfigChange(RESET_CLICKSTREAM_CONFIG, 'resetClickstreamConfig');

  const exportFile = async () => {
    try {
      const { data } = await client.query({ query: EXPORT_CLICKSTREAM_CONFIG, fetchPolicy: 'network-only' });
      if (data) downloadTextFile(data.exportClickstreamConfig, `clickstream-config-${fileStamp()}.json`, 'application/json');
    } catch (error) {
      reportFailure(t)(error);
    }
  };
  const pickFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      notifyError(t('analytics.clickstream.importExport.tooLarge'));
      return;
    }
    const text = await file.text();
    if (!isConfigJson(text)) {
      notifyError(t('analytics.clickstream.importExport.invalid'));
      return;
    }
    ask({
      title: t('analytics.clickstream.importExport.importTitle', { vars: { name: file.name } }),
      description: t('analytics.clickstream.importExport.importBody'),
      confirmLabel: t('analytics.clickstream.importExport.import'),
      onReason: (reason) => importConfig.run({ input: { config_json: text, reason } }),
    });
  };
  const askReset = () =>
    ask({
      title: t('analytics.clickstream.importExport.resetTitle'),
      description: t('analytics.clickstream.importExport.resetBody'),
      confirmLabel: t('analytics.clickstream.importExport.reset'),
      onReason: (reason) => reset.run({ reason }),
    });

  return (
    <Stack spacing={2} data-testid="clickstream-import-export">
      <SectionCard title={t('analytics.clickstream.importExport.exportTitle')} subtitle={t('analytics.clickstream.importExport.exportBody')}>
        <DuncitButton variant="outlined" startIcon={<DownloadIcon />} onClick={() => run(exportFile(), 'ImportExportTab')} data-testid="clickstream-config-export">
          {t('analytics.clickstream.importExport.export')}
        </DuncitButton>
      </SectionCard>
      {canManage ? (
        <>
          <SectionCard title={t('analytics.clickstream.importExport.importTitleCard')} subtitle={t('analytics.clickstream.importExport.importBody')}>
            <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(event) => run(pickFile(event), 'ImportExportTab')} data-testid="clickstream-config-file" aria-label={t('analytics.clickstream.importExport.import')} />
            <DuncitButton variant="outlined" startIcon={<UploadFileIcon />} onClick={() => fileInput.current?.click()} data-testid="clickstream-config-import">
              {t('analytics.clickstream.importExport.import')}
            </DuncitButton>
          </SectionCard>
          <SectionCard title={t('analytics.clickstream.importExport.resetTitle')} subtitle={t('analytics.clickstream.importExport.resetBody')}>
            <DuncitButton color="error" variant="outlined" startIcon={<RestartAltIcon />} onClick={askReset} data-testid="clickstream-config-reset">
              {t('analytics.clickstream.importExport.reset')}
            </DuncitButton>
          </SectionCard>
        </>
      ) : (
        <Alert severity="info">{t('analytics.clickstream.state.readOnly')}</Alert>
      )}
      {dialog}
    </Stack>
  );
}
