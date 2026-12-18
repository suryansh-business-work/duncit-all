import { Stack, Typography } from '@mui/material';
import { formatMoney } from '@duncit/utils';
import Figure from '../../insights/Figure';
import { usePlanCopy } from '../copy';
import type { PlanUsage } from '../plans.documents';

/** AI calls cost fractions of a cent, so four places are kept. */
const dollars = (value: number) => formatMoney(value, { symbol: '$', decimals: value > 0 && value < 1 ? 4 : 2 });

/** What the AI cost Duncit: cameras cost nothing, and the owner's paid calls are listed by what they were for. */
export default function PlanAiCost({ usage }: Readonly<{ usage: PlanUsage }>) {
  const { t } = usePlanCopy();
  const { owner_ai: ai } = usage;
  return (
    <Stack spacing={1.5} sx={{ mt: 3 }} data-testid="plan-ai-cost">
      <Typography variant="h6" component="h3">
        {t('venuePlans.console.aiHeading')}
      </Typography>
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Figure label={t('venuePlans.console.cameraAi')} value={dollars(usage.camera_ai_cost_usd)} testId="plan-ai-camera" />
        <Figure strong label={t('venuePlans.console.ownerAi')} value={dollars(ai.cost_usd)} testId="plan-ai-owner" />
        <Figure label={t('venuePlans.console.aiCalls')} value={ai.calls} testId="plan-ai-calls" />
      </Stack>
      <Typography variant="body2" color="text.secondary">
        {t('venuePlans.console.cameraAiNote')} {t('venuePlans.console.ownerAiNote')}
      </Typography>
      {ai.by_area.length === 0 ? <Typography variant="body2">{t('venuePlans.console.aiNone')}</Typography> : null}
      <Stack component="ul" spacing={0.5} sx={{ listStyle: 'none', p: 0, m: 0 }}>
        {ai.by_area.map((row) => (
          <Stack key={row.area} component="li" direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
            <Typography variant="body2">
              {row.area} · {t('venuePlans.console.aiCalls')}: {row.calls}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {dollars(row.cost_usd)}
            </Typography>
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}
