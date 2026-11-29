import { Breadcrumbs, Link, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { ROOT_PATH } from './useFilesParams';

interface Crumb {
  name: string;
  path: string;
}

/** `/a/b/c` as its crumbs: the root, `/a`, `/a/b` and the current `/a/b/c`. */
export function pathCrumbs(path: string): Crumb[] {
  const segments = path.split('/').filter(Boolean);
  return segments.map((name, index) => ({ name, path: `/${segments.slice(0, index + 1).join('/')}` }));
}

interface FolderBreadcrumbsProps {
  path: string;
  onNavigate: (path: string) => void;
}

/** Where the file manager is, each parent folder a link back up. The current folder is plain text. */
export default function FolderBreadcrumbs({ path, onNavigate }: Readonly<FolderBreadcrumbsProps>) {
  const { t } = useTranslation();
  const crumbs = [{ name: t('uploads.files.rootFolder'), path: ROOT_PATH }, ...pathCrumbs(path)];
  return (
    <Breadcrumbs aria-label={t('uploads.files.breadcrumbLabel')} sx={{ wordBreak: 'break-word' }}>
      {crumbs.map((crumb, index) =>
        index === crumbs.length - 1 ? (
          <Typography key={crumb.path} sx={{ color: 'text.primary' }} aria-current="page">
            {crumb.name}
          </Typography>
        ) : (
          <Link key={crumb.path} component="button" type="button" underline="hover" onClick={() => onNavigate(crumb.path)}>
            {crumb.name}
          </Link>
        ),
      )}
    </Breadcrumbs>
  );
}
