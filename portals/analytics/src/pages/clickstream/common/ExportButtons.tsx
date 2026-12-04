import { Stack } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import type { ClickstreamFilterInput } from '@duncit/gql-types';
import { useClickstreamExport, type ExportFormat } from './useClickstreamExport';

const FORMATS: ReadonlyArray<{ format: ExportFormat; label: string }> = [
  { format: 'CSV', label: 'analytics.clickstream.export.csv' },
  { format: 'JSON', label: 'analytics.clickstream.export.json' },
];

/** The events matching a table's filter, downloaded as CSV or JSON. */
export default function ExportButtons({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const { start, dialog } = useClickstreamExport();
  return (
    <Stack direction="row" spacing={1}>
      {FORMATS.map((one) => (
        <DuncitButton key={one.format} size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={() => start(filter, one.format)} data-testid={`clickstream-export-${one.format.toLowerCase()}`}>
          {t(one.label)}
        </DuncitButton>
      ))}
      {dialog}
    </Stack>
  );
}
