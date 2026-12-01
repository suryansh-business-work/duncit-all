import type { Translate } from '@/i18n/fallback';

export interface BotCopy {
  name: string;
  description: string;
  greeting: string;
  starters: string[];
}

/**
 * What a bot is called, in the reader's language. The server says which bots
 * exist; a bot this app has no words for yet is not listed, as in the portal:
 * a row titled with a raw key helps nobody.
 */
export function botCopy(t: Translate, botKey: string): BotCopy | null {
  if (botKey !== 'navigation') return null;
  return {
    name: t('shell.askBot.bots.navigation.name'),
    description: t('shell.askBot.bots.navigation.description'),
    greeting: t('shell.askBot.bots.navigation.greeting'),
    starters: [
      t('shell.askBot.bots.navigation.suggestion1'),
      t('shell.askBot.bots.navigation.suggestion2'),
      t('shell.askBot.bots.navigation.suggestion3'),
    ],
  };
}
