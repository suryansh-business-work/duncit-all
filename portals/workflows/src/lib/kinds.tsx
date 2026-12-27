import type { ComponentType } from 'react';
import type { SvgIconProps } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import AltRouteIcon from '@mui/icons-material/AltRoute';
import BoltIcon from '@mui/icons-material/Bolt';
import CallMergeIcon from '@mui/icons-material/CallMerge';
import CampaignIcon from '@mui/icons-material/Campaign';
import ChatIcon from '@mui/icons-material/Chat';
import DataObjectIcon from '@mui/icons-material/DataObject';
import EditNoteIcon from '@mui/icons-material/EditNote';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import FlagIcon from '@mui/icons-material/Flag';
import HowToRegIcon from '@mui/icons-material/HowToReg';
import HttpIcon from '@mui/icons-material/Http';
import HubIcon from '@mui/icons-material/Hub';
import LoopIcon from '@mui/icons-material/Loop';
import PlayCircleIcon from '@mui/icons-material/PlayCircle';
import PowerSettingsNewIcon from '@mui/icons-material/PowerSettingsNew';
import PsychologyIcon from '@mui/icons-material/Psychology';
import QuestionAnswerIcon from '@mui/icons-material/QuestionAnswer';
import QuestionMarkIcon from '@mui/icons-material/QuestionMark';
import RocketLaunchIcon from '@mui/icons-material/RocketLaunch';
import ScheduleIcon from '@mui/icons-material/Schedule';
import ShareIcon from '@mui/icons-material/Share';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import StickyNote2Icon from '@mui/icons-material/StickyNote2';
import TuneIcon from '@mui/icons-material/Tune';
import { chartSeriesColor } from '@duncit/ui';

/** How each kind of step looks: its words, icon, shape and colour. */

export interface KindLook {
  labelKey: string;
  hintKey: string;
  icon: ComponentType<SvgIconProps>;
  group: string;
}

export const KIND_LOOKS: Readonly<Record<string, KindLook>> = {
  start: { labelKey: 'workflows.kind.start', hintKey: 'workflows.kindHint.start', icon: PlayCircleIcon, group: 'START' },
  tool: { labelKey: 'workflows.kind.tool', hintKey: 'workflows.kindHint.tool', icon: BoltIcon, group: 'DUNCIT' },
  intel_search: { labelKey: 'workflows.kind.intelSearch', hintKey: 'workflows.kindHint.intelSearch', icon: HubIcon, group: 'DUNCIT' },
  subflow: { labelKey: 'workflows.kind.subflow', hintKey: 'workflows.kindHint.subflow', icon: AccountTreeIcon, group: 'DUNCIT' },
  whatsapp_send: { labelKey: 'workflows.kind.whatsappSend', hintKey: 'workflows.kindHint.whatsappSend', icon: ChatIcon, group: 'SOCIAL' },
  social_post: { labelKey: 'workflows.kind.socialPost', hintKey: 'workflows.kindHint.socialPost', icon: ShareIcon, group: 'SOCIAL' },
  social_reply: { labelKey: 'workflows.kind.socialReply', hintKey: 'workflows.kindHint.socialReply', icon: QuestionAnswerIcon, group: 'SOCIAL' },
  boost_create: { labelKey: 'workflows.kind.boostCreate', hintKey: 'workflows.kindHint.boostCreate', icon: RocketLaunchIcon, group: 'SOCIAL' },
  boost_switch: { labelKey: 'workflows.kind.boostSwitch', hintKey: 'workflows.kindHint.boostSwitch', icon: PowerSettingsNewIcon, group: 'SOCIAL' },
  ai_compose: { labelKey: 'workflows.kind.aiCompose', hintKey: 'workflows.kindHint.aiCompose', icon: EditNoteIcon, group: 'AI' },
  ai_decision: { labelKey: 'workflows.kind.aiDecision', hintKey: 'workflows.kindHint.aiDecision', icon: PsychologyIcon, group: 'AI' },
  ai_agent: { labelKey: 'workflows.kind.aiAgent', hintKey: 'workflows.kindHint.aiAgent', icon: SmartToyIcon, group: 'AI' },
  condition: { labelKey: 'workflows.kind.condition', hintKey: 'workflows.kindHint.condition', icon: QuestionMarkIcon, group: 'LOGIC' },
  switch: { labelKey: 'workflows.kind.switch', hintKey: 'workflows.kindHint.switch', icon: AltRouteIcon, group: 'LOGIC' },
  loop: { labelKey: 'workflows.kind.loop', hintKey: 'workflows.kindHint.loop', icon: LoopIcon, group: 'LOGIC' },
  merge: { labelKey: 'workflows.kind.merge', hintKey: 'workflows.kindHint.merge', icon: CallMergeIcon, group: 'LOGIC' },
  delay: { labelKey: 'workflows.kind.delay', hintKey: 'workflows.kindHint.delay', icon: ScheduleIcon, group: 'LOGIC' },
  set_variable: { labelKey: 'workflows.kind.setVariable', hintKey: 'workflows.kindHint.setVariable', icon: DataObjectIcon, group: 'DATA' },
  transform: { labelKey: 'workflows.kind.transform', hintKey: 'workflows.kindHint.transform', icon: TuneIcon, group: 'DATA' },
  http_request: { labelKey: 'workflows.kind.httpRequest', hintKey: 'workflows.kindHint.httpRequest', icon: HttpIcon, group: 'DATA' },
  approval: { labelKey: 'workflows.kind.approval', hintKey: 'workflows.kindHint.approval', icon: HowToRegIcon, group: 'PEOPLE' },
  notify: { labelKey: 'workflows.kind.notify', hintKey: 'workflows.kindHint.notify', icon: CampaignIcon, group: 'PEOPLE' },
  assert: { labelKey: 'workflows.kind.assert', hintKey: 'workflows.kindHint.assert', icon: FactCheckIcon, group: 'CHECKS' },
  end: { labelKey: 'workflows.kind.end', hintKey: 'workflows.kindHint.end', icon: FlagIcon, group: 'CHECKS' },
  note: { labelKey: 'workflows.kind.note', hintKey: 'workflows.kindHint.note', icon: StickyNote2Icon, group: 'CHECKS' },
};

export const lookOf = (kind: string): KindLook => KIND_LOOKS[kind] ?? KIND_LOOKS.note;

export const GROUP_ORDER: readonly string[] = ['START', 'DUNCIT', 'SOCIAL', 'AI', 'LOGIC', 'DATA', 'PEOPLE', 'CHECKS'];

/** One hue per group, all of them the theme's own, so both modes read right. */
export function groupColor(theme: Theme, group: string): string {
  const { palette } = theme;
  const colors: Readonly<Record<string, string>> = {
    START: palette.success.main,
    DUNCIT: palette.primary.main,
    SOCIAL: chartSeriesColor(theme, 2),
    AI: palette.secondary.main,
    LOGIC: palette.warning.main,
    DATA: palette.info.main,
    PEOPLE: chartSeriesColor(theme, 1),
  };
  return colors[group] ?? palette.text.secondary;
}

/** Choices are drawn as a diamond; the small joints as a pill. */
export const isDiamond = (kind: string): boolean => kind === 'condition' || kind === 'switch' || kind === 'ai_decision';
