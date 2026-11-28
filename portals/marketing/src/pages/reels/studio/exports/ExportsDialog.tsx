import { useId } from 'react';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, List, Stack, Typography } from '@mui/material';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import VideoLibraryOutlinedIcon from '@mui/icons-material/VideoLibraryOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { EmptyState } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import type { ReelProject } from '../../types';
import ExportRow from './ExportRow';
import { useReelExports } from './useReelExports';

interface Props {
  open: boolean;
  onClose: () => void;
  project: ReelProject;
}

/**
 * Every export of the reel, newest first — the ones rendered in this browser
 * and the ones rendered in the cloud — each with its download link once the
 * file is kept on the server. "Render in the cloud" exports without keeping a
 * tab open; it is also how an AI chat exports through MCP.
 */
export default function ExportsDialog({ open, onClose, project }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  const { exports, loading, error, renderInCloud, requesting, cancel, remove } = useReelExports(project.id);
  const empty = !loading && !error && exports.length === 0;

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby={titleId} data-testid="reel-exports-dialog">
      <DialogTitle id={titleId}>{t('ai.reels.exports.title')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
            <Typography variant="body2" sx={{ color: 'text.secondary', flex: 1 }}>
              {t('ai.reels.exports.cloudHint')}
            </Typography>
            <DuncitButton
              variant="outlined"
              startIcon={<CloudUploadOutlinedIcon />}
              loading={requesting}
              disabled={project.spec.scenes.length === 0}
              onClick={renderInCloud}
              data-testid="reel-exports-cloud"
            >
              {t('ai.reels.exports.cloudRender')}
            </DuncitButton>
          </Stack>
          {loading && <LinearProgress aria-label={t('ai.reels.exports.loading')} />}
          {error && <Alert severity="error">{parseApiError(error)}</Alert>}
          {empty && (
            <EmptyState compact icon={<VideoLibraryOutlinedIcon />} title={t('ai.reels.exports.emptyTitle')} body={t('ai.reels.exports.emptyBody')} data-testid="reel-exports-empty" />
          )}
          {exports.length > 0 && (
            <List aria-label={t('ai.reels.exports.title')} disablePadding data-testid="reel-exports-list">
              {exports.map((row) => (
                <ExportRow key={row.id} row={row} onCancel={cancel} onDelete={remove} />
              ))}
            </List>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.close')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
