import { Grid, List, ListItem, ListItemButton, ListItemText, Typography } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { SocialCalendarItem } from '../../publish.queries';
import { keyOf, type Planner } from '../planner';
import QualityChip from './QualityChip';

interface Props {
  title: string;
  /** Said when no post is in the list. */
  empty: string;
  posts: readonly SocialCalendarItem[];
  planner: Planner;
}

/** A short list of posts with their scores; pressing one opens its quality. */
export default function ReportPosts({ title, empty, posts, planner }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  return (
    <Grid size={{ xs: 12, md: 6 }}>
      <SectionCard title={title}>
        {posts.length === 0 ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {empty}
          </Typography>
        ) : (
          <List dense disablePadding>
            {posts.map((post) => (
              <ListItem key={keyOf(post)} disablePadding secondaryAction={<QualityChip mark={post.quality} minScore={planner.minScore} />}>
                <ListItemButton onClick={() => planner.showQuality(post)} data-testid={`planner-report-post-${post.id}`}>
                  <ListItemText
                    primary={post.text || t('marketing.planner.noText')}
                    secondary={`${formatDateTime(post.at)} · ${post.account_names.join(', ')}`}
                    slotProps={{ primary: { noWrap: true }, secondary: { noWrap: true } }}
                  />
                </ListItemButton>
              </ListItem>
            ))}
          </List>
        )}
      </SectionCard>
    </Grid>
  );
}
