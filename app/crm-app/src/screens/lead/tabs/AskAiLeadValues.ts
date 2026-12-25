import { useCallback, useEffect, useMemo } from 'react';
import { fireAndForget, logs } from '@duncit/logs';

import { CrmAppLeadOverviewDocument } from '@/graphql/leadTabs';
import { useOnRefreshSignal } from '@/hooks/refreshSignal';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import type { Lead } from '@/features/leads/useLead';
import { kindOverview, templateValues } from './overview/kindOverview';
import { kindVars, type LeadTabProps } from './parts/tabTypes';

/** The kinds whose email templates are filled from the lead, as in the portal. */
const FILLED = new Set<string>(['VENUE_LEAD', 'HOST_LEAD']);

type Values = Readonly<Record<string, string>>;

type Options = Readonly<
  Omit<LeadTabProps, 'onChanged' | 'lead'> & {
    /** Not loaded yet: there is nothing to fill from. */
    lead: Lead | null;
    /** The tab on screen reads the lead itself. */
    skip?: boolean;
    /** The page's refresh signal, for a caller above its provider. */
    signal?: number;
  }
>;

/**
 * What an email template is filled with for this lead. The Overview tab hands
 * it up; a page opened on any other tab reads the lead for it. Without it the
 * composer still fills the name and the address, so a failed read is only logged.
 */
export function useLeadTemplateValues({
  kind,
  id,
  lead,
  leadValues,
  skip,
  signal = 0,
}: Options): Values | undefined {
  const variables = useMemo(() => kindVars(kind, id), [kind, id]);
  const skipped = Boolean(skip || leadValues) || !FILLED.has(kind);
  const { data, error, refetch } = useGqlQuery(CrmAppLeadOverviewDocument, variables, {
    skip: skipped,
  });
  const reread = useCallback(() => {
    if (!skipped) fireAndForget(refetch(), logs.crmApp, 'crm-app/useLeadTemplateValues', 'refetch');
  }, [skipped, refetch]);
  useOnRefreshSignal(signal, reread);
  useEffect(() => {
    if (error) logs.crmApp.warn('crm-app/useLeadTemplateValues', 'read', { error });
  }, [error]);
  const read = useMemo(() => {
    const overview = data ? kindOverview(kind, data) : null;
    return overview && lead ? templateValues(overview, lead, lead.name) : undefined;
  }, [data, kind, lead]);
  return leadValues ?? read;
}
