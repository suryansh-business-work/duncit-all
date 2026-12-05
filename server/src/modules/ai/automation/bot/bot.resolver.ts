import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { isMcpContext } from '@modules/platform/uploadedFile/uploadedFile.origin';
import type { TableQueryInput } from '@utils/table-query';
import {
  listAisensyAccounts,
  removeAisensyAccount,
  saveAisensyAccount,
  type SaveAisensyAccountInput,
} from '@modules/platform/aisensy/aisensy.accounts';
import { WHATSAPP_PROVIDERS, type WhatsappProvider } from '../automation.model';
import { AUTOMATION_ROLES } from '../automation.resolver';
import { toPubFlow } from '../automation.service';
import { botNumbers, checkAisensyNumber } from './bot.numbers';
import { botEventsTable } from './bot.events';
import { botMcpCallsTable, botSessionsTable } from './bot.sessions';
import { pauseChat, releaseChat } from './bot.state';
import { setBotNumbers } from './bot.control';

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

const providerArg = (value: string): WhatsappProvider => {
  const provider = WHATSAPP_PROVIDERS.find((candidate) => candidate === value);
  if (!provider) throw badInput('Pick AiSensy or OpenWA');
  return provider;
};

const actorOf = (ctx: GraphQLContext) => requireRole(ctx, AUTOMATION_ROLES).email ?? '';

const contactArg = (raw: string): string => {
  const digits = raw.replaceAll(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) throw badInput('Give the contact as digits with the country code');
  return digits;
};

type ProviderArgs = { provider: string; query?: TableQueryInput | null };
type ChatArgs = { provider: string; account_key: string; contact: string };

export const whatsappBotResolvers = {
  Query: {
    whatsappBotNumbers: (_p: unknown, args: { provider: string }, ctx: GraphQLContext) => {
      requireRole(ctx, AUTOMATION_ROLES);
      return botNumbers(providerArg(args.provider));
    },
    aisensyNumbers: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, AUTOMATION_ROLES);
      return listAisensyAccounts();
    },
    whatsappBotEventsTable: (_p: unknown, args: ProviderArgs, ctx: GraphQLContext) => {
      requireRole(ctx, AUTOMATION_ROLES);
      return botEventsTable(providerArg(args.provider), args.query);
    },
    whatsappBotSessionsTable: (_p: unknown, args: ProviderArgs, ctx: GraphQLContext) => {
      requireRole(ctx, AUTOMATION_ROLES);
      return botSessionsTable(providerArg(args.provider), args.query);
    },
    whatsappBotMcpCallsTable: (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, AUTOMATION_ROLES);
      return botMcpCallsTable(args.query);
    },
  },
  Mutation: {
    saveAisensyNumber: (_p: unknown, args: { input: SaveAisensyAccountInput }, ctx: GraphQLContext) => {
      const actor = actorOf(ctx);
      // A key typed into an AI chat is a key in a transcript: keys are entered by a person, in the portal.
      if (isMcpContext(ctx) && (args.input.api_key?.trim() || args.input.project_api_key?.trim())) {
        throw new GraphQLError('AiSensy keys are entered by a person in Agents › AiSensy › Numbers, never over MCP', {
          extensions: { code: 'FORBIDDEN' },
        });
      }
      return saveAisensyAccount(args.input, actor);
    },
    removeAisensyNumber: (_p: unknown, args: { key: string }, ctx: GraphQLContext) => {
      requireRole(ctx, AUTOMATION_ROLES);
      return removeAisensyAccount(args.key);
    },
    checkAisensyNumber: (_p: unknown, args: { key: string }, ctx: GraphQLContext) => {
      requireRole(ctx, AUTOMATION_ROLES);
      return checkAisensyNumber(args.key);
    },
    setWhatsappBotNumbers: async (_p: unknown, args: { flow_id: string; numbers: string[] }, ctx: GraphQLContext) =>
      toPubFlow(await setBotNumbers(args.flow_id, args.numbers, actorOf(ctx))),
    pauseWhatsappBotChat: async (
      _p: unknown,
      args: ChatArgs & { hours: number; reason?: string | null },
      ctx: GraphQLContext
    ) => {
      const actor = actorOf(ctx);
      const ref = { provider: providerArg(args.provider), account_key: args.account_key, contact_key: contactArg(args.contact) };
      const until = await pauseChat(ref, args.hours, args.reason?.trim() || `Paused by ${actor || 'a person'}`);
      return until.toISOString();
    },
    releaseWhatsappBotChat: (_p: unknown, args: ChatArgs, ctx: GraphQLContext) => {
      const actor = actorOf(ctx);
      return releaseChat({ provider: providerArg(args.provider), account_key: args.account_key, contact_key: contactArg(args.contact) }, actor);
    },
  },
};
