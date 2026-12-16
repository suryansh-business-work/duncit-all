import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { vobizAuth } from '../vobiz/vobiz.config';
import { listVoipPresence } from '../vobiz/vobiz.presence';
import { testTelephonyApp } from './telephonyApps.probe';
import {
  attachTelephonyNumber,
  checkTelephonyApps,
  detachTelephonyNumber,
  importTelephonyApps,
  previewTelephonyApp,
  pushTelephonyApp,
  saveTelephonyApp,
  telephonyApps,
  telephonyNumbers,
  type TelephonyAppInput,
} from './telephonyApps.service';

/** The Tech portal's environment managers: the same people who hold the Vobiz credentials. */
export const TELEPHONY_APP_ROLES = ['SUPER_ADMIN', 'TECH_MANAGER'];

const tech = (ctx: GraphQLContext) => requireRole(ctx, TELEPHONY_APP_ROLES);

export const telephonyAppResolvers = {
  Query: {
    telephonyApps: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      tech(ctx);
      return telephonyApps();
    },
    previewTelephonyApp: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      tech(ctx);
      return previewTelephonyApp(args.id);
    },
    telephonyNumbers: (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      tech(ctx);
      return telephonyNumbers();
    },
    testTelephonyApp: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      tech(ctx);
      return testTelephonyApp(args.id);
    },
    crmVoipAgents: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      tech(ctx);
      return listVoipPresence((await vobizAuth())?.authId ?? '');
    },
  },
  Mutation: {
    saveTelephonyApp: (_p: unknown, args: { input: TelephonyAppInput }, ctx: GraphQLContext) => {
      tech(ctx);
      return saveTelephonyApp(args.input);
    },
    importTelephonyApps: (_p: unknown, _a: unknown, ctx: GraphQLContext) => importTelephonyApps(tech(ctx).id),
    checkTelephonyApps: (_p: unknown, _a: unknown, ctx: GraphQLContext) => checkTelephonyApps(tech(ctx).id),
    pushTelephonyApp: (_p: unknown, args: { id: string; confirm?: boolean | null }, ctx: GraphQLContext) => pushTelephonyApp(args.id, args.confirm, tech(ctx).id),
    attachTelephonyNumber: (_p: unknown, args: { number: string; app_id: string; confirm?: boolean | null }, ctx: GraphQLContext) => {
      tech(ctx);
      return attachTelephonyNumber(args.number, args.app_id, args.confirm);
    },
    detachTelephonyNumber: (_p: unknown, args: { number: string; confirm?: boolean | null }, ctx: GraphQLContext) => {
      tech(ctx);
      return detachTelephonyNumber(args.number, args.confirm);
    },
  },
};
