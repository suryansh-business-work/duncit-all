import type { ComponentType } from 'react';
import { Box } from '@mui/material';
import type { SvgIconProps } from '@mui/material';
import AudioFileIcon from '@mui/icons-material/AudioFile';
import DescriptionIcon from '@mui/icons-material/Description';
import FolderZipIcon from '@mui/icons-material/FolderZip';
import ImageIcon from '@mui/icons-material/Image';
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile';
import VideoFileIcon from '@mui/icons-material/VideoFile';

/** The icon a file that has no picture to show is drawn with, by kind. */
const KIND_ICONS: Readonly<Record<string, ComponentType<SvgIconProps>>> = {
  IMAGE: ImageIcon,
  VIDEO: VideoFileIcon,
  AUDIO: AudioFileIcon,
  DOCUMENT: DescriptionIcon,
  ARCHIVE: FolderZipIcon,
};

interface FileThumbProps {
  kind: string;
  url: string;
  /** Edge length in theme spacing units. */
  size: number;
  /** Only live images are drawn from their URL; a deleted one would be a broken picture. */
  showImage: boolean;
}

/**
 * A file's small picture: the image itself when it is a live image, otherwise
 * an icon for its kind. Decorative — the file's name is always beside it.
 */
export default function FileThumb({ kind, url, size, showImage }: Readonly<FileThumbProps>) {
  if (kind === 'IMAGE' && showImage) {
    return (
      <Box
        component="img"
        src={url}
        alt=""
        loading="lazy"
        sx={{ width: (theme) => theme.spacing(size), height: (theme) => theme.spacing(size), objectFit: 'cover', borderRadius: 1, bgcolor: 'action.hover', flexShrink: 0 }}
      />
    );
  }
  const Icon = KIND_ICONS[kind] ?? InsertDriveFileIcon;
  return (
    <Box
      aria-hidden
      data-kind-icon={kind}
      sx={{
        width: (theme) => theme.spacing(size),
        height: (theme) => theme.spacing(size),
        display: 'grid',
        placeItems: 'center',
        borderRadius: 1,
        bgcolor: 'action.hover',
        color: 'text.secondary',
        flexShrink: 0,
      }}
    >
      <Icon fontSize="small" />
    </Box>
  );
}
