import { Alert, AlertTitle, Box, Stack } from '@mui/material';
import { CRM_DIAGNOSTIC_KEY, crmSplitDiagnostics } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import { keyOr } from '../lead-quality/qualityLabels';

interface Diagnostic {
  code: string;
  message: string;
}

/**
 * Why the last external verification could not settle something. API
 * trouble (rate limit, expired token, missing permission, Meta outage) is
 * shown apart and says outright that it is not about the lead; what it noticed
 * about the evidence (conflicts, an unreadable profile) follows.
 */
export default function QualityDiagnostics({ diagnostics }: Readonly<{ diagnostics: readonly Diagnostic[] }>) {
  const { t } = useTranslation();
  const { api, evidence } = crmSplitDiagnostics(diagnostics);
  if (api.length === 0 && evidence.length === 0) return null;
  const list = (rows: readonly Diagnostic[]) => (
    <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
      {rows.map((row) => (
        <li key={row.code}>
          <strong>{t(keyOr(CRM_DIAGNOSTIC_KEY, row.code, 'crm.leadQualityTab.diagApiRestricted'))}</strong> — {row.message}
        </li>
      ))}
    </Box>
  );
  return (
    <Stack spacing={1} sx={{ mt: 2 }}>
      {api.length > 0 && (
        <Alert severity="info" data-testid="lead-quality-diagnostics-api">
          <AlertTitle>{t('crm.leadQualityTab.diagApiTitle')}</AlertTitle>
          {list(api)}
        </Alert>
      )}
      {evidence.length > 0 && (
        <Alert severity="warning" data-testid="lead-quality-diagnostics-evidence">
          <AlertTitle>{t('crm.leadQualityTab.diagEvidenceTitle')}</AlertTitle>
          {list(evidence)}
        </Alert>
      )}
    </Stack>
  );
}
