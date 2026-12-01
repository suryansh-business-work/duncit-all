import type { ResultOf } from '@graphql-typed-document-node/core';

import { activeField, activeText, toListColumns, type ListField } from '@/components/list-controls';
import { CALL_PROMPT_LANGUAGES } from '@/forms/call-prompt';
import type { CrmAppCallPromptsDocument } from '@/graphql/callPrompts';
import type { Translate } from '@/i18n/fallback';

export type PromptRow = ResultOf<
  typeof CrmAppCallPromptsDocument
>['crmCallPromptsTable']['rows'][number];

/** A prompt's language in words; one this app does not know shows as saved. */
export const promptLanguage = (t: Translate, value: string) => {
  const known = CALL_PROMPT_LANGUAGES.find((language) => language.value === value);
  return known ? t(known.labelKey) : value;
};

/** The portal's Static Content columns, as the server sorts and filters them (crmCallPromptsTable). */
export const promptFields = (t: Translate): ListField[] => [
  { field: 'name', label: t('shell.common.name'), type: 'text' },
  { field: 'language', label: t('crm.common.language'), type: 'text' },
  activeField(t),
  { field: 'created_at', label: t('shell.common.created'), type: 'date' },
];

export const promptColumns = (t: Translate) =>
  toListColumns<PromptRow>(promptFields(t), { is_active: (row) => activeText(t, row.is_active) });
