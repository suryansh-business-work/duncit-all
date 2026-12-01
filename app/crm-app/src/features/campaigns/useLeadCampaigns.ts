import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { fireAndForget, logs } from '@duncit/logs';
import type { CampaignChannel, CampaignLeadType } from '@duncit/utils';

import {
  CrmAppLeadCampaignSummaryDocument,
  CrmAppLeadCampaignsDocument,
  type CrmAppLeadCampaignEventsDocument,
} from '@/graphql/leadCampaigns';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { usePagedSearch } from '@/hooks/usePagedSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { errorCode } from '@/utils/errors';

export type LeadCampaign = ResultOf<
  typeof CrmAppLeadCampaignsDocument
>['leadCampaigns']['rows'][number];
export type LeadCampaignEvent = ResultOf<
  typeof CrmAppLeadCampaignEventsDocument
>['leadCampaignEvents'][number];
export type LeadCampaignSummary = ResultOf<
  typeof CrmAppLeadCampaignSummaryDocument
>['leadCampaignSummary'];

/** Whose campaigns: a lead of any kind, or a WhatsApp lead. */
export interface CampaignPerson {
  lead_type: CampaignLeadType;
  lead_id: string;
}

const SCOPE = 'crm-app/LeadCampaigns';

/** Newest first, a campaign that slid onto the next page is in both: shown once. */
function eachOnce(rows: readonly LeadCampaign[]): LeadCampaign[] {
  return [...new Map(rows.map((row) => [row.id, row])).values()];
}

/**
 * One person's marketing campaigns, as the portal's Campaigns tab reads them:
 * the figures once, and the campaigns a page at a time, on every channel or
 * the one picked. A seat the server refuses is told so, not shown an error.
 */
export function useLeadCampaigns({ lead_type, lead_id }: CampaignPerson) {
  const { t } = useTranslation();
  const [channel, setChannel] = useState<CampaignChannel | null>(null);
  const [refused, setRefused] = useState(false);
  const summary = useGqlQuery(CrmAppLeadCampaignSummaryDocument, { lead_type, lead_id });
  const fetchPage = useCallback(
    async (page: number, pageSize: number) => {
      try {
        const { leadCampaigns } = await gqlRequest(CrmAppLeadCampaignsDocument, {
          lead_type,
          lead_id,
          channels: channel ? [channel] : null,
          query: { page, page_size: pageSize },
        });
        return leadCampaigns;
      } catch (error) {
        if (errorCode(error) !== 'FORBIDDEN') throw error;
        setRefused(true);
        return { rows: [], total: 0 };
      }
    },
    [lead_type, lead_id, channel],
  );
  const list = usePagedSearch<LeadCampaign>(fetchPage, {
    fallbackError: t('campaignHistory.loadFailed'),
    scope: SCOPE,
  });
  const retry = () =>
    fireAndForget(Promise.all([list.refresh(), summary.refetch()]), logs.crmApp, SCOPE, 'retry');
  return { summary, channel, setChannel, refused, list, rows: eachOnce(list.rows), retry };
}
