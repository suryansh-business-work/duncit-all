import { useState } from 'react';
import { Link, Stack } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { useTranslation } from '../i18n/useTranslation';
import PodViewersDialog from './PodViewersDialog';

interface Props {
  podDocId?: string | null;
  podTitle?: string | null;
  views?: number | null;
  /** A table cell: the eye icon and the number, the words left to the label. */
  compact?: boolean;
}

/**
 * A pod's view count that opens who viewed it. A pod nobody has opened, or one
 * without an id yet, shows the bare number — there is no list behind it.
 * The dialog mounts only while open, so the count costs no request.
 */
export default function PodViewsValue({ podDocId, podTitle, views, compact = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const count = views ?? 0;
  const icon = compact ? <VisibilityIcon fontSize="inherit" color="action" /> : null;
  if (!podDocId || count === 0) {
    return (
      <Stack direction="row" spacing={0.5} component="span" sx={{ alignItems: 'center', display: 'inline-flex' }}>
        {icon}
        <span>{count}</span>
      </Stack>
    );
  }
  return (
    <>
      <Link
        component="button"
        type="button"
        underline="hover"
        onClick={() => setOpen(true)}
        aria-label={`${count} · ${t('podDetailsPanel.podViewers.openList')}`}
        data-testid={`pod-views-open-${podDocId}`}
        sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}
      >
        {icon}
        {compact ? count : `${count} · ${t('podDetailsPanel.podViewers.seeWho')}`}
      </Link>
      {open && <PodViewersDialog podDocId={podDocId} podTitle={podTitle} open onClose={() => setOpen(false)} />}
    </>
  );
}
