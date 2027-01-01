import { useQuery } from '@apollo/client/react';
import { Alert, Avatar, Box, Card, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { GigInterest } from '@duncit/utils';
import ContactSharingNotice from '../ContactSharingNotice';
import { GIG_JOB_INTERESTS } from '../documents';
import GigContactActions from './GigContactActions';

function InterestCard({ row }: Readonly<{ row: GigInterest }>) {
  const { t } = useTranslation();
  const { contact } = row;
  return (
    <Card elevation={0} sx={{ borderRadius: 3 }} data-testid="gig-interest">
      <CardContent>
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Avatar aria-hidden sx={{ bgcolor: 'primary.main', color: 'primary.contrastText' }}>
              {row.freelancer_name.charAt(0).toUpperCase()}
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
                {row.freelancer_name}
              </Typography>
              {row.skills.length > 0 && (
                <Typography variant="body2" color="text.secondary" aria-label={t('gigJobs.interests.skills')}>
                  {row.skills.join(', ')}
                </Typography>
              )}
            </Box>
          </Stack>
          {row.message && (
            <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
              {row.message}
            </Typography>
          )}
          <Typography variant="caption" color="text.secondary">
            {[contact.name, contact.phone, contact.email].filter(Boolean).join(' · ')}
          </Typography>
          <GigContactActions contact={contact} />
        </Stack>
      </CardContent>
    </Card>
  );
}

/** The poster's view of who said they are interested, each with their contact. */
export default function GigInterestsList({ jobId }: Readonly<{ jobId: string }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(GIG_JOB_INTERESTS, {
    variables: { job_id: jobId },
    fetchPolicy: 'cache-and-network',
  });
  const rows = data?.gigJobInterests ?? [];

  return (
    <Stack spacing={1.5} component="section" aria-labelledby="gig-interests-title" data-testid="gig-interests">
      <Typography id="gig-interests-title" variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
        {rows.length > 0 ? t('gigJobs.interests.count', { count: rows.length }) : t('gigJobs.interests.title')}
      </Typography>
      {error && !data && <Alert severity="error">{t('gigJobs.interests.loadFailed')}</Alert>}
      {loading && !data && <Skeleton variant="rounded" height={120} />}
      {data && rows.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          {t('gigJobs.interests.empty')}
        </Typography>
      )}
      {rows.map((row) => (
        <InterestCard key={row.id} row={row} />
      ))}
      {rows.length > 0 && <ContactSharingNotice />}
    </Stack>
  );
}
