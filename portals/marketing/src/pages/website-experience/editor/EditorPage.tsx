import type { ReactNode } from 'react';
import { Box, Alert } from '@mui/material';
import { useSetBreadcrumbs } from '@duncit/shell';
import { Loader, QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { NoAccess } from '../ExperiencePage';
import { recordPath } from '../paths';
import type { ExperienceSystem } from '../system';
import { usePermissions, type Permissions } from '../useExperience';

interface Props {
  system: ExperienceSystem;
  /** The saved record's id; none writes a new one. */
  id?: string;
  /** What it is called, once it is known. */
  name?: string;
  newTitle: string;
  notFoundText: string;
  loading: boolean;
  error: unknown;
  /** The form; nothing until everything it is made of is there. */
  children: ReactNode;
}

const mayWrite = ({ permissions }: ExperienceSystem, id: string | undefined, can: Permissions['can']): boolean => can(id ? permissions.edit : permissions.create);

/** The frame of an editor's page: who may open it, and everything it is made of read before it stands. */
export default function EditorPage({ system, id, name, newTitle, notFoundText, loading, error, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const { known, can, error: permissionError } = usePermissions();
  const ready = Boolean(children);
  useSetBreadcrumbs(id ? [{ label: name ?? id, to: recordPath(system.path, id) }, { label: t('shell.common.edit') }] : [{ label: newTitle }]);

  if (permissionError) return <Alert severity="error">{parseApiError(permissionError)}</Alert>;
  if (!known) return <Loader />;
  if (!mayWrite(system, id, can)) return <NoAccess />;
  return (
    <Box data-testid={`${system.id}-editor-page`}>
      <QueryGuard loading={loading && !ready} error={ready ? undefined : error} notFound={!ready} notFoundText={notFoundText} notFoundSeverity="warning" loadingLabel={t('marketing.websiteExperience.loading')}>
        {children}
      </QueryGuard>
    </Box>
  );
}
