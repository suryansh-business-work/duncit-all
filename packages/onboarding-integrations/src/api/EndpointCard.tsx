import { Accordion, AccordionDetails, AccordionSummary, Chip, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

import { useTranslation } from '../i18n';
import { prettyJson, scopeLabel } from '../labels';
import type { ApiEndpoint } from '../types';
import CodeBlock from '../CodeBlock';
import { ApiTestPanel } from './api-test';

const METHOD_COLOR: Readonly<Record<string, 'success' | 'primary' | 'warning' | 'error'>> = {
  GET: 'success',
  POST: 'primary',
  PATCH: 'warning',
  PUT: 'warning',
  DELETE: 'error',
};

/** One endpoint: method, path, scope, proof, parameters, examples and Test API. */
export default function EndpointCard({ endpoint }: Readonly<{ endpoint: ApiEndpoint }>) {
  const { t } = useTranslation();
  const ns = 'onboardingIntegrations.api';
  const summaryId = `endpoint-${endpoint.id}-summary`;

  return (
    <Accordion disableGutters variant="outlined" data-testid={`endpoint-${endpoint.id}`}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />} id={summaryId} aria-controls={`endpoint-${endpoint.id}-details`}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' }, minWidth: 0 }}>
          <Chip size="small" label={endpoint.method} color={METHOD_COLOR[endpoint.method] ?? 'default'} sx={{ fontWeight: 700, width: 'fit-content' }} />
          <Typography sx={{ fontFamily: 'monospace', wordBreak: 'break-all' }}>{endpoint.path}</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {endpoint.summary}
          </Typography>
        </Stack>
      </AccordionSummary>
      <AccordionDetails id={`endpoint-${endpoint.id}-details`} aria-labelledby={summaryId}>
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <Chip size="small" variant="outlined" label={`${t(`${ns}.scope`)}: ${scopeLabel(t, endpoint.scope)}`} />
            <Chip size="small" variant="outlined" label={t(endpoint.applicant_proof === 'EMAIL_CODE' ? `${ns}.proofEmail` : `${ns}.proofNone`)} />
          </Stack>
          <Typography variant="subtitle2" component="h3">
            {t(`${ns}.params`)}
          </Typography>
          {endpoint.params.length === 0 ? (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t(`${ns}.noParams`)}
            </Typography>
          ) : (
            <Table size="small" aria-label={t(`${ns}.params`)}>
              <TableHead>
                <TableRow>
                  <TableCell>{t(`${ns}.paramName`)}</TableCell>
                  <TableCell>{t(`${ns}.paramIn`)}</TableCell>
                  <TableCell>{t(`${ns}.paramType`)}</TableCell>
                  <TableCell>{t(`${ns}.paramDescription`)}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {endpoint.params.map((param) => (
                  <TableRow key={`${param.in}-${param.name}`}>
                    <TableCell sx={{ fontFamily: 'monospace' }}>
                      {param.name}
                      {param.required ? ` (${t(`${ns}.required`)})` : ''}
                    </TableCell>
                    <TableCell>{param.in}</TableCell>
                    <TableCell>{param.type}</TableCell>
                    <TableCell>{param.description}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {endpoint.request_example && (
            <div>
              <Typography variant="subtitle2" component="h3">
                {t(`${ns}.requestExample`)}
              </Typography>
              <CodeBlock text={prettyJson(endpoint.request_example)} label={t(`${ns}.requestExample`)} />
            </div>
          )}
          <div>
            <Typography variant="subtitle2" component="h3">
              {t(`${ns}.responseExample`)}
            </Typography>
            <CodeBlock text={prettyJson(endpoint.response_example)} label={t(`${ns}.responseExample`)} />
          </div>
          <ApiTestPanel endpoint={endpoint} />
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}
