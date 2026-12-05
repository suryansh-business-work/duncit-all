import type { Translate } from '../i18n';
import type { BotNumber } from '../types';

/** How a bot number reads in a picker: its name, and the phone once it has one. */
export const numberLabel = (number: Pick<BotNumber, 'label' | 'phone'>, t: Translate): string =>
  number.phone ? t('ai.automation.bot.numberLabel', { vars: { label: number.label, phone: number.phone } }) : number.label;
