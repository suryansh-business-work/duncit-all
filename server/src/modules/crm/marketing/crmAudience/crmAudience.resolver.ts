import type { GraphQLContext } from '@context';
import type { TableQueryInput } from '@utils/table-query';
import { audienceListService, type CrmAudienceListInput } from '../audienceList.service';
import { audienceContactService } from '../contactMap/audienceContact.service';
import { contactView, readsContacts, requireCrmAudience } from './crmAudience.access';
import { removeAudienceMembers, type MemberSelectionInput } from './crmAudience.removal';
import { crmAudienceService } from './crmAudience.service';
import type { DefinitionInput } from './crmAudience.validate';

export const crmAudienceResolvers = {
  Query: {
    crmAudienceFields: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireCrmAudience(ctx);
      return crmAudienceService.fields();
    },
    crmAudiencePreview: (_p: unknown, args: { definition: DefinitionInput }, ctx: GraphQLContext) => {
      requireCrmAudience(ctx);
      return crmAudienceService.preview(args.definition);
    },
    crmAudiencePreviewTable: (_p: unknown, args: { definition: DefinitionInput; query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireCrmAudience(ctx);
      return crmAudienceService.previewTable(args.definition, readsContacts(ctx), args.query);
    },
    crmAudienceMembersTable: async (_p: unknown, args: { list_id: string; query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireCrmAudience(ctx);
      const page = await audienceListService.crmMembersTable(args.list_id, readsContacts(ctx), args.query);
      return audienceContactService.onMembers(page, args.list_id, contactView(ctx));
    },
    crmAudienceCounts: (_p: unknown, args: { list_id: string }, ctx: GraphQLContext) => {
      requireCrmAudience(ctx);
      return audienceListService.crmCounts(args.list_id);
    },
  },
  Mutation: {
    createCrmAudienceList: (_p: unknown, args: { input: CrmAudienceListInput }, ctx: GraphQLContext) => {
      const user = requireCrmAudience(ctx);
      return audienceListService.createCrm(args.input, user.id);
    },
    removeCrmAudienceMembers: (_p: unknown, args: { list_id: string; selection: MemberSelectionInput; expected: number }, ctx: GraphQLContext) => {
      const user = requireCrmAudience(ctx);
      return removeAudienceMembers(args.list_id, args.selection, args.expected, user.id);
    },
  },
};
