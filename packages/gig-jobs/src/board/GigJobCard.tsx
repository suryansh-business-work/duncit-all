import { Box, Card, CardActionArea, CardContent, Chip, Stack, Typography } from '@mui/material';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import EventOutlinedIcon from '@mui/icons-material/EventOutlined';
import { useTranslation } from '@duncit/app-settings';
import { formatDay } from '@duncit/datetime';
import {
  gigBudgetText,
  gigEventTypeKey,
  gigJobPath,
  gigPlaceText,
  gigPosterRoleKey,
  gigRolesText,
  gigStatusKey,
  type GigJobRow,
} from '@duncit/utils';
import GigIconTile from '../GigIconTile';
import { gigCategoryIcon } from '../gigIcons';
import { useGigSurface } from '../GigSurfaceProvider';

/** One gig on the board or in My posts — the whole card opens the gig. */
export default function GigJobCard({ job }: Readonly<{ job: GigJobRow }>) {
  const { t } = useTranslation();
  const { go } = useGigSurface();
  const budget = gigBudgetText(job.budget) ?? t('gigJobs.card.budgetOpen');
  const date = job.event_date ? formatDay(job.event_date.slice(0, 10)) : t('gigJobs.card.noDate');

  return (
    <Card elevation={0} sx={{ borderRadius: 3 }} data-testid={`gig-card-${job.id}`}>
      <CardActionArea onClick={() => go(gigJobPath(job.id))}>
        <CardContent>
          <Stack spacing={1.5}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
              <GigIconTile icon={gigCategoryIcon(job.category_title)} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700, lineHeight: 1.4 }}>
                  {job.title}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {t('gigJobs.card.postedBy', { vars: { name: job.poster_name, role: t(gigPosterRoleKey(job.poster_role)) } })}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {t(gigEventTypeKey(job.event_type))} · {job.category_title}
                </Typography>
              </Box>
              <Stack spacing={0.5} sx={{ alignItems: 'flex-end' }}>
                {job.status !== 'OPEN' && <Chip size="small" label={t(gigStatusKey(job.status))} />}
                {job.is_mine && <Chip size="small" color="secondary" label={t('gigJobs.card.mine')} />}
                {job.viewer_interested && <Chip size="small" color="success" label={t('gigJobs.card.shared')} />}
              </Stack>
            </Stack>
            <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap', rowGap: 0.5, color: 'text.secondary' }}>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                <EventOutlinedIcon fontSize="small" aria-hidden />
                <Typography variant="body2">{date}</Typography>
              </Stack>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                <PlaceOutlinedIcon fontSize="small" aria-hidden />
                <Typography variant="body2">{gigPlaceText(job)}</Typography>
              </Stack>
            </Stack>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', flexWrap: 'wrap', rowGap: 0.5 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                {budget}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap sx={{ flex: 1, minWidth: 0 }}>
                {gigRolesText(job.roles)}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {t('gigJobs.card.openings', { count: job.openings })} · {t('gigJobs.card.interested', { count: job.interest_count })}
              </Typography>
            </Stack>
          </Stack>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}
