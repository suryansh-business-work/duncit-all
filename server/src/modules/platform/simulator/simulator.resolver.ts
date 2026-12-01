import type { GraphQLContext } from '@context';
import type { TableQueryInput } from '@utils/table-query';
import { requireSimulator, simulatorAccessService } from './access/simulatorAccess.service';
import { simulatorEventService } from './events/simulatorEvent.service';
import { simulatorApplicationService } from './registry/simulatorApplication.service';
import { simulatorDeviceService } from './registry/simulatorDevice.service';
import { draftFromSession } from './scenarios/simulatorScenario.draft';
import { simulatorScenarioRunner } from './scenarios/simulatorScenario.runner';
import { simulatorScenarioService } from './scenarios/simulatorScenario.service';
import { simulatorSessionService } from './sessions/simulatorSession.service';
import { liveSessions, sessionsTable } from './sessions/simulatorSession.store';
import { simulatorStepsService } from './sessions/simulatorSteps';
import { simulatorSettingsService } from './settings/simulatorSettings.service';
import type { LogCategory, SimulatorEnvironment } from './simulator.constants';
import { simulatorOverview, type OverviewFilter } from './simulatorOverview.service';

/**
 * Every field starts with its permission, before anything is read: an account
 * that may not ask is told so whatever it asked about.
 */

type Parent = unknown;
interface ById { id: string }
interface BySession { session_id: string }
interface Input { input: unknown }
interface Table { query?: TableQueryInput | null }

export const simulatorResolvers = {
  Query: {
    mySimulatorAccess: async (_p: Parent, _a: unknown, ctx: GraphQLContext) =>
      simulatorAccessService.mine(await requireSimulator(ctx, 'simulator.view', 'mySimulatorAccess')),
    simulatorOverview: async (_p: Parent, args: OverviewFilter, ctx: GraphQLContext) =>
      simulatorOverview(args, await requireSimulator(ctx, 'simulator.view', 'simulatorOverview')),
    simulatorApplications: async (_p: Parent, args: { environment?: SimulatorEnvironment | null }, ctx: GraphQLContext) =>
      simulatorApplicationService.launchable(await requireSimulator(ctx, 'simulator.view', 'simulatorApplications'), args.environment),
    simulatorEnvironments: async (_p: Parent, _a: unknown, ctx: GraphQLContext) =>
      simulatorApplicationService.environments(await requireSimulator(ctx, 'simulator.view', 'simulatorEnvironments')),
    simulatorApplicationsTable: async (_p: Parent, args: Table, ctx: GraphQLContext) => {
      await requireSimulator(ctx, 'simulator.settings.manage', 'simulatorApplicationsTable');
      return simulatorApplicationService.table(args.query);
    },
    simulatorDevices: async (_p: Parent, _a: unknown, ctx: GraphQLContext) => {
      await requireSimulator(ctx, 'simulator.view', 'simulatorDevices');
      return simulatorDeviceService.list();
    },
    simulatorDevice: async (_p: Parent, args: ById, ctx: GraphQLContext) => {
      await requireSimulator(ctx, 'simulator.view', 'simulatorDevice');
      return simulatorDeviceService.get(args.id);
    },
    simulatorDevicesTable: async (_p: Parent, args: Table, ctx: GraphQLContext) => {
      await requireSimulator(ctx, 'simulator.view', 'simulatorDevicesTable');
      return simulatorDeviceService.table(args.query);
    },
    simulatorSession: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorSessionService.get(args.id, await requireSimulator(ctx, 'simulator.view', 'simulatorSession')),
    simulatorLiveState: async (_p: Parent, args: BySession, ctx: GraphQLContext) =>
      simulatorSessionService.live(args.session_id, await requireSimulator(ctx, 'simulator.view', 'simulatorLiveState')),
    simulatorLiveSessions: async (_p: Parent, _a: unknown, ctx: GraphQLContext) =>
      liveSessions(await requireSimulator(ctx, 'simulator.view', 'simulatorLiveSessions')),
    simulatorSessionsTable: async (_p: Parent, args: Table, ctx: GraphQLContext) =>
      sessionsTable(args.query, await requireSimulator(ctx, 'simulator.view', 'simulatorSessionsTable')),
    simulatorSnapshot: async (_p: Parent, args: BySession, ctx: GraphQLContext) =>
      simulatorStepsService.snapshot(args.session_id, await requireSimulator(ctx, 'simulator.interact', 'simulatorSnapshot')),
    simulatorScreenshot: async (_p: Parent, args: BySession, ctx: GraphQLContext) => {
      const actor = await requireSimulator(ctx, 'simulator.interact', 'simulatorScreenshot');
      const image = await simulatorStepsService.screenshot(args.session_id, actor);
      return { data_url: `data:image/jpeg;base64,${image.toString('base64')}` };
    },
    simulatorScenario: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorScenarioService.get(args.id, await requireSimulator(ctx, 'simulator.view', 'simulatorScenario')),
    simulatorScenariosTable: async (_p: Parent, args: Table, ctx: GraphQLContext) =>
      simulatorScenarioService.table(args.query, await requireSimulator(ctx, 'simulator.view', 'simulatorScenariosTable')),
    simulatorScenarioVersions: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorScenarioService.versions(args.id, await requireSimulator(ctx, 'simulator.view', 'simulatorScenarioVersions')),
    validateSimulatorScenario: async (_p: Parent, args: Input, ctx: GraphQLContext) => {
      await requireSimulator(ctx, 'simulator.automation.execute', 'validateSimulatorScenario');
      return simulatorScenarioService.check(args.input);
    },
    simulatorScenarioDraft: async (_p: Parent, args: BySession, ctx: GraphQLContext) =>
      draftFromSession(args.session_id, await requireSimulator(ctx, 'simulator.automation.execute', 'simulatorScenarioDraft')),
    simulatorExecution: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorScenarioRunner.get(args.id, await requireSimulator(ctx, 'simulator.view', 'simulatorExecution')),
    simulatorExecutionsTable: async (_p: Parent, args: Table, ctx: GraphQLContext) =>
      simulatorScenarioRunner.table(args.query, await requireSimulator(ctx, 'simulator.view', 'simulatorExecutionsTable')),
    simulatorLogsTable: async (_p: Parent, args: Table & { category?: LogCategory | null }, ctx: GraphQLContext) =>
      simulatorEventService.table(args.category, args.query, await requireSimulator(ctx, 'simulator.logs.view', 'simulatorLogsTable')),
    simulatorSessionTimeline: async (_p: Parent, args: BySession, ctx: GraphQLContext) =>
      simulatorEventService.timeline(args.session_id, await requireSimulator(ctx, 'simulator.logs.view', 'simulatorSessionTimeline')),
    simulatorLogsCsv: async (_p: Parent, args: { category?: LogCategory | null }, ctx: GraphQLContext) =>
      simulatorEventService.csv(args.category, await requireSimulator(ctx, 'simulator.logs.view', 'simulatorLogsCsv')),
    simulatorAccessOverview: async (_p: Parent, _a: unknown, ctx: GraphQLContext) => {
      await requireSimulator(ctx, 'simulator.credentials.manage_access', 'simulatorAccessOverview');
      return simulatorAccessService.overview();
    },
    simulatorSettings: async (_p: Parent, _a: unknown, ctx: GraphQLContext) => {
      await requireSimulator(ctx, 'simulator.view', 'simulatorSettings');
      return simulatorSettingsService.get();
    },
  },

  Mutation: {
    createSimulatorSession: async (_p: Parent, args: Input, ctx: GraphQLContext) =>
      simulatorSessionService.launch(args.input, await requireSimulator(ctx, 'simulator.launch', 'createSimulatorSession')),
    authenticateSimulatorSession: async (_p: Parent, args: BySession & { account_id: string }, ctx: GraphQLContext) =>
      simulatorSessionService.authenticate(args.session_id, args.account_id, await requireSimulator(ctx, 'simulator.credentials.use', 'authenticateSimulatorSession')),
    confirmSimulatorAuthentication: async (_p: Parent, args: BySession, ctx: GraphQLContext) =>
      simulatorSessionService.confirmSignIn(args.session_id, await requireSimulator(ctx, 'simulator.credentials.use', 'confirmSimulatorAuthentication')),
    closeSimulatorSession: async (_p: Parent, args: BySession, ctx: GraphQLContext) =>
      simulatorSessionService.close(args.session_id, await requireSimulator(ctx, 'simulator.launch', 'closeSimulatorSession')),
    humanTakeoverSimulator: async (_p: Parent, args: BySession, ctx: GraphQLContext) =>
      simulatorSessionService.setControl(args.session_id, 'HUMAN', await requireSimulator(ctx, 'simulator.interact', 'humanTakeoverSimulator')),
    resumeSimulatorAutomation: async (_p: Parent, args: BySession, ctx: GraphQLContext) =>
      simulatorSessionService.setControl(args.session_id, 'AI', await requireSimulator(ctx, 'simulator.automation.execute', 'resumeSimulatorAutomation')),
    runSimulatorSteps: async (_p: Parent, args: BySession & { steps: unknown }, ctx: GraphQLContext) =>
      simulatorStepsService.run(args.session_id, args.steps, await requireSimulator(ctx, 'simulator.automation.execute', 'runSimulatorSteps')),
    setSimulatorNetwork: async (_p: Parent, args: BySession & { profile: string }, ctx: GraphQLContext) =>
      simulatorStepsService.setNetwork(args.session_id, args.profile, await requireSimulator(ctx, 'simulator.interact', 'setSimulatorNetwork')),

    createSimulatorApplication: async (_p: Parent, args: Input, ctx: GraphQLContext) =>
      simulatorApplicationService.create(args.input, await requireSimulator(ctx, 'simulator.settings.manage', 'createSimulatorApplication')),
    updateSimulatorApplication: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) => {
      const actor = await requireSimulator(ctx, 'simulator.settings.manage', 'updateSimulatorApplication');
      const application = await simulatorApplicationService.update(args.id, args.input, actor);
      if (!application.enabled) await simulatorSessionService.closeForApplication(args.id, actor);
      return application;
    },
    setSimulatorApplicationEnabled: async (_p: Parent, args: ById & { enabled: boolean }, ctx: GraphQLContext) => {
      const actor = await requireSimulator(ctx, 'simulator.settings.manage', 'setSimulatorApplicationEnabled');
      const application = await simulatorApplicationService.setEnabled(args.id, args.enabled, actor);
      if (!args.enabled) await simulatorSessionService.closeForApplication(args.id, actor);
      return application;
    },
    checkSimulatorApplication: async (_p: Parent, args: ById, ctx: GraphQLContext) => {
      await requireSimulator(ctx, 'simulator.settings.manage', 'checkSimulatorApplication');
      return simulatorApplicationService.check(args.id);
    },

    createSimulatorDevice: async (_p: Parent, args: Input, ctx: GraphQLContext) =>
      simulatorDeviceService.create(args.input, await requireSimulator(ctx, 'simulator.settings.manage', 'createSimulatorDevice')),
    updateSimulatorDevice: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) =>
      simulatorDeviceService.update(args.id, args.input, await requireSimulator(ctx, 'simulator.settings.manage', 'updateSimulatorDevice')),
    duplicateSimulatorDevice: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorDeviceService.duplicate(args.id, await requireSimulator(ctx, 'simulator.settings.manage', 'duplicateSimulatorDevice')),
    setSimulatorDeviceArchived: async (_p: Parent, args: ById & { archived: boolean }, ctx: GraphQLContext) =>
      simulatorDeviceService.setArchived(args.id, args.archived, await requireSimulator(ctx, 'simulator.settings.manage', 'setSimulatorDeviceArchived')),

    createSimulatorScenario: async (_p: Parent, args: Input, ctx: GraphQLContext) =>
      simulatorScenarioService.create(args.input, await requireSimulator(ctx, 'simulator.automation.execute', 'createSimulatorScenario')),
    updateSimulatorScenario: async (_p: Parent, args: ById & Input, ctx: GraphQLContext) =>
      simulatorScenarioService.update(args.id, args.input, await requireSimulator(ctx, 'simulator.automation.execute', 'updateSimulatorScenario')),
    duplicateSimulatorScenario: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorScenarioService.duplicate(args.id, await requireSimulator(ctx, 'simulator.automation.execute', 'duplicateSimulatorScenario')),
    setSimulatorScenarioArchived: async (_p: Parent, args: ById & { archived: boolean }, ctx: GraphQLContext) =>
      simulatorScenarioService.setArchived(args.id, args.archived, await requireSimulator(ctx, 'simulator.automation.execute', 'setSimulatorScenarioArchived')),
    restoreSimulatorScenario: async (_p: Parent, args: ById & { version: number }, ctx: GraphQLContext) =>
      simulatorScenarioService.restore(args.id, args.version, await requireSimulator(ctx, 'simulator.automation.execute', 'restoreSimulatorScenario')),
    executeSimulatorScenario: async (_p: Parent, args: Input, ctx: GraphQLContext) =>
      simulatorScenarioRunner.execute(args.input, await requireSimulator(ctx, 'simulator.automation.execute', 'executeSimulatorScenario')),
    cancelSimulatorExecution: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorScenarioRunner.cancel(args.id, await requireSimulator(ctx, 'simulator.automation.execute', 'cancelSimulatorExecution')),

    saveSimulatorAccess: async (_p: Parent, args: Input, ctx: GraphQLContext) =>
      simulatorAccessService.save(args.input, await requireSimulator(ctx, 'simulator.credentials.manage_access', 'saveSimulatorAccess')),
    removeSimulatorAccess: async (_p: Parent, args: ById, ctx: GraphQLContext) =>
      simulatorAccessService.remove(args.id, await requireSimulator(ctx, 'simulator.credentials.manage_access', 'removeSimulatorAccess')),
    updateSimulatorSettings: async (_p: Parent, args: Input, ctx: GraphQLContext) =>
      simulatorSettingsService.update(args.input, await requireSimulator(ctx, 'simulator.settings.manage', 'updateSimulatorSettings')),
    setSimulatorEmergencyStop: async (_p: Parent, args: { stopped: boolean }, ctx: GraphQLContext) => {
      const actor = await requireSimulator(ctx, 'simulator.settings.manage', 'setSimulatorEmergencyStop');
      const settings = await simulatorSettingsService.setEmergencyStop(args.stopped, actor);
      if (args.stopped) await simulatorSessionService.closeAll(actor);
      return settings;
    },
    verifySimulatorLogs: async (_p: Parent, _a: unknown, ctx: GraphQLContext) =>
      simulatorEventService.verify(await requireSimulator(ctx, 'simulator.logs.security', 'verifySimulatorLogs')),
  },
};
