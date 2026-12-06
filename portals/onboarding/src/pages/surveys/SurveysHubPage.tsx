import { useNavigate } from 'react-router';
import { Box, Card, CardActionArea, Stack, Typography } from '@mui/material';
import AssignmentIcon from '@mui/icons-material/Assignment';
import { surveyKinds, type SurveyKindMeta } from './surveyKinds';
import { useTranslation } from '@duncit/app-settings';

interface CardProps {
  meta: SurveyKindMeta;
  onOpen: (slug: string) => void;
}

/** One "Survey For" audience card. Hoisted to module scope (S6478). */
function SurveyKindCard({ meta, onOpen }: Readonly<CardProps>) {
  const { slug, title, subtitle, Icon } = meta;
  return (
    <Card variant="outlined" sx={{ height: '100%' }} data-testid={`survey-kind-card-${slug}`}>
      <CardActionArea onClick={() => onOpen(slug)} sx={{ p: 2.5, height: '100%' }}>
        <Stack spacing={1.5} sx={{
          alignItems: "flex-start"
        }}>
          <Box
            sx={{
              display: 'grid',
              placeItems: 'center',
              width: 48,
              height: 48,
              borderRadius: 2,
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
            }}
          >
            <Icon />
          </Box>
          <Box>
            <Typography variant="h6" sx={{
              fontWeight: 800
            }}>{title}</Typography>
            <Typography variant="body2" sx={{
              color: "text.secondary"
            }}>{subtitle}</Typography>
          </Box>
        </Stack>
      </CardActionArea>
    </Card>
  );
}

/** Surveys landing: pick who a survey is for, then manage that kind's surveys. */
export default function SurveysHubPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const openKind = (slug: string) => navigate(`/surveys/kind/${slug}`);

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" spacing={1} sx={{
        alignItems: "center"
      }}>
        <AssignmentIcon color="primary" />
        <Box>
          <Typography variant="h5" component="h1" sx={{
            fontWeight: 800
          }}>{t('shell.nav.surveys')}</Typography>
          <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>
            Choose who a survey is for. Each type has its own category-specific surveys and a kind-level default.
          </Typography>
        </Box>
      </Stack>

      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(3, 1fr)', xl: 'repeat(5, 1fr)' },
        }}
      >
        {surveyKinds(t).map((meta) => (
          <SurveyKindCard key={meta.kind} meta={meta} onOpen={openKind} />
        ))}
      </Box>
    </Stack>
  );
}
