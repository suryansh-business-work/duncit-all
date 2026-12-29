import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import { BOOST_SPEND_ROLES } from '../boost/boost.resolver';
import { adAcquisitionReport } from './acquisition.report';
import { metaAdCampaignsTable, metaAdsStatus } from './metaAds.service';
import { syncMetaAds } from './metaAds.sync';

/** The ad account's money is seen by the same people who may spend it. */
type Ctx = GraphQLContext;

export const metaAdsResolvers = {
  Query: {
    metaAdsStatus: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, BOOST_SPEND_ROLES);
      return metaAdsStatus();
    },
    metaAdCampaignsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: Ctx) => {
      requireRole(ctx, BOOST_SPEND_ROLES);
      return metaAdCampaignsTable(args.query);
    },
    adAcquisitionReport: (_p: unknown, args: { keyword: string }, ctx: Ctx) => {
      requireRole(ctx, BOOST_SPEND_ROLES);
      return adAcquisitionReport(args.keyword);
    },
  },
  Mutation: {
    syncMetaAds: async (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, BOOST_SPEND_ROLES);
      await syncMetaAds();
      return metaAdsStatus();
    },
  },
};
