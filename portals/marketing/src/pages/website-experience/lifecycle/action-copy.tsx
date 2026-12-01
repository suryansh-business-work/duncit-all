import type { ReactNode } from 'react';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import EditIcon from '@mui/icons-material/Edit';
import EventIcon from '@mui/icons-material/Event';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PublishIcon from '@mui/icons-material/Publish';
import ToggleOffIcon from '@mui/icons-material/ToggleOff';
import ToggleOnIcon from '@mui/icons-material/ToggleOn';
import type { ConfirmOptions } from '@duncit/dialogs';
import type { Translate } from '@duncit/shell';
import type { Action, AskedAction, Outcome } from './actions';

export const ACTION_ICON: Readonly<Record<Action, ReactNode>> = {
  EDIT: <EditIcon fontSize="small" />,
  PUBLISH: <PublishIcon fontSize="small" />,
  SCHEDULE: <EventIcon fontSize="small" />,
  PAUSE: <PauseIcon fontSize="small" />,
  RESUME: <PlayArrowIcon fontSize="small" />,
  ENABLE: <ToggleOnIcon fontSize="small" />,
  DISABLE: <ToggleOffIcon fontSize="small" />,
  DUPLICATE: <ContentCopyIcon fontSize="small" />,
  ARCHIVE: <ArchiveOutlinedIcon fontSize="small" />,
  DELETE: <DeleteOutlineIcon fontSize="small" />,
};

export const ACTION_LABEL: Readonly<Record<Action, string>> = {
  EDIT: 'shell.common.edit',
  PUBLISH: 'marketing.websiteExperience.action.publish',
  SCHEDULE: 'marketing.websiteExperience.action.schedule',
  PAUSE: 'marketing.websiteExperience.action.pause',
  RESUME: 'marketing.websiteExperience.action.resume',
  ENABLE: 'marketing.websiteExperience.action.enable',
  DISABLE: 'marketing.websiteExperience.action.disable',
  DUPLICATE: 'marketing.websiteExperience.action.duplicate',
  ARCHIVE: 'marketing.websiteExperience.action.archive',
  DELETE: 'shell.common.delete',
};

const ASK_TITLE: Readonly<Record<AskedAction, string>> = {
  PUBLISH: 'marketing.websiteExperience.ask.publishTitle',
  PAUSE: 'marketing.websiteExperience.ask.pauseTitle',
  RESUME: 'marketing.websiteExperience.ask.resumeTitle',
  ENABLE: 'marketing.websiteExperience.ask.enableTitle',
  DISABLE: 'marketing.websiteExperience.ask.disableTitle',
  DUPLICATE: 'marketing.websiteExperience.ask.duplicateTitle',
  ARCHIVE: 'marketing.websiteExperience.ask.archiveTitle',
  DELETE: 'marketing.websiteExperience.ask.deleteTitle',
};

const ASK_TEXT: Readonly<Record<AskedAction, string>> = {
  PUBLISH: 'marketing.websiteExperience.ask.publishText',
  PAUSE: 'marketing.websiteExperience.ask.pauseText',
  RESUME: 'marketing.websiteExperience.ask.resumeText',
  ENABLE: 'marketing.websiteExperience.ask.enableText',
  DISABLE: 'marketing.websiteExperience.ask.disableText',
  DUPLICATE: 'marketing.websiteExperience.ask.duplicateText',
  ARCHIVE: 'marketing.websiteExperience.ask.archiveText',
  DELETE: 'marketing.websiteExperience.ask.deleteText',
};

export const DONE_TEXT: Readonly<Record<Outcome, string>> = {
  PUBLISH: 'marketing.websiteExperience.done.publish',
  SCHEDULE: 'marketing.websiteExperience.done.schedule',
  PAUSE: 'marketing.websiteExperience.done.pause',
  RESUME: 'marketing.websiteExperience.done.resume',
  ENABLE: 'marketing.websiteExperience.done.enable',
  DISABLE: 'marketing.websiteExperience.done.disable',
  DUPLICATE: 'marketing.websiteExperience.done.duplicate',
  ARCHIVE: 'marketing.websiteExperience.done.archive',
  DELETE: 'marketing.websiteExperience.done.delete',
  ROLLBACK: 'marketing.websiteExperience.done.rollback',
  WINNER: 'marketing.websiteExperience.done.winner',
};

const DESTRUCTIVE: ReadonlySet<Action> = new Set<Action>(['ARCHIVE', 'DELETE']);

export const isDestructive = (action: Action): boolean => DESTRUCTIVE.has(action);

/** The question asked before an action. `sites` are the websites it is on, in words. */
export function questionOf(t: Translate, action: AskedAction, name: string, sites: string): ConfirmOptions {
  return {
    title: t(ASK_TITLE[action], { vars: { name } }),
    message: t(ASK_TEXT[action], { vars: { name, sites } }),
    confirmLabel: t(ACTION_LABEL[action]),
    destructive: isDestructive(action),
  };
}
