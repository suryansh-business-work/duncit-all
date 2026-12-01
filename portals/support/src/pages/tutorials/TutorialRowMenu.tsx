import PlayCircleIcon from '@mui/icons-material/PlayCircleOutlined';
import InsightsIcon from '@mui/icons-material/Insights';
import LinkIcon from '@mui/icons-material/Link';
import VisibilityIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOffOutlined';
import { ActionsMenu } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import type { TutorialRow } from './queries';

export interface TutorialRowHandlers {
  onPreview: (row: TutorialRow) => void;
  onInsights: (row: TutorialRow) => void;
  onCopyLink: (row: TutorialRow) => void;
  onTogglePublished: (row: TutorialRow) => void;
}

/** Watch, insights, share link and publish for one learning. */
export default function TutorialRowMenu({ row, ...on }: Readonly<{ row: TutorialRow } & TutorialRowHandlers>) {
  const { t } = useTranslation();
  const isPublished = row.status === 'PUBLISHED';
  return (
    <ActionsMenu
      buttonLabel={`${t('shell.common.actions')}: ${row.title}`}
      actions={[
        {
          key: 'preview',
          label: t('support.tutorials.actionPreview'),
          icon: <PlayCircleIcon fontSize="small" />,
          onClick: () => on.onPreview(row),
        },
        {
          key: 'insights',
          label: t('support.tutorials.actionInsights'),
          icon: <InsightsIcon fontSize="small" />,
          onClick: () => on.onInsights(row),
        },
        {
          key: 'link',
          label: t('support.tutorials.actionCopyLink'),
          icon: <LinkIcon fontSize="small" />,
          onClick: () => on.onCopyLink(row),
        },
        {
          key: 'publish',
          label: isPublished ? t('support.tutorials.actionUnpublish') : t('support.tutorials.actionPublish'),
          icon: isPublished ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />,
          onClick: () => on.onTogglePublished(row),
        },
      ]}
    />
  );
}
