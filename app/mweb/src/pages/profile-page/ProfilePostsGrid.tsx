import { Box, Stack, Typography } from '@mui/material';
import { profilePostColumns } from '@duncit/utils';
import AddPhotoAlternateIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import { DuncitButton } from '@duncit/buttons';
import ProfilePostTile, { type ProfileGridPost } from './ProfilePostTile';
import { useTranslation } from '../../i18n/useTranslation';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

interface Props {
  posts: any[];
  onOpenPost: (id: string) => void;
  onNewPost: () => void;
}

export default function ProfilePostsGrid({ posts, onOpenPost, onNewPost }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <>
      {posts.length === 0 ? (
        <Stack data-testid="profile-posts-grid-empty" spacing={1.5} sx={{ alignItems: 'center', py: 5 }}>
          <Box
            sx={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              bgcolor: 'action.hover',
              color: 'secondary.main',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <AddPhotoAlternateIcon sx={{ fontSize: 30 }} />
          </Box>
          <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 500 }}>
            {t('mweb.profile.sharePhotos')}
          </Typography>
          <DuncitButton data-testid="profile-posts-grid-share-first" variant="contained" onClick={onNewPost}>
            {t('mweb.profile.shareYourFirstPhoto')}
          </DuncitButton>
        </Stack>
      ) : (
        <Stack data-testid="profile-posts-grid" direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
          {profilePostColumns<ProfileGridPost>(posts).map((column, index) => (
            // The two columns never change places, so their position names them.
            <Stack key={index === 0 ? 'left' : 'right'} spacing={1.5} sx={{ flex: 1, minWidth: 0, ...RISE_CHILDREN_SX }}>
              {column.map(({ post, ratio }) => (
                <ProfilePostTile key={post.id} post={post} ratio={ratio} onOpen={() => onOpenPost(post.id)} />
              ))}
            </Stack>
          ))}
        </Stack>
      )}
    </>
  );
}
