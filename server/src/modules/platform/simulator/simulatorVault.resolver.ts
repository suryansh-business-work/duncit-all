import type { GraphQLContext } from '@context';
import type { TableQueryInput } from '@utils/table-query';
import { assertCan, requireSimulator, type SimulatorActor } from './access/simulatorAccess.service';
import type { SimulatorEnvironment, SimulatorPermission } from './simulator.constants';
import { simulatorSessionService } from './sessions/simulatorSession.service';
import { forbidden } from './simulator.errors';
import { credentialEntryOf } from './vault/simulatorAccount.entry';
import { simulatorAccountService } from './vault/simulatorAccount.service';
import { testAccountSignIn } from './vault/simulatorAccount.test-login';

type Parent = unknown;
interface ById { id: string }
interface Input { input: unknown }

/**
 * The vault's writes are a person's, in the console. They are not MCP tools
 * (catalog/categories.ts files the module under nothing) and the permissions
 * they ask for are ones an AI never holds; this is the third lock.
 */
async function requirePerson(ctx: GraphQLContext, permission: SimulatorPermission, operation: string): Promise<SimulatorActor> {
  const actor = await requireSimulator(ctx, permission, operation);
  if (actor.kind !== 'HUMAN') throw forbidden('Only a person can change the account vault.', 'HUMAN_ONLY');
  return actor;
}

export const simulatorAccountResolvers = {
  Query: {
    simulatorAccounts: async (_p: Parent, args: { application_key: string; environment: SimulatorEnvironment }, ctx: GraphQLContext) =>
      simulatorAccountService.eligible(args.application_key, args.environment, await requireSimulator(ctx, 'simulator.credentials.view_metadata', 'simulatorAccounts')),
    simulatorAccount: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorAccountService.get(args.id, await requireSimulator(ctx, 'simulator.credentials.view_metadata', 'simulatorAccount')),
    simulatorAccountsTable: async (_p: Parent, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) =>
      simulatorAccountService.table(args.query, await requireSimulator(ctx, 'simulator.credentials.view_metadata', 'simulatorAccountsTable')),
    // Only a link: the person who opens it still needs simulator.credentials.create in the portal.
    simulatorAddAccountLink: async (_p: Parent, args: { application_key: string; environment: SimulatorEnvironment }, ctx: GraphQLContext) => {
      await requireSimulator(ctx, 'simulator.credentials.view_metadata', 'simulatorAddAccountLink');
      return credentialEntryOf(args.application_key, args.environment);
    },
  },
};

export const simulatorVaultResolvers = {
  Query: {
    simulatorVaultStatus: async (_p: Parent, _a: unknown, ctx: GraphQLContext) => {
      await requirePerson(ctx, 'simulator.credentials.rotate', 'simulatorVaultStatus');
      return simulatorAccountService.keyStatus();
    },
  },

  Mutation: {
    createSimulatorAccount: async (_p: Parent, args: Input, ctx: GraphQLContext) =>
      simulatorAccountService.create(args.input, await requirePerson(ctx, 'simulator.credentials.create', 'createSimulatorAccount')),
    updateSimulatorAccount: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) =>
      simulatorAccountService.update(args.id, args.input, await requirePerson(ctx, 'simulator.credentials.update', 'updateSimulatorAccount')),
    setSimulatorAccountAccess: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) => {
      const actor = await requirePerson(ctx, 'simulator.credentials.manage_access', 'setSimulatorAccountAccess');
      const account = await simulatorAccountService.setAccess(args.id, args.input, actor);
      await simulatorSessionService.closeForAccount(args.id, actor);
      return account;
    },
    rotateSimulatorAccount: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) =>
      simulatorAccountService.rotate(args.id, args.input, await requirePerson(ctx, 'simulator.credentials.rotate', 'rotateSimulatorAccount')),
    revokeSimulatorAccount: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) => {
      const actor = await requirePerson(ctx, 'simulator.credentials.revoke', 'revokeSimulatorAccount');
      const account = await simulatorAccountService.revoke(args.id, args.input, actor);
      await simulatorSessionService.closeForAccount(args.id, actor);
      return account;
    },
    // It opens a browser, so it needs what opening one needs.
    testSimulatorAccount: async (_p: Parent, args: ById, ctx: GraphQLContext) => {
      const actor = await requirePerson(ctx, 'simulator.credentials.use', 'testSimulatorAccount');
      await assertCan(actor, 'simulator.launch', 'testSimulatorAccount');
      return testAccountSignIn(args.id, actor);
    },
    resealSimulatorVault: async (_p: Parent, _a: unknown, ctx: GraphQLContext) =>
      simulatorAccountService.reseal(await requirePerson(ctx, 'simulator.credentials.rotate', 'resealSimulatorVault')),
  },
};
