import { useState } from 'react';
import { Alert, Box, FormHelperText, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EventIcon from '@mui/icons-material/Event';
import LightbulbOutlinedIcon from '@mui/icons-material/LightbulbOutlined';
import MovieOutlinedIcon from '@mui/icons-material/MovieOutlined';
import { DuncitButton } from '@duncit/buttons';
import { EmptyState, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { SocialChannel } from '../../channels';
import { POSTS_MAX } from '../social-campaign-form/social-campaign.types';
import PostCard from './PostCard';
import PostDialog from './PostDialog';
import { newPost, type CampaignPostValues } from './post-values';
import IdeaDialog from './sources/IdeaDialog';
import PodDialog from './sources/PodDialog';
import ReelDialog from './sources/ReelDialog';
import { ADD_POST_ID, usePostList } from './usePostList';

interface Props {
  channel: SocialChannel;
  value: CampaignPostValues[];
  onChange: (posts: CampaignPostValues[]) => void;
  error?: string;
}

/** What is open over the list: a post to write, or where to start one from. */
type Opened = { is: 'POST'; post: CampaignPostValues } | { is: 'IDEA' | 'REEL' | 'POD' } | null;

const SOURCES = { IDEA: IdeaDialog, REEL: ReelDialog, POD: PodDialog } as const;

/** A campaign's posts in the order they were planned, each written as the composer writes one, or started from an idea, a reel or a pod. */
export default function PostsStep({ channel, value, onChange, error }: Readonly<Props>) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState<Opened>(null);
  const { said, keep, duplicate, move, remove } = usePostList(value, onChange);
  const full = value.length >= POSTS_MAX;
  const close = () => setOpened(null);
  const open = (post: CampaignPostValues) => setOpened({ is: 'POST', post });

  const place = opened?.is === 'POST' ? value.findIndex(({ key }) => key === opened.post.key) : -1;
  const Source = opened && opened.is !== 'POST' ? SOURCES[opened.is] : null;

  return (
    <SectionCard title={t('marketing.social.tabPosts')} subtitle={t('marketing.campaigns.social.posts.text', { vars: { max: POSTS_MAX } })}>
      <Stack spacing={2}>
        <Alert severity="info" role="note">
          {t('marketing.campaigns.social.posts.tracked')}
        </Alert>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <DuncitButton id={ADD_POST_ID} variant="contained" startIcon={<AddIcon />} disabled={full} onClick={() => open(newPost())}>
            {t('marketing.social.createPost')}
          </DuncitButton>
          <DuncitButton startIcon={<LightbulbOutlinedIcon />} disabled={full} onClick={() => setOpened({ is: 'IDEA' })}>
            {t('marketing.campaigns.social.source.idea')}
          </DuncitButton>
          <DuncitButton startIcon={<MovieOutlinedIcon />} disabled={full} onClick={() => setOpened({ is: 'REEL' })}>
            {t('marketing.campaigns.social.source.reel')}
          </DuncitButton>
          <DuncitButton startIcon={<EventIcon />} disabled={full} onClick={() => setOpened({ is: 'POD' })}>
            {t('marketing.campaigns.social.source.pod')}
          </DuncitButton>
        </Stack>
        <Typography variant="body2" role="status" aria-live="polite" sx={{ color: 'text.secondary' }} data-testid="posts-status">
          {full ? t('marketing.campaigns.social.posts.tooMany', { vars: { max: POSTS_MAX } }) : said}
        </Typography>
        {error && (
          <FormHelperText error role="alert">
            {error}
          </FormHelperText>
        )}
        {value.length === 0 ? (
          <EmptyState compact title={t('marketing.campaigns.social.posts.none')} body={t('marketing.campaigns.social.posts.noneBody')} data-testid="campaign-posts-none" />
        ) : (
          <Stack component="ol" spacing={2} sx={{ listStyle: 'none', m: 0, p: 0 }} data-testid="campaign-posts">
            {value.map((post, index) => (
              <Box component="li" key={post.key}>
                <PostCard
                  channel={channel}
                  post={post}
                  n={index + 1}
                  total={value.length}
                  full={full}
                  onEdit={() => open(post)}
                  onDuplicate={() => duplicate(index)}
                  onMove={(way) => move(index, way)}
                  onRemove={() => remove(index)}
                />
              </Box>
            ))}
          </Stack>
        )}
      </Stack>
      {opened?.is === 'POST' && (
        <PostDialog
          channel={channel}
          initial={opened.post}
          n={place === -1 ? null : place + 1}
          onCancel={close}
          onKeep={(post) => {
            keep(post);
            close();
          }}
        />
      )}
      {Source && <Source channel={channel} onClose={close} onPick={open} />}
    </SectionCard>
  );
}
