import type { SocialAiReplySchedule, SocialAiReplyTone } from '../queries';
import type { AutomationNumber, AutomationSwitch } from './dm-automation.types';

/** The form's Localization keys, written out in full so the translation gate can see each one is used. */
interface FieldCopy {
  label: string;
  hint: string;
}

export const SWITCH_COPY: Record<AutomationSwitch, FieldCopy> = {
  ai_reply_enabled: { label: 'marketing.dmAutomation.enabled', hint: 'marketing.dmAutomation.enabledHint' },
  ai_reply_all_chats: { label: 'marketing.replyOptions.allChats', hint: 'marketing.replyOptions.allChatsHint' },
  ai_reply_new_chats: { label: 'marketing.dmAutomation.newChats', hint: 'marketing.dmAutomation.newChatsHint' },
  ai_reply_approval: { label: 'marketing.dmAutomation.approval', hint: 'marketing.dmAutomation.approvalHint' },
  follow_up_enabled: { label: 'marketing.dmAutomation.followUp', hint: 'marketing.dmAutomation.followUpHint' },
  auto_sentiment: { label: 'marketing.dmAutomation.autoSentiment', hint: 'marketing.dmAutomation.autoSentimentHint' },
  auto_map_leads: { label: 'marketing.dmAutomation.autoMap', hint: 'marketing.dmAutomation.autoMapHint' },
  auto_lead_from_hot: { label: 'marketing.dmAutomation.autoLead', hint: 'marketing.dmAutomation.autoLeadHint' },
};

export const NUMBER_COPY: Record<AutomationNumber, FieldCopy> = {
  ai_reply_delay_seconds: { label: 'marketing.dmAutomation.delay', hint: 'marketing.dmAutomation.delayHint' },
  ai_reply_chat_cap: { label: 'marketing.dmAutomation.chatCap', hint: 'marketing.dmAutomation.chatCapHint' },
  ai_reply_account_cap: { label: 'marketing.dmAutomation.accountCap', hint: 'marketing.dmAutomation.accountCapHint' },
  follow_up_hours: { label: 'marketing.dmAutomation.followUpHours', hint: 'marketing.dmAutomation.followUpHoursHint' },
  auto_close_days: { label: 'marketing.dmAutomation.closeDays', hint: 'marketing.dmAutomation.closeDaysHint' },
};

export const SCHEDULE_LABEL: Record<SocialAiReplySchedule, string> = {
  ALWAYS: 'marketing.dmAutomation.scheduleAlways',
  BETWEEN: 'marketing.dmAutomation.scheduleBetween',
  OUTSIDE: 'marketing.dmAutomation.scheduleOutside',
};

export const TONE_LABEL: Record<SocialAiReplyTone, string> = {
  FRIENDLY: 'marketing.dmAutomation.toneFriendly',
  PROFESSIONAL: 'marketing.dmAutomation.toneProfessional',
  PLAYFUL: 'marketing.dmAutomation.tonePlayful',
  CONCISE: 'marketing.dmAutomation.toneConcise',
};
