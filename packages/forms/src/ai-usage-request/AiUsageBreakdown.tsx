import { Card, CardContent, Stack, Typography } from '@mui/material';
import { aiTopLines, aiUsageLineText, type AiLimitsTranslate, type AiUsageLine, type MyAiUsageView } from '@duncit/utils';

function Lines({ title, lines, t }: Readonly<{ title: string; lines: readonly AiUsageLine[]; t: AiLimitsTranslate }>) {
  if (lines.length === 0) return null;
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="subtitle1" component="h2" sx={{ pb: 1 }}>
          {title}
        </Typography>
        <Stack component="ul" spacing={1} sx={{ m: 0, p: 0, listStyle: 'none' }}>
          {lines.map((line) => (
            <Stack component="li" key={line.key} direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
              <Typography variant="body2">{line.name}</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'right' }}>
                {aiUsageLineText(line, t)}
              </Typography>
            </Stack>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

/** What the usage went on: features, apps and devices, the biggest few of each. */
export default function AiUsageBreakdown({ t, usage }: Readonly<{ t: AiLimitsTranslate; usage: MyAiUsageView }>) {
  const features = aiTopLines(usage.by_feature);
  if (features.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="ai-usage-empty">
        {t('aiLimits.page.empty')}
      </Typography>
    );
  }
  return (
    <Stack spacing={2} data-testid="ai-usage-breakdown">
      <Lines title={t('aiLimits.page.byFeature')} lines={features} t={t} />
      <Lines title={t('aiLimits.page.byApp')} lines={aiTopLines(usage.by_app)} t={t} />
      <Lines title={t('aiLimits.page.byDevice')} lines={aiTopLines(usage.by_device)} t={t} />
    </Stack>
  );
}
