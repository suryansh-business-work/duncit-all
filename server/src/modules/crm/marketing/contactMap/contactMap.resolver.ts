import type { GraphQLContext } from '@context';
import type { TableQueryInput } from '@utils/table-query';
import { requireListAccess } from '../audienceList.access';
import { contactView } from '../crmAudience/crmAudience.access';
import { audienceContactService } from './audienceContact.service';

interface OfList {
  list_id: string;
}

export const contactMapResolvers = {
  AudienceList: {
    // Asked for by the lists page alone, so a dropdown pays nothing for it. Whoever got the list may read it.
    contact_map: (list: { id: string }) => audienceContactService.summary(list.id),
  },
  Query: {
    audienceContactMap: async (_p: unknown, { list_id }: OfList, ctx: GraphQLContext) => {
      await requireListAccess(ctx, list_id);
      return audienceContactService.opened(list_id);
    },
    audienceContactsTable: async (_p: unknown, { list_id, query }: OfList & { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      await requireListAccess(ctx, list_id);
      return audienceContactService.table(list_id, contactView(ctx), query);
    },
  },
  Mutation: {
    refreshAudienceContacts: async (_p: unknown, { list_id }: OfList, ctx: GraphQLContext) => {
      await requireListAccess(ctx, list_id);
      return audienceContactService.lookAgain(list_id);
    },
    markAudienceContactsSeen: async (_p: unknown, { list_id }: OfList, ctx: GraphQLContext) => {
      await requireListAccess(ctx, list_id);
      return audienceContactService.seen(list_id);
    },
  },
};
