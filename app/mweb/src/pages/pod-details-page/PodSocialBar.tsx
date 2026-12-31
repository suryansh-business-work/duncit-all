import { useEffect, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Stack } from '@mui/material';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import FavoriteIcon from '@mui/icons-material/Favorite';
import CommentIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import { DuncitButton } from '@duncit/buttons';
import { TOGGLE_POD_LIKE } from './queries';
import PodCommentsSheet from '../../components/PodCommentsSheet';
import { useTranslation } from '../../i18n/useTranslation';

/** Like / Comment as two plain actions on the page ground; a liked heart takes the accent. */
const socialSx = {
  minHeight: 48,
  px: 0,
  color: 'text.primary',
  '& .MuiButton-startIcon': { ml: 0 },
  '& .MuiButton-startIcon > svg': { fontSize: 24 },
  '&:hover': { bgcolor: 'transparent' },
};

interface Props {
  podId: string;
  initialLiked: boolean;
  initialLikeCount: number;
  initialCommentCount: number;
  viewerId?: string | null;
}

export default function PodSocialBar({
  podId,
  initialLiked,
  initialLikeCount,
  initialCommentCount,
  viewerId,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [liked, setLiked] = useState(!!initialLiked);
  const [likeCount, setLikeCount] = useState(initialLikeCount || 0);
  const [commentCount, setCommentCount] = useState(initialCommentCount || 0);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [toggleLike] = useMutation<any>(TOGGLE_POD_LIKE);

  // Re-sync when the pod refetches so likes/comments made on the Explore feed
  // are reflected here too.
  useEffect(() => {
    setLiked(!!initialLiked);
    setLikeCount(initialLikeCount || 0);
    setCommentCount(initialCommentCount || 0);
  }, [initialLiked, initialLikeCount, initialCommentCount]);

  const onLike = async () => {
    const prev = liked;
    setLiked(!prev);
    setLikeCount((c) => c + (prev ? -1 : 1));
    try {
      const res = await toggleLike({ variables: { id: podId } });
      setLiked(!!res.data?.togglePodLike?.liked_by_me);
      setLikeCount(res.data?.togglePodLike?.like_count ?? likeCount);
    } catch {
      setLiked(prev);
      setLikeCount((c) => c + (prev ? 1 : -1));
    }
  };

  const likeLabel = liked
    ? t('mweb.podDetails.likedCount', { vars: { count: likeCount } })
    : t('mweb.podDetails.likeCount', { vars: { count: likeCount } });

  return (
    <>
      <Stack direction="row" data-testid="pod-social-bar" sx={{ flexWrap: 'wrap', gap: 3 }}>
        <DuncitButton
          startIcon={liked ? <FavoriteIcon sx={{ color: 'secondary.main' }} /> : <FavoriteBorderIcon />}
          onClick={onLike}
          data-testid="pod-like-btn"
          sx={socialSx}
        >
          {likeLabel}
        </DuncitButton>
        <DuncitButton
          startIcon={<CommentIcon />}
          onClick={() => setCommentsOpen(true)}
          data-testid="pod-comment-btn"
          sx={socialSx}
        >
          {t('mweb.podDetails.commentCount', { vars: { count: commentCount } })}
        </DuncitButton>
      </Stack>
      <PodCommentsSheet
        podId={podId}
        open={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        viewerId={viewerId}
        onCountChange={(d) => setCommentCount((c) => Math.max(0, c + d))}
      />
    </>
  );
}
