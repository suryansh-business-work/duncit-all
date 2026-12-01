import { useEffect, useMemo } from 'react';
import { logs } from '@duncit/logs';

import { CrmAppLeadOverviewDocument } from '@/graphql/leadTabs';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { kindOverview, templateValues } from './overview/kindOverview';
import { kindVars, type LeadTabProps } from './parts/tabTypes';

/** The kinds whose email templates are filled from the lead, as in the portal. */
const FILLED = new Set<string>(['VENUE_LEAD', 'HOST_LEAD']);

type Values = Readonly<Record<string, string>>;

/**
 * What an email template is filled with for this lead. The Overview tab hands
 * it up; a page opened straight on Ask AI reads the lead for it. Without it the
 * composer still fills the name and the address, so a failed read is only logged.
 */
export function useLeadTemplateValues({
  kind,
  id,
  lead,
  leadValues,
}: Readonly<Omit<LeadTabProps, 'onChanged'>>): Values | undefined {
  const variables = useMemo(() => kindVars(kind, id), [kind, id]);
  const { data, error } = useGqlQuery(CrmAppLeadOverviewDocument, variables, {
    skip: Boolean(leadValues) || !FILLED.has(kind),
  });
  useEffect(() => {
    if (error) logs.crmApp.warn('crm-app/useLeadTemplateValues', 'read', { error });
  }, [error]);
  const read = useMemo(() => {
    const overview = data ? kindOverview(kind, data) : null;
    return overview ? templateValues(overview, lead, lead.name) : undefined;
  }, [data, kind, lead]);
  return leadValues ?? read;
}
