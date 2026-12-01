import { formatDate } from '@duncit/app-settings';
import type { OpenAiModelWarning, OpenAiModelWarningCode } from '@duncit/gql-types';
import { formatMoney } from '@duncit/utils';
import type { Translate } from '../i18n/fallback';
import type { ModelView } from './queries';

type Priced = Pick<ModelView, 'input_per_1m' | 'output_per_1m' | 'per_minute' | 'per_1m_chars'>;
type Warning = Pick<OpenAiModelWarning, 'code' | 'date' | 'successor' | 'days'>;

/** OpenAI bills in USD; its smallest rates need more decimals to be read. */
export const modelUsd = (value: number): string => formatMoney(value, { symbol: '$', decimals: value > 0 && value < 0.1 ? 4 : 2 });

/** What a model costs, in the unit it is billed in. */
export function priceText(model: Priced, t: Translate): string {
  const { input_per_1m: input, output_per_1m: output, per_minute: minute, per_1m_chars: chars } = model;
  if (typeof input === 'number' && typeof output === 'number') return t('shell.aiModels.priceTokens', { vars: { input: modelUsd(input), output: modelUsd(output) } });
  if (typeof minute === 'number') return t('shell.aiModels.priceMinute', { vars: { price: modelUsd(minute) } });
  if (typeof chars === 'number') return t('shell.aiModels.priceChars', { vars: { price: modelUsd(chars) } });
  if (typeof input === 'number') return t('shell.aiModels.priceInput', { vars: { input: modelUsd(input) } });
  return t('shell.aiModels.priceUnknown');
}

const SEVERITY: Record<OpenAiModelWarningCode, 'error' | 'warning' | 'info'> = {
  SHUT_DOWN: 'error',
  NOT_AVAILABLE: 'error',
  HIGH_COST: 'warning',
  SHUTDOWN_SOON: 'warning',
  HIGH_EFFORT: 'warning',
  UNPRICED: 'info',
  PREVIEW: 'info',
};

export const warningSeverity = (code: OpenAiModelWarningCode): 'error' | 'warning' | 'info' => SEVERITY[code];

/** A few words for a chip. */
export function warningLabel(code: OpenAiModelWarningCode, t: Translate): string {
  switch (code) {
    case 'HIGH_COST':
      return t('shell.aiModels.warn.highCost');
    case 'HIGH_EFFORT':
      return t('shell.aiModels.warn.highEffort');
    case 'SHUTDOWN_SOON':
      return t('shell.aiModels.warn.shutdownSoon');
    case 'SHUT_DOWN':
      return t('shell.aiModels.warn.shutDown');
    case 'NOT_AVAILABLE':
      return t('shell.aiModels.warn.notAvailable');
    case 'UNPRICED':
      return t('shell.aiModels.warn.unpriced');
    default:
      return t('shell.aiModels.warn.preview');
  }
}

/** OpenAI's effort names, as a person reads them. One it adds later shows under its own name. */
export function effortLabel(effort: string, t: Translate): string {
  switch (effort) {
    case 'none':
      return t('shell.aiModels.effort.none');
    case 'minimal':
      return t('shell.aiModels.effort.minimal');
    case 'low':
      return t('shell.aiModels.effort.low');
    case 'medium':
      return t('shell.aiModels.effort.medium');
    case 'high':
      return t('shell.aiModels.effort.high');
    case 'xhigh':
      return t('shell.aiModels.effort.xhigh');
    case 'max':
      return t('shell.aiModels.effort.max');
    default:
      return effort;
  }
}

const replacement = (successor: string | null | undefined, t: Translate): string => (successor ? ` ${t('shell.aiModels.warn.successor', { vars: { model: successor } })}` : '');

function highCost(model: ModelView, t: Translate): string {
  const price = priceText(model, t);
  const times = model.times_default;
  if (typeof times === 'number' && times > 1) return t('shell.aiModels.warn.highCostTimes', { vars: { price, times } });
  return t('shell.aiModels.warn.highCostText', { vars: { price } });
}

/** The whole sentence: what is wrong, since when, and what to use instead. */
export function warningText(warning: Warning, model: ModelView, t: Translate): string {
  const date = formatDate(warning.date ?? '');
  switch (warning.code) {
    case 'HIGH_COST':
      return highCost(model, t);
    case 'HIGH_EFFORT':
      return t('shell.aiModels.warn.highEffortText', { vars: { effort: effortLabel(model.effort, t) } });
    case 'SHUTDOWN_SOON':
      return t('shell.aiModels.warn.shutdownSoonText', { vars: { date, days: warning.days ?? 0 } }) + replacement(warning.successor, t);
    case 'SHUT_DOWN':
      return t('shell.aiModels.warn.shutDownText', { vars: { date } }) + replacement(warning.successor, t);
    case 'NOT_AVAILABLE':
      return t('shell.aiModels.warn.notAvailableText') + replacement(warning.successor, t);
    case 'UNPRICED':
      return t('shell.aiModels.warn.unpricedText');
    default:
      return t('shell.aiModels.warn.previewText');
  }
}
