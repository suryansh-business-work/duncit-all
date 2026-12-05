import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { crmStagesToDrafts } from '@duncit/utils';
import {
  crmLeadStagesDefaults,
  makeCrmLeadStagesSchema,
  type CrmLeadStagesValues,
} from '@duncit/forms/schemas';

import type { LeadKind } from '@/features/leads/leadKinds';
import { CrmAppLeadStagesDocument } from '@/graphql/leadStages';
import type { CrmAppLeadStagesQuery } from '@/generated/graphql/graphql';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';

export type SavedStage = CrmAppLeadStagesQuery['crmLeadStages'][number];

/**
 * One lead type's stages: the saved list (with how many leads sit in each)
 * and the draft being edited — a react-hook-form form under the shared
 * @duncit/forms/schemas rules the portal and the server apply. A read that
 * comes back while there are unsaved changes never overwrites them.
 */
export function useLeadStagesForm(kind: LeadKind) {
  const { t } = useTranslation();
  const variables = useMemo(() => ({ entity_type: kind }), [kind]);
  const query = useGqlQuery(CrmAppLeadStagesDocument, variables, {
    fallbackError: t('crmFunnel.stages.loadFailed'),
  });
  const resolver = useMemo(
    () => formResolver<CrmLeadStagesValues>(makeCrmLeadStagesSchema(t)),
    [t],
  );
  const form = useForm<CrmLeadStagesValues>({
    resolver,
    defaultValues: crmLeadStagesDefaults([]),
  });
  const [saved, setSaved] = useState<readonly SavedStage[]>([]);
  const dirty = form.formState.isDirty;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const { reset } = form;

  /** The list as saved becomes the form's starting point (after a read or a save). */
  const load = useCallback(
    (stages: readonly SavedStage[]) => {
      setSaved(stages);
      reset(crmLeadStagesDefaults(crmStagesToDrafts(stages)));
    },
    [reset],
  );

  useEffect(() => {
    if (query.data && !dirtyRef.current) load(query.data.crmLeadStages);
  }, [query.data, load]);

  return {
    form,
    saved,
    dirty,
    load,
    loaded: query.data !== null,
    loading: query.loading,
    error: query.error,
    refetch: query.refetch,
  };
}
