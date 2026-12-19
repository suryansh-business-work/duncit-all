import { useState } from 'react';

import { CrmAppDeleteCallWorkflowDocument } from '@/graphql/callWorkflows';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorMessage } from '@/utils/errors';

interface Target {
  id: string;
  name: string;
}

/** Delete a workflow after a confirm; a failure stays in the dialog so it can be tried again. */
export function useWorkflowDelete(onDeleted: () => void) {
  const { t } = useTranslation();
  const [target, setTarget] = useState<Target | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = (next: Target | null) => {
    setError(null);
    setTarget(next);
  };
  const confirm = async () => {
    if (!target || busy) return;
    setBusy(true);
    setError(null);
    try {
      await gqlRequest(CrmAppDeleteCallWorkflowDocument, { id: target.id });
      setTarget(null);
      onDeleted();
    } catch (error_) {
      setError(errorMessage(error_, t('crmApp.common.saveFailed')));
    } finally {
      setBusy(false);
    }
  };
  return { target, busy, error, ask, confirm };
}

export type WorkflowDelete = ReturnType<typeof useWorkflowDelete>;
