import type { RhfSelectOption } from '@duncit/forms';
import type { Translate } from '@duncit/shell';
import { REPLY_LANGUAGES, type ReplyPurpose, type SocialReplyBasis, type SocialReplyLanguage } from './reply-options.types';

/** The reply options mapped to their Localization keys, written out in full so the translation gate can see each one is used. */
export const LANGUAGE_LABEL: Record<SocialReplyLanguage, string> = {
  AUTO: 'marketing.replyOptions.languageAuto',
  ENGLISH: 'marketing.replyOptions.languageEnglish',
  HINDI: 'marketing.replyOptions.languageHindi',
  HINGLISH: 'marketing.replyOptions.languageHinglish',
  BENGALI: 'marketing.replyOptions.languageBengali',
  GUJARATI: 'marketing.replyOptions.languageGujarati',
  KANNADA: 'marketing.replyOptions.languageKannada',
  MALAYALAM: 'marketing.replyOptions.languageMalayalam',
  MARATHI: 'marketing.replyOptions.languageMarathi',
  ODIA: 'marketing.replyOptions.languageOdia',
  PUNJABI: 'marketing.replyOptions.languagePunjabi',
  TAMIL: 'marketing.replyOptions.languageTamil',
  TELUGU: 'marketing.replyOptions.languageTelugu',
  URDU: 'marketing.replyOptions.languageUrdu',
};

export const BASIS_COPY: Record<SocialReplyBasis, { label: string; hint: string }> = {
  HISTORY: { label: 'marketing.replyOptions.history', hint: 'marketing.replyOptions.historyHint' },
  PROMPT: { label: 'marketing.replyOptions.prompt', hint: 'marketing.replyOptions.promptBasisHint' },
};

interface PurposeCopy {
  title: string;
  /** Said before the choice, when it lets the AI write to people by itself. */
  notice?: string;
  promptHint: string;
  submit: string;
}

export const PURPOSE_COPY: Record<ReplyPurpose, PurposeCopy> = {
  SUGGEST: { title: 'marketing.replyOptions.suggestTitle', promptHint: 'marketing.replyOptions.suggestPromptHint', submit: 'marketing.replyOptions.suggestSubmit' },
  AUTO_REPLY: { title: 'marketing.chats.autoReplyConfirmTitle', notice: 'marketing.chats.autoReplyConfirm', promptHint: 'marketing.replyOptions.autoPromptHint', submit: 'marketing.chats.autoReplyConfirmYes' },
  CHANGE_AUTO_REPLY: { title: 'marketing.replyOptions.changeTitle', promptHint: 'marketing.replyOptions.autoPromptHint', submit: 'shell.common.save' },
};

/** A language by name. Auto-detect says what it found, so nobody has to guess what it will write in. */
export const languageLabel = (t: Translate, language: SocialReplyLanguage, detected: SocialReplyLanguage | null): string =>
  language === 'AUTO' && detected ? t('marketing.replyOptions.languageDetected', { vars: { language: t(LANGUAGE_LABEL[detected]) } }) : t(LANGUAGE_LABEL[language]);

export const languageOptions = (t: Translate, detected: SocialReplyLanguage | null): RhfSelectOption[] =>
  REPLY_LANGUAGES.map((value) => ({ value, label: languageLabel(t, value, detected) }));
