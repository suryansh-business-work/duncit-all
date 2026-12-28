import { useNavigate } from 'react-router';
import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import { podOrderingSections } from '@duncit/utils';
import PageHeader from '../../components/PageHeader';
import { useTranslation } from '../../i18n/useTranslation';

/** What decides the order of pods, clubs and Pod Shop products. Public. RN twin: PodOrderingScreen. */
export default function PodOrderingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Stack data-testid="pod-ordering-page" spacing={2} sx={{ maxWidth: 720, mx: 'auto', pb: 4 }}>
      <PageHeader testId="pod-ordering-header" title={t('mweb.podOrdering.title')} onBack={() => navigate(-1)} />
      <Typography variant="body1" sx={{ color: 'text.secondary' }}>
        {t('mweb.podOrdering.intro')}
      </Typography>
      {podOrderingSections(t).map((section) => (
        <Card key={section.key} data-testid={`pod-ordering-${section.key}`}>
          <CardContent>
            <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 600 }}>
              {section.title}
            </Typography>
            <Box component="ol" sx={{ m: 0, mt: 1, pl: 2.5 }}>
              {section.points.map((point) => (
                <Typography key={point} component="li" variant="body2" sx={{ mb: 0.5 }}>
                  {point}
                </Typography>
              ))}
            </Box>
          </CardContent>
        </Card>
      ))}
    </Stack>
  );
}
