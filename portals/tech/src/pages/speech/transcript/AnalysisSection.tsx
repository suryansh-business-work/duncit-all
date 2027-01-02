import type { ReactNode } from 'react';
import { Alert, Box, Card, CardContent, LinearProgress, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import Grid from '@mui/material/Grid';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import type { AnalysisView } from '../queries';
import { playTime, type Translate } from '../shared';

interface Props {
  analysis: AnalysisView | null;
  busy: boolean;
  onAnalyse: () => void;
}

function Block({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <Box>
      <Typography variant="subtitle2" component="h3">
        {title}
      </Typography>
      {children}
    </Box>
  );
}

function Points({ title, items }: Readonly<{ title: string; items: readonly string[] }>) {
  if (items.length === 0) return null;
  return (
    <Block title={title}>
      <List dense disablePadding>
        {items.map((item) => (
          <ListItem key={item} disableGutters>
            <ListItemText primary={item} />
          </ListItem>
        ))}
      </List>
    </Block>
  );
}

const at = (ms: number | null | undefined): string => (ms == null ? '' : `${playTime(ms)} `);

function Suggestions({ analysis }: Readonly<{ analysis: AnalysisView }>) {
  const { t } = useTranslation();
  if (analysis.suggestions.length === 0) return null;
  return (
    <Block title={t('speech.analysis.suggestions')}>
      <List dense disablePadding>
        {analysis.suggestions.map((row) => (
          <ListItem key={`${row.at_ms}-${row.original}`} disableGutters>
            <ListItemText
              primary={`${at(row.at_ms)}${row.issue} (${row.severity}, ${row.confidence}%)`}
              secondary={
                <>
                  {t('speech.analysis.said', { vars: { text: row.original } })}
                  <br />
                  {t('speech.analysis.better', { vars: { text: row.improved } })}
                  <br />
                  {row.explanation}
                </>
              }
            />
          </ListItem>
        ))}
      </List>
    </Block>
  );
}

function unavailableText(reason: string, t: Translate): string {
  return reason === 'NEEDS_SPEAKERS' ? t('speech.analysis.needsSpeakers') : t('speech.analysis.noEvidence');
}

function Criteria({ analysis }: Readonly<{ analysis: AnalysisView }>) {
  const { t } = useTranslation();
  return (
    <Block title={t('speech.analysis.criteria')}>
      <Grid container spacing={1.5} sx={{ mt: 0.5 }}>
        {analysis.criteria.map((row) => {
          const value = row.override ?? row.score;
          return (
            <Grid key={row.key} size={{ xs: 12, md: 6 }}>
              <Typography variant="body2">
                {row.label}, {t('speech.analysis.weight', { vars: { weight: row.weight } })}
              </Typography>
              {value == null ? (
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {unavailableText(row.unavailable, t)}
                </Typography>
              ) : (
                <>
                  <LinearProgress variant="determinate" value={value} aria-label={row.label} />
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {value} {row.reason}
                  </Typography>
                </>
              )}
            </Grid>
          );
        })}
      </Grid>
    </Block>
  );
}

function Measured({ metrics }: Readonly<{ metrics: NonNullable<AnalysisView['metrics']> }>) {
  const { t } = useTranslation();
  const counts = (rows: readonly { text: string; count: number }[]) => rows.map((row) => `${row.text} (${row.count})`).join(', ');
  const lines = [
    [t('speech.analysis.speech'), playTime(metrics.speech_ms)],
    [t('speech.analysis.silence'), playTime(metrics.silence_ms)],
    [t('speech.analysis.pace'), metrics.words_per_minute == null ? t('speech.unknown') : String(metrics.words_per_minute)],
    [t('speech.analysis.pauses'), String(metrics.long_pauses.length)],
    [t('speech.analysis.fillers'), counts(metrics.filler_words)],
    [t('speech.analysis.repeated'), counts(metrics.repeated_phrases)],
    [t('speech.analysis.interruptions'), metrics.interruptions == null ? t('speech.analysis.unavailable') : String(metrics.interruptions)],
  ].filter(([, value]) => value);
  return (
    <Block title={t('speech.analysis.metrics')}>
      {lines.map(([label, value]) => (
        <Typography key={label} variant="body2">
          {label}: {value}
        </Typography>
      ))}
    </Block>
  );
}

function Reading({ analysis }: Readonly<{ analysis: AnalysisView }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      {analysis.outdated ? <Alert severity="warning">{t('speech.analysis.outdated')}</Alert> : null}
      <Typography variant="h6" component="p">
        {analysis.score == null ? t('speech.analysis.noScore') : t('speech.analysis.score', { vars: { score: analysis.score } })}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('speech.analysis.coverage', { vars: { percent: analysis.coverage } })}. {t('speech.analysis.note')}
      </Typography>
      <Block title={t('speech.analysis.summary')}>
        <Typography variant="body2">{analysis.summary}</Typography>
      </Block>
      <Points title={t('speech.analysis.outcome')} items={analysis.outcome ? [analysis.outcome] : []} />
      <Points title={t('speech.analysis.keyPoints')} items={analysis.key_points} />
      <Points title={t('speech.analysis.actions')} items={analysis.action_items.map((row) => `${at(row.at_ms)}${[row.text, row.owner, row.due].filter(Boolean).join(', ')}`)} />
      <Points title={t('speech.analysis.questions')} items={analysis.questions.map((row) => `${at(row.at_ms)}${row.question} ${row.answer}`)} />
      <Points title={t('speech.analysis.unresolved')} items={analysis.unresolved_questions} />
      <Points title={t('speech.analysis.requirements')} items={analysis.requirements} />
      <Points title={t('speech.analysis.objections')} items={analysis.objections} />
      <Points title={t('speech.analysis.commitments')} items={analysis.commitments} />
      <Points title={t('speech.analysis.next')} items={analysis.next_communication ? [analysis.next_communication] : []} />
      <Suggestions analysis={analysis} />
      <Criteria analysis={analysis} />
    </Stack>
  );
}

/** What was read from a conversation, and what was measured. */
export default function AnalysisSection({ analysis, busy, onAnalyse }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Card variant="outlined">
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="h6" component="h2">
              {t('speech.analysis.title')}
            </Typography>
            <DuncitButton variant="outlined" loading={busy} onClick={onAnalyse}>
              {analysis ? t('speech.analysis.rerun') : t('speech.analysis.run')}
            </DuncitButton>
          </Stack>
          {analysis?.status === 'FAILED' ? <Alert severity="error">{t('speech.analysis.failed', { vars: { reason: analysis.error } })}</Alert> : null}
          {analysis?.status === 'READY' ? <Reading analysis={analysis} /> : null}
          {analysis?.metrics ? <Measured metrics={analysis.metrics} /> : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
