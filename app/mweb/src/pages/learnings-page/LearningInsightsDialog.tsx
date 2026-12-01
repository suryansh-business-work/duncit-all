import { Grid, Typography } from '@mui/material';
import { tutorialInsightFigures } from '@duncit/utils';
import ResponsiveDialog from '../../components/ResponsiveDialog';
import { useTranslation } from '../../i18n/useTranslation';
import type { LearningCard } from './queries';

interface Props {
  card: LearningCard | null;
  onClose: () => void;
}

/** One video's numbers. Native twin: TutorialInsightsSheet. */
export default function LearningInsightsDialog({ card, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <ResponsiveDialog testId="learning-insights" open={card !== null} onClose={onClose} title={t('mweb.tutorials.insightsTitle')} maxWidth="xs">
      {card && (
        <>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
            {card.title}
          </Typography>
          <Grid container spacing={1.5} component="dl" sx={{ m: 0 }}>
            {tutorialInsightFigures(card).map((figure) => (
              <Grid key={figure.key} size={{ xs: 4 }} sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover', textAlign: 'center', display: 'flex', flexDirection: 'column-reverse' }} data-testid={`learning-insight-${figure.key}`}>
                <Typography component="dt" variant="caption" sx={{ color: 'text.secondary' }}>
                  {t(figure.labelKey)}
                </Typography>
                <Typography component="dd" variant="h6" sx={{ m: 0 }}>
                  {figure.value}
                </Typography>
              </Grid>
            ))}
          </Grid>
        </>
      )}
    </ResponsiveDialog>
  );
}
