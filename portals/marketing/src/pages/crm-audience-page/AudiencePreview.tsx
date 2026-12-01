import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Paper, Stack, Typography } from '@mui/material';
import { useDebouncedValue } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import CountsPanel from './CountsPanel';
import LeadTable from './LeadTable';
import { crmAudienceSchema, toDefinition, type CrmAudienceValues } from './crm-audience-form';
import { CRM_AUDIENCE_PREVIEW, CRM_AUDIENCE_PREVIEW_TABLE } from './queries';
import type { CrmAudienceCounts, CrmAudienceField } from './types';

/** How long the marketer has to stop changing a filter before it is asked. */
const SETTLE_MS = 500;

interface Props {
  values: CrmAudienceValues;
  fields: ReadonlyMap<string, CrmAudienceField>;
}

/** Who the filters match, as they are chosen. Half-finished filters are said, never guessed at. */
export default function AudiencePreview({ values, fields }: Readonly<Props>) {
  const { t } = useTranslation();
  // The text of the definition: RHF hands over a new object on every keystroke.
  const settled = useDebouncedValue(JSON.stringify(values), SETTLE_MS);
  const definition = useMemo(() => {
    const parsed = crmAudienceSchema(t, fields).safeParse(JSON.parse(settled));
    return parsed.success ? toDefinition(parsed.data) : null;
  }, [t, fields, settled]);

  const { data, previousData, loading, error } = useQuery<{ crmAudiencePreview: CrmAudienceCounts }>(CRM_AUDIENCE_PREVIEW, {
    variables: { definition },
    skip: !definition,
    fetchPolicy: 'cache-and-network',
  });

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
      <Stack spacing={1.5}>
        <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
          {t('marketing.crmAudience.preview')}
        </Typography>
        {error && <Alert severity="error">{parseApiError(error, t('marketing.crmAudience.previewFailed'))}</Alert>}
        <CountsPanel
          counts={(data ?? previousData)?.crmAudiencePreview ?? null}
          loading={loading}
          message={definition ? undefined : t('marketing.crmAudience.previewInvalid')}
        />
        {definition && <LeadTable query={CRM_AUDIENCE_PREVIEW_TABLE} root="crmAudiencePreviewTable" variables={{ definition }} version={settled} />}
      </Stack>
    </Paper>
  );
}
