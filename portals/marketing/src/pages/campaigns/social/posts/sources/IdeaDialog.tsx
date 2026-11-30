import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { List, ListItem, ListItemButton, ListItemText } from '@mui/material';
import { EmptyState } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { SOCIAL_IDEAS, type SocialIdea } from '../../../../social-accounts-page/publish.queries';
import { postFromIdea } from '../post-sources';
import SourceDialog, { type SourceProps } from './SourceDialog';

const CAPTION = { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } as const;

/** The ideas nobody has used yet, the ones written for this network first. */
export default function IdeaDialog({ channel, onClose, onPick }: Readonly<SourceProps>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ socialIdeas: SocialIdea[] }>(SOCIAL_IDEAS, { variables: { status: 'NEW' }, fetchPolicy: 'cache-and-network' });
  const ideas = useMemo(() => {
    const suits = ({ platforms }: SocialIdea) => Number(platforms.includes(channel));
    return [...(data?.socialIdeas ?? [])].sort((a, b) => suits(b) - suits(a));
  }, [channel, data]);

  return (
    <SourceDialog
      title={t('marketing.campaigns.social.source.pickIdea')}
      text={t('marketing.campaigns.social.source.ideaText')}
      busy={loading && !data}
      error={error && !data ? parseApiError(error) : null}
      onClose={onClose}
    >
      {data && ideas.length === 0 && <EmptyState compact title={t('marketing.campaigns.social.source.noIdeas')} body={t('marketing.campaigns.social.source.noIdeasBody')} />}
      <List dense aria-label={t('marketing.social.tabIdeas')}>
        {ideas.map((idea) => (
          <ListItem key={idea.id} disablePadding>
            <ListItemButton onClick={() => onPick(postFromIdea(idea))}>
              <ListItemText primary={idea.title} secondary={idea.caption} slotProps={{ secondary: { sx: CAPTION } }} />
            </ListItemButton>
          </ListItem>
        ))}
      </List>
    </SourceDialog>
  );
}
