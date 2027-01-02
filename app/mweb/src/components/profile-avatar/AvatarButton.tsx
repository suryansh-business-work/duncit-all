import { Avatar, Box, ButtonBase, CircularProgress, Tooltip } from '@mui/material';
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';
import { testIdProps } from '../../utils/testIdProps';

interface Props {
  photo?: string | null;
  initial: string;
  size: number;
  hasStory: boolean;
  saving: boolean;
  onAvatarClick: () => void;
  onEdit: (el: HTMLElement) => void;
}

/**
 * The avatar visual: story ring, tap to view, and an edit pencil that opens the
 * photo menu.
 *
 * There is deliberately no "+" badge and no add-a-story path here any more. A
 * story is posted from Home, where the whole status rail is — putting a second
 * entrance on the profile photo meant the same picture both WAS the account's
 * identity and was a button that published something, and people tapped it
 * expecting the first.
 */
export default function AvatarButton({
  photo,
  initial,
  size,
  hasStory,
  saving,
  onAvatarClick,
  onEdit,
}: Readonly<Props>) {
  const { t } = useTranslation();
  // The ring only appears while a story is live — it is the signal, in the accent.
  const ringSx = hasStory ? { p: '3px', borderRadius: '50%', bgcolor: 'secondary.main' } : {};
  const label = hasStory
    ? t('mweb.profileAvatar.viewYourStory')
    : t('mweb.profileAvatar.profilePhoto');

  return (
    <Box sx={{ position: 'relative', width: size + 8, height: size + 8 }}>
      <Tooltip title={label}>
        <ButtonBase
          aria-label={label}
          data-testid="avatar-button"
          onClick={onAvatarClick}
          sx={{ display: 'inline-flex', borderRadius: '50%', ...ringSx }}
        >
          <Avatar
            src={photo || undefined}
            alt=""
            slotProps={{ img: testIdProps('avatar-story-button-photo') }}
            sx={{
              width: size,
              height: size,
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
              fontSize: size * 0.4,
              fontWeight: 600,
              border: hasStory ? 2 : 0,
              borderColor: 'background.paper',
            }}
          >
            <Box component="span" data-testid="avatar-story-button-initial">
              {initial}
            </Box>
          </Avatar>
        </ButtonBase>
      </Tooltip>

      <Tooltip title={t('mweb.profileAvatar.changeProfilePhoto')}>
        <DuncitIconButton
          size="small"
          data-testid="avatar-edit"
          aria-label={t('mweb.common.editPhoto')}
          disabled={saving}
          onClick={(e) => onEdit(e.currentTarget)}
          sx={{
            position: 'absolute',
            right: -2,
            bottom: -2,
            bgcolor: 'background.paper',
            boxShadow: 'var(--duncit-card-shadow)',
            '&:hover': { bgcolor: 'background.paper' },
          }}
        >
          {saving ? <CircularProgress size={16} /> : <PhotoCameraIcon fontSize="small" />}
        </DuncitIconButton>
      </Tooltip>
    </Box>
  );
}
