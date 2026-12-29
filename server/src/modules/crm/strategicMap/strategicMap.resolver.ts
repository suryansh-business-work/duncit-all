import type { GraphQLContext } from '@context';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { strategicReader, strategicWriter } from '@modules/crm/strategic/strategic.access';
import { STRATEGIC_FLAG, type StrategicType } from '@modules/crm/strategic/strategic.constants';
import type { ExportFormat } from '@modules/crm/strategic/strategic.export';
import { staffFirst } from '@modules/crm/strategic/strategic.resolver';
import { gateResolvers } from '@modules/platform/settings/featureFlag.gate';
import type { TableQueryInput } from '@utils/table-query';
import { strategicMapService as service, type NearbyShortlistInput } from './strategicMap.service';

/**
 * Strategic Nearby Mapping API, for the Onboarding portal, the CRM, the CRM
 * app and MCP alike. City admins read their own city; addresses, contacts,
 * files and every change need an onboarding or CRM manager.
 */

interface Around {
  anchor_id: string;
}
interface Listing extends Around {
  query?: TableQueryInput | null;
}
interface Pair extends Around {
  record_id: string;
}

const resolvers = {
  Query: {
    strategicNearbyAnchorsTable: (_p: unknown, args: { type: StrategicType; query?: TableQueryInput | null }, ctx: GraphQLContext) => service.anchors(strategicReader(ctx), args.type, args.query),
    strategicNearbyMap: (_p: unknown, args: Around, ctx: GraphQLContext) => service.map(strategicReader(ctx), args.anchor_id),
    strategicNearbyForLead: (_p: unknown, args: { lead_type: CrmLeadEntityType; lead_id: string }, ctx: GraphQLContext) => service.forLead(strategicReader(ctx), args.lead_type, args.lead_id),
    strategicNearbyCentres: (_p: unknown, args: Around & { refresh?: boolean | null }, ctx: GraphQLContext) => service.centres(strategicWriter(ctx), args.anchor_id, args.refresh === true),
    strategicNearbyMatchesTable: (_p: unknown, args: Listing, ctx: GraphQLContext) => service.matches(strategicReader(ctx), args.anchor_id, args.query),
    strategicNearbyMapPins: (_p: unknown, args: Listing, ctx: GraphQLContext) => service.pins(strategicReader(ctx), args.anchor_id, args.query),
    strategicNearbyAreaUsersTable: (_p: unknown, args: Listing, ctx: GraphQLContext) => service.areaUsers(strategicWriter(ctx), args.anchor_id, args.query),
    strategicNearbyContact: (_p: unknown, args: Pair, ctx: GraphQLContext) => service.contact(strategicWriter(ctx), args.anchor_id, args.record_id),
    strategicNearbyScore: (_p: unknown, args: Pair, ctx: GraphQLContext) => service.score(strategicReader(ctx), args.anchor_id, args.record_id),
    strategicNearbyExport: (_p: unknown, args: Listing & { format: ExportFormat }, ctx: GraphQLContext) => service.export(strategicWriter(ctx), args.anchor_id, args.format, args.query),
    strategicNearbyShortlists: (_p: unknown, args: Around, ctx: GraphQLContext) => service.shortlists(strategicReader(ctx), args.anchor_id),
    strategicNearbySettings: () => service.settings(),
  },
  Mutation: {
    findStrategicNearby: (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => service.find(strategicWriter(ctx), args.input),
    refreshStrategicNearby: (_p: unknown, args: Around, ctx: GraphQLContext) => service.refresh(strategicWriter(ctx), args.anchor_id),
    resolveStrategicNearbyCentre: (_p: unknown, args: Around & { centre_key?: string | null }, ctx: GraphQLContext) =>
      service.resolveCentre(strategicWriter(ctx), args.anchor_id, args.centre_key ?? null),
    measureStrategicNearby: (_p: unknown, args: Around & { record_ids: string[] }, ctx: GraphQLContext) => service.measure(strategicWriter(ctx), args.anchor_id, args.record_ids),
    readStrategicNearbyPdf: (_p: unknown, args: Around & { base64: string }, ctx: GraphQLContext) => service.readPdf(strategicWriter(ctx), args.anchor_id, args.base64),
    saveStrategicNearbyShortlist: (_p: unknown, args: { input: NearbyShortlistInput }, ctx: GraphQLContext) => service.saveShortlist(strategicWriter(ctx), args.input),
    updateStrategicNearbySettings: (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => service.saveSettings(strategicWriter(ctx), args.input),
  },
};

const gated = gateResolvers(resolvers, STRATEGIC_FLAG);

export const strategicMapResolvers = { Query: staffFirst(gated.Query), Mutation: staffFirst(gated.Mutation) };
