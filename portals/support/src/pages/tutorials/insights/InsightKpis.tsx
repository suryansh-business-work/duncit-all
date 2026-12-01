import type { ReactNode } from 'react';
import { Grid } from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import VisibilityIcon from '@mui/icons-material/VisibilityOutlined';
import PeopleIcon from '@mui/icons-material/PeopleOutlined';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import FavoriteIcon from '@mui/icons-material/FavoriteBorder';
import CommentIcon from '@mui/icons-material/ChatBubbleOutlined';
import BookmarkIcon from '@mui/icons-material/BookmarkBorder';
import ShareIcon from '@mui/icons-material/Share';
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined';
import ThumbUpIcon from '@mui/icons-material/ThumbUpOutlined';
import { StatCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import type { TutorialInsightsData } from '../queries';

interface Figure {
  id: string;
  label: string;
  value: ReactNode;
  icon: ReactNode;
  hint?: string;
}

/** The headline figures of the range. */
export default function InsightKpis({ report }: Readonly<{ report: TutorialInsightsData['tutorialInsights'] }>) {
  const { t } = useTranslation();
  const figures: Figure[] = [
    { id: 'plays', label: t('support.tutorialInsights.kpiPlays'), value: report.plays, icon: <PlayArrowIcon />, hint: t('support.tutorialInsights.kpiPlaysHint') },
    { id: 'views', label: t('support.tutorialInsights.kpiViews'), value: report.views, icon: <VisibilityIcon />, hint: t('support.tutorialInsights.kpiViewsHint', { vars: { count: report.completed_views } }) },
    { id: 'viewers', label: t('support.tutorialInsights.kpiViewers'), value: report.unique_viewers, icon: <PeopleIcon /> },
    { id: 'completion', label: t('support.tutorialInsights.kpiCompletion'), value: `${report.completion_rate}%`, icon: <TaskAltIcon />, hint: t('support.tutorialInsights.kpiCompletionHint') },
    { id: 'likes', label: t('support.tutorialInsights.kpiLikes'), value: report.likes, icon: <FavoriteIcon /> },
    { id: 'comments', label: t('support.tutorialInsights.kpiComments'), value: report.comments, icon: <CommentIcon /> },
    { id: 'saves', label: t('support.tutorialInsights.kpiSaves'), value: report.saves, icon: <BookmarkIcon /> },
    { id: 'shares', label: t('support.tutorialInsights.kpiShares'), value: report.shares, icon: <ShareIcon />, hint: t('support.tutorialInsights.kpiSharesHint', { vars: { count: report.link_clicks } }) },
    { id: 'downloads', label: t('support.tutorialInsights.kpiDownloads'), value: report.downloads, icon: <DownloadIcon /> },
    { id: 'helpful', label: t('support.tutorialInsights.kpiHelpful'), value: `${report.helpful_rate}%`, icon: <ThumbUpIcon />, hint: t('support.tutorialInsights.kpiHelpfulHint', { vars: { yes: report.helpful, no: report.not_helpful } }) },
  ];
  return (
    <Grid container spacing={2} data-testid="tutorial-insights-kpis">
      {figures.map((figure) => (
        <Grid key={figure.id} size={{ xs: 6, sm: 4, lg: 2.4 }}>
          <StatCard sx={{ height: '100%' }} label={figure.label} value={figure.value} icon={figure.icon} hint={figure.hint} />
        </Grid>
      ))}
    </Grid>
  );
}
