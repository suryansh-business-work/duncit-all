import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Chip,
  Stack,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { formatDateTime } from '../../server/format';
import type { CloneConnection } from '../queries';
import DataCloneConnectionForm from './data-clone-connection.form';
import type { DataCloneConnectionValues } from './data-clone-connection.types';

interface Props {
  /** Localised in the parent: a key is never composed from the role. */
  label: string;
  connection: CloneConnection;
  busy: boolean;
  onSubmit: (values: DataCloneConnectionValues) => void;
  onTest: () => void;
}

/**
 * One end of the clone. The summary is the answer an operator came for —
 * connected or not — and the body is how they change it.
 */
export default function ConnectionAccordion({
  label,
  connection,
  busy,
  onSubmit,
  onTest,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const statusLabel = connection.connected
    ? t('tech.dataClone.connected')
    : t('tech.dataClone.notConnected');

  const checkedLine = connection.lastTestedAt
    ? t('tech.dataClone.lastChecked', {
        vars: {
          when: formatDateTime(connection.lastTestedAt),
          count: connection.collectionCount,
        },
      })
    : t('tech.dataClone.neverChecked');

  return (
    <Accordion defaultExpanded={!connection.connected} disableGutters>
      {/* The summary centres its content, so content that cannot shrink is clipped on both sides. */}
      <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ '& .MuiAccordionSummary-content': { minWidth: 0 } }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1}
          sx={{
            alignItems: { xs: 'flex-start', sm: 'center' },
            flex: 1,
            minWidth: 0
          }}>
          <Typography sx={{ fontWeight: 700, flexGrow: { sm: 1 }, minWidth: 0 }}>
            {label}
          </Typography>
          <Chip
            size="small"
            color={connection.connected ? 'success' : 'default'}
            variant={connection.connected ? 'filled' : 'outlined'}
            label={statusLabel}
          />
        </Stack>
      </AccordionSummary>
      <AccordionDetails>
        <Stack spacing={2}>
          {connection.database && (
            <Typography variant="caption" sx={{
              color: "text.secondary"
            }}>
              {checkedLine}
            </Typography>
          )}
          {connection.lastTestError && <Alert severity="error">{connection.lastTestError}</Alert>}
          <DataCloneConnectionForm connection={connection} busy={busy} onSubmit={onSubmit} />
          {connection.hasUri && (
            <Stack direction="row" sx={{
              justifyContent: "flex-start"
            }}>
              <DuncitButton size="small" startIcon={<RefreshIcon />} onClick={onTest} disabled={busy}>
                {t('tech.dataClone.retest')}
              </DuncitButton>
            </Stack>
          )}
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}
