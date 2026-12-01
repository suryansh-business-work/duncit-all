import { useLazyQuery } from '@apollo/client/react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Chip, Stack, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useTranslation } from '@duncit/shell';
import { AskDuncitPromptPreviewForm, type AskDuncitPromptPreviewValues } from '../../../forms/ask-duncit-prompt-preview';
import { ASK_DUNCIT_PROMPT_PREVIEW } from '../shared/accessQueries';
import type { PromptSection } from '../shared/accessTypes';
import { fromKey, sourceKey } from '../shared/labels';

/** Roughly how many characters one token is, for an estimate. */
const CHARS_PER_TOKEN = 4;

function Section({ section }: Readonly<{ section: PromptSection }>) {
  const { t } = useTranslation();
  return (
    <Accordion disableGutters variant="outlined">
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', gap: 1, opacity: section.enabled ? 1 : 0.7 }}>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            {t(sourceKey(section.key))}
          </Typography>
          <Chip size="small" variant="outlined" label={t(fromKey(section.source))} />
          <Chip size="small" color={section.enabled ? 'success' : 'default'} label={section.enabled ? t('ai.askDuncit.turn.chars', { vars: { count: section.chars } }) : t('ai.askDuncit.context.previewOff')} />
        </Stack>
      </AccordionSummary>
      <AccordionDetails>
        <Box component="pre" sx={{ m: 0, typography: 'body2', fontFamily: 'monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 420, overflow: 'auto' }}>
          {section.content || t('ai.askDuncit.context.previewEmpty')}
        </Box>
      </AccordionDetails>
    </Accordion>
  );
}

/** The whole prompt a role would get for a question, source by source. */
export default function PromptPreview() {
  const { t } = useTranslation();
  const [load, { data, loading, error }] = useLazyQuery<{ askDuncitPromptPreview: PromptSection[] }>(ASK_DUNCIT_PROMPT_PREVIEW, { fetchPolicy: 'network-only' });
  const sections = data?.askDuncitPromptPreview ?? [];
  const total = sections.filter((section) => section.enabled).reduce((sum, section) => sum + section.chars, 0);

  const onSubmit = async ({ role, question, entity_type }: AskDuncitPromptPreviewValues) => {
    // A failure is shown from the query's own state below.
    await load({ variables: { role, question, entityType: entity_type } }).catch(() => undefined);
  };

  return (
    <Stack sx={{ gap: 2 }}>
      <Alert severity="info">{t('ai.askDuncit.context.previewHint')}</Alert>
      <AskDuncitPromptPreviewForm loading={loading} onSubmit={onSubmit} />
      {error && <Alert severity="error">{t('ai.askDuncit.loadFailed')}</Alert>}
      {sections.length > 0 && (
        <>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('ai.askDuncit.context.previewTotal', { vars: { count: total, tokens: Math.round(total / CHARS_PER_TOKEN) } })}
          </Typography>
          <Box>
            {sections.map((section) => (
              <Section key={section.key} section={section} />
            ))}
          </Box>
        </>
      )}
    </Stack>
  );
}
