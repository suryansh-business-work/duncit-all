import { useQuery } from '@apollo/client/react';
import { List, ListItem, ListItemButton, ListItemText } from '@mui/material';
import { EmptyState } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { SOCIAL_REEL, SOCIAL_REELS, type ReelChoice, type ReelSource } from '../../queries';
import { postFromReel } from '../post-sources';
import SourceDialog, { type SourceProps } from './SourceDialog';
import { useMakePost } from './useMakePost';

/** The reels of Reel Studio. */
export default function ReelDialog({ channel, onClose, onPick }: Readonly<SourceProps>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { data, loading, error } = useQuery<{ reelProjects: ReelChoice[] }>(SOCIAL_REELS, { fetchPolicy: 'cache-and-network' });
  const made = useMakePost(onPick);
  const reels = data?.reelProjects ?? [];

  const use = (id: string) =>
    made.make(async (client) => {
      const answer = await client.query<{ reelProject: ReelSource | null }>({ query: SOCIAL_REEL, variables: { id }, fetchPolicy: 'no-cache' });
      const reel = answer.data?.reelProject;
      return reel ? postFromReel(channel, reel) : null;
    });

  return (
    <SourceDialog
      title={t('marketing.campaigns.social.source.pickReel')}
      text={t('marketing.campaigns.social.source.reelText')}
      busy={made.busy || (loading && !data)}
      error={made.error ?? (error && !data ? parseApiError(error) : null)}
      onClose={onClose}
    >
      {data && reels.length === 0 && <EmptyState compact title={t('marketing.campaigns.social.source.noReels')} />}
      <List dense aria-label={t('marketing.campaigns.social.source.reels')}>
        {reels.map((reel) => (
          <ListItem key={reel.id} disablePadding>
            <ListItemButton disabled={made.busy} onClick={() => use(reel.id)}>
              <ListItemText primary={reel.name} secondary={reel.updated_at && formatDateTime(reel.updated_at)} />
            </ListItemButton>
          </ListItem>
        ))}
      </List>
    </SourceDialog>
  );
}
