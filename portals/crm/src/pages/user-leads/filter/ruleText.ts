import { formatDate } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { waGroupText, waRuleText, type WaFilterGroup, type WaFilterRule, type WaRuleWords } from '@duncit/utils';
import type { LeadFacets } from '../waLeads.gql';

const words = (t: Translate, facets: LeadFacets | null): WaRuleWords => ({ t, facets, formatDate: (iso) => formatDate(iso) });

/** One rule in words, e.g. "Group is any of Lucknow Foodies". */
export const ruleText = (rule: WaFilterRule, t: Translate, facets: LeadFacets | null): string => waRuleText(rule, words(t, facets));

/** A group in words, e.g. "Any of: City is any of Pune / Has replied is yes". */
export const groupText = (group: WaFilterGroup, t: Translate, facets: LeadFacets | null): string => waGroupText(group, words(t, facets));
