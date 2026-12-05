import { Breadcrumbs, Link, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { MediaLibraryBrowse } from './queries';

interface Props {
  path: MediaLibraryBrowse['path'];
  onOpen: (folderId: string | null) => void;
}

/** Where the open folder sits: the top of the library, then each folder down to it; every step but the last opens. */
export default function FolderTrail({ path, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const top = t('marketing.mediaLibrary.folderTop');
  return (
    <Breadcrumbs aria-label={t('marketing.mediaLibrary.folderTrail')} data-testid="media-folder-trail">
      {path.length === 0 ? (
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {top}
        </Typography>
      ) : (
        <Link component="button" type="button" variant="body2" underline="hover" onClick={() => onOpen(null)}>
          {top}
        </Link>
      )}
      {path.map((crumb, index) =>
        index === path.length - 1 ? (
          <Typography key={crumb.id} variant="body2" sx={{ fontWeight: 600 }}>
            {crumb.name}
          </Typography>
        ) : (
          <Link key={crumb.id} component="button" type="button" variant="body2" underline="hover" onClick={() => onOpen(crumb.id)}>
            {crumb.name}
          </Link>
        ),
      )}
    </Breadcrumbs>
  );
}
