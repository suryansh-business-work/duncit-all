import type { SvgIconComponent } from '@mui/icons-material';
import BoltIcon from '@mui/icons-material/Bolt';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import EmailIcon from '@mui/icons-material/Email';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import AltRouteIcon from '@mui/icons-material/AltRoute';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import ScheduleIcon from '@mui/icons-material/Schedule';
import DataObjectIcon from '@mui/icons-material/DataObject';
import WebhookIcon from '@mui/icons-material/Webhook';
import TextsmsIcon from '@mui/icons-material/Textsms';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import CallSplitIcon from '@mui/icons-material/CallSplit';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import HowToRegIcon from '@mui/icons-material/HowToReg';
import { DEFAULT_TAKEOVER_HOURS } from './limits';
import type { AutomationChannel, NodeData } from './types';

/**
 * The palette: every step kind, what it looks like and what a fresh one
 * carries. WHICH kinds a flow may use is the server's call — the palette shows
 * `automationOptions.node_kinds` — and the server keeps the matching contract
 * in automation.graph.ts.
 *
 * Every key below is a literal, never composed — the localization gate greps
 * for them (see localization-literal-keys).
 */

export type NodeKind =
  | 'trigger'
  | 'send_whatsapp'
  | 'send_text'
  | 'send_media'
  | 'send_email'
  | 'ai_compose'
  | 'ai_classify'
  | 'keyword_router'
  | 'condition'
  | 'wait_for_reply'
  | 'delay'
  | 'set_variable'
  | 'http_request'
  | 'handover'
  | 'onboarding_action';

/** The palette colour family a card's edge strip and icon take. */
export type NodeTone = 'primary' | 'info' | 'warning' | 'secondary' | 'neutral';

export interface NodeKindMeta {
  labelKey: string;
  hintKey: string;
  icon: SvgIconComponent;
  tone: NodeTone;
  defaults: (channel: AutomationChannel) => NodeData;
}

/** In palette order: sends first, then AI, branches, timing and plumbing. */
export const NODE_KINDS: Record<NodeKind, NodeKindMeta> = {
  trigger: {
    labelKey: 'ai.automation.kinds.trigger',
    hintKey: 'ai.automation.kindHints.trigger',
    icon: BoltIcon,
    tone: 'primary',
    defaults: (channel) => ({
      trigger: channel === 'WHATSAPP' ? 'INBOUND_MESSAGE' : 'INBOUND_EMAIL',
      keywords: '',
      mailbox: '',
    }),
  },
  send_whatsapp: {
    labelKey: 'ai.automation.kinds.send_whatsapp',
    hintKey: 'ai.automation.kindHints.send_whatsapp',
    icon: WhatsAppIcon,
    tone: 'info',
    defaults: () => ({ campaign_name: '', template_params: [], media_url: '', media_filename: '', buttons: [] }),
  },
  send_text: {
    labelKey: 'ai.automation.kinds.send_text',
    hintKey: 'ai.automation.kindHints.send_text',
    icon: TextsmsIcon,
    tone: 'info',
    defaults: () => ({ text: '' }),
  },
  send_media: {
    labelKey: 'ai.automation.kinds.send_media',
    hintKey: 'ai.automation.kindHints.send_media',
    icon: AttachFileIcon,
    tone: 'info',
    defaults: () => ({ media_kind: 'IMAGE', media_url: '', caption: '', file_name: '' }),
  },
  send_email: {
    labelKey: 'ai.automation.kinds.send_email',
    hintKey: 'ai.automation.kindHints.send_email',
    icon: EmailIcon,
    tone: 'info',
    defaults: () => ({ sender_id: '', template_slug: 'automation-message', subject: '', category: 'notification', vars: {} }),
  },
  ai_compose: {
    labelKey: 'ai.automation.kinds.ai_compose',
    hintKey: 'ai.automation.kindHints.ai_compose',
    icon: AutoAwesomeIcon,
    tone: 'warning',
    defaults: () => ({ prompt_id: '', instructions: '', input: '{{message.text}}', output_var: 'ai_reply' }),
  },
  ai_classify: {
    labelKey: 'ai.automation.kinds.ai_classify',
    hintKey: 'ai.automation.kindHints.ai_classify',
    icon: AccountTreeIcon,
    tone: 'warning',
    defaults: () => ({ prompt_id: '', instructions: '', input: '{{message.text}}', labels: [] }),
  },
  keyword_router: {
    labelKey: 'ai.automation.kinds.keyword_router',
    hintKey: 'ai.automation.kindHints.keyword_router',
    icon: CallSplitIcon,
    tone: 'secondary',
    defaults: () => ({ routes: [{ keywords: '' }] }),
  },
  condition: {
    labelKey: 'ai.automation.kinds.condition',
    hintKey: 'ai.automation.kindHints.condition',
    icon: AltRouteIcon,
    tone: 'secondary',
    defaults: () => ({ variable: 'message.text', operator: 'contains', value: '' }),
  },
  wait_for_reply: {
    labelKey: 'ai.automation.kinds.wait_for_reply',
    hintKey: 'ai.automation.kindHints.wait_for_reply',
    icon: HourglassEmptyIcon,
    tone: 'neutral',
    defaults: () => ({ timeout_hours: 24 }),
  },
  delay: {
    labelKey: 'ai.automation.kinds.delay',
    hintKey: 'ai.automation.kindHints.delay',
    icon: ScheduleIcon,
    tone: 'neutral',
    defaults: () => ({ amount: 1, unit: 'HOURS' }),
  },
  set_variable: {
    labelKey: 'ai.automation.kinds.set_variable',
    hintKey: 'ai.automation.kindHints.set_variable',
    icon: DataObjectIcon,
    tone: 'neutral',
    defaults: () => ({ name: '', value: '' }),
  },
  http_request: {
    labelKey: 'ai.automation.kinds.http_request',
    hintKey: 'ai.automation.kindHints.http_request',
    icon: WebhookIcon,
    tone: 'neutral',
    defaults: () => ({ method: 'POST', url: '', body: '', output_var: 'webhook' }),
  },
  handover: {
    labelKey: 'ai.automation.kinds.handover',
    hintKey: 'ai.automation.kindHints.handover',
    icon: SupportAgentIcon,
    tone: 'primary',
    defaults: () => ({ hours: DEFAULT_TAKEOVER_HOURS, note: '' }),
  },
  // The server offers this kind on OpenWA bots only (node_kinds), so the palette shows it nowhere else.
  onboarding_action: {
    labelKey: 'ai.automation.kinds.onboarding_action',
    hintKey: 'ai.automation.kindHints.onboarding_action',
    icon: HowToRegIcon,
    tone: 'secondary',
    defaults: () => ({ action: '' }),
  },
};

export const NODE_KIND_LIST = Object.keys(NODE_KINDS) as NodeKind[];

/** Own keys only — `'constructor' in NODE_KINDS` is true for any object. */
export const isNodeKind = (kind: string): kind is NodeKind => Object.hasOwn(NODE_KINDS, kind);

/**
 * The steps a palette offers: the kinds the server allows for this flow, in
 * this palette's order, minus the trigger every flow already has. A kind the
 * server names but this build does not know is left out rather than drawn
 * as a card it cannot configure.
 */
export function paletteFor(nodeKinds: readonly string[]): NodeKind[] {
  const allowed = new Set(nodeKinds);
  return NODE_KIND_LIST.filter((kind) => kind !== 'trigger' && allowed.has(kind));
}
