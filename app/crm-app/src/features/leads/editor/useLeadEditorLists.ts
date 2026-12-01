import { useMemo } from 'react';
import { crmSortManagedOptions } from '@duncit/utils';

import type { ChoiceOption } from '@/components/ChoiceField';
import { CrmAppLeadEditorListsDocument } from '@/graphql/leadEditor';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import type { ConfigList } from './fields';

const NO_VARS = {};

/** The lists the lead editor's pickers offer. */
export interface LeadEditorLists {
  superCategories: ChoiceOption[];
  config: Readonly<Record<ConfigList, readonly string[]>>;
}

/** The portal's own reads: crmLeadConfig (every list) and the active super categories, by place then name. */
export function useLeadEditorLists(fallbackError: string) {
  const { data, error, refetch } = useGqlQuery(CrmAppLeadEditorListsDocument, NO_VARS, {
    fallbackError,
  });
  const lists = useMemo<LeadEditorLists | null>(() => {
    if (!data) return null;
    return {
      superCategories: crmSortManagedOptions(data.categories.filter((c) => c.is_active)).map(
        (c) => ({ value: c.id, label: c.name }),
      ),
      config: data.crmLeadConfig,
    };
  }, [data]);
  return { lists, error, refetch };
}
