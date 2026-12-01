import type { AuthUser, GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { isMcpContext } from '@modules/platform/uploadedFile/uploadedFile.origin';
import { GraphQLError } from 'graphql';
import { WORKFLOW_ROLES, type ImprovementStatus, type RunMode, type WorkflowStatus } from '../workflow.constants';
import * as read from './workflow.reads';
import * as approvals from '../services/approvals.service';
import * as builder from '../services/builder.service';
import * as decisions from '../services/decisions.service';
import * as definitions from '../services/definitions.service';
import * as feedback from '../services/feedback.service';
import * as lessons from '../services/lessons.service';
import * as nodes from '../services/nodes.service';
import * as revert from '../services/revert.service';
import * as runs from '../services/runs.service';
import * as schedules from '../services/schedules.service';
import * as settings from '../services/settings.service';

/**
 * The Workflows console and its MCP tools. Everything needs WORKFLOWS_MANAGER
 * (or SUPER_ADMIN); what a run may then do is decided per step by the person's
 * own roles. What gives a run more freedom is a person's alone: refused when
 * the call came from an AI client, whatever the AI was told.
 */

type Args = Record<string, never>;
interface Id {
  id: string;
}
interface OfWorkflow {
  workflow_id: string;
}

const actorOf = (ctx: GraphQLContext): AuthUser => requireRole(ctx, WORKFLOW_ROLES);

function personOf(ctx: GraphQLContext): AuthUser {
  const actor = actorOf(ctx);
  if (isMcpContext(ctx)) throw new GraphQLError('Only a person in the Workflows console can do this', { extensions: { code: 'FORBIDDEN' } });
  return actor;
}

const sourceOf = (ctx: GraphQLContext) => (isMcpContext(ctx) ? ('MCP' as const) : ('PORTAL' as const));

/** A query or mutation that only needs the caller to hold the role. */
const guarded =
  <A, R>(work: (args: A, actor: AuthUser, ctx: GraphQLContext) => R) =>
  (_parent: unknown, args: A, ctx: GraphQLContext): R =>
    work(args, actorOf(ctx), ctx);

const byPerson =
  <A, R>(work: (args: A, actor: AuthUser) => R) =>
  (_parent: unknown, args: A, ctx: GraphQLContext): R =>
    work(args, personOf(ctx));

type Graph = { nodes: unknown[]; edges: unknown[] };

async function create({ input, graph }: { input: object; graph?: Graph | null }, actor: AuthUser, ctx: GraphQLContext) {
  const created = await definitions.createWorkflow(input, actor, { source: sourceOf(ctx), overMcp: isMcpContext(ctx) });
  const saved = graph ? await definitions.saveGraph(String(created._id), graph, actor) : created;
  return read.workflowOut(saved);
}

async function fromTemplate({ key, name }: { key: string; name?: string | null }, actor: AuthUser) {
  const template = read.templateOrFail(key);
  const created = await definitions.createWorkflow({ name: name?.trim() || template.name, description: template.description, tags: [template.area] }, actor, { source: 'TEMPLATE', drawing: template.drawing, overMcp: false });
  return read.workflowOut(created);
}

const start = async ({ input }: { input: OfWorkflow & { inputs_json?: string | null; mode?: RunMode | null } }, actor: AuthUser, ctx: GraphQLContext) =>
  read.runOut(
    await runs.startRun({ workflowId: input.workflow_id, actor, inputs: schedules.jsonObject(input.inputs_json, 'inputs'), mode: input.mode ?? 'LIVE', trigger: 'MANUAL', viaMcp: isMcpContext(ctx) }),
    actor
  );

async function resumeAll(_args: Args, actor: AuthUser) {
  const saved = await settings.setWorkflowsPaused(false, actor);
  await runs.resumeAll();
  return read.settingsOut(saved);
}

export const workflowResolvers = {
  Workflow: {
    // Asked for separately: the check reads the whole tool catalog.
    issues: (parent: { doc: Parameters<typeof definitions.issuesOf>[0] }, _args: unknown, ctx: GraphQLContext) => definitions.issuesOf(parent.doc, actorOf(ctx)),
  },
  WorkflowRun: {
    steps: (parent: { id: string }, _args: unknown, ctx: GraphQLContext) => {
      actorOf(ctx);
      return read.stepsOut(parent.id);
    },
    my_rating: (parent: { id: string }, _args: unknown, ctx: GraphQLContext) => read.myRating(parent.id, actorOf(ctx)),
  },
  Query: {
    workflowDashboard: guarded((args: { days?: number | null }) => read.dashboardOut(args.days)),
    workflowsTable: guarded((args: read.TableArgs) => read.workflowsTableOut(args.query)),
    workflow: guarded(async ({ id }: Id) => read.workflowOut(await definitions.findWorkflow(id))),
    workflowNodeKinds: guarded(() => read.nodeKindsOut()),
    workflowTools: guarded((args: read.ToolSearch, actor) => read.toolsOut(args, actor)),
    workflowTool: guarded(({ name }: { name: string }, actor) => read.toolOut(name, actor)),
    workflowToolCategories: guarded((_args: Args, actor) => read.toolCategoriesOut(actor)),
    workflowTemplates: guarded(() => read.templatesOut()),
    workflowVersions: guarded(({ workflow_id }: OfWorkflow) => read.versionsOut(workflow_id)),
    workflowNodeStats: guarded(({ workflow_id }: OfWorkflow) => read.nodeStatsOut(workflow_id)),
    workflowNodeExecutions: guarded((args: OfWorkflow & { node_id: string; limit?: number | null }) => read.nodeExecutionsOut(args.workflow_id, args.node_id, args.limit)),
    workflowInsights: guarded((args: OfWorkflow & { days?: number | null }) => read.insightsOut(args.workflow_id, args.days)),
    workflowImprovements: guarded(({ workflow_id }: OfWorkflow) => read.improvementsOut(workflow_id)),
    workflowRunsTable: guarded((args: read.TableArgs) => read.runsTableOut(args.query)),
    workflowRun: guarded(async ({ id }: Id, actor) => read.runOut(await runs.findRun(id), actor)),
    workflowRunStep: guarded(({ id }: Id) => read.stepOut(id)),
    workflowRunRevertPlan: guarded(({ run_id }: { run_id: string }) => read.revertPlanOut(run_id)),
    workflowSchedulesTable: guarded((args: read.TableArgs) => read.schedulesTableOut(args.query)),
    workflowCronPreview: guarded((args: { cron: string; timezone?: string | null }) => schedules.previewCron(args.cron, args.timezone)),
    workflowApprovalsTable: guarded((args: read.TableArgs) => read.approvalsTableOut(args.query)),
    workflowDecisionsTable: guarded((args: read.TableArgs) => read.decisionsTableOut(args.query)),
    workflowLessonsTable: guarded((args: read.TableArgs) => read.lessonsTableOut(args.query)),
    workflowSettings: guarded(async () => read.settingsOut(await settings.getWorkflowSettings())),
  },
  Mutation: {
    createWorkflow: guarded(create),
    updateWorkflow: guarded(async ({ id, input }: Id & { input: object }, actor, ctx) => read.workflowOut(await definitions.updateWorkflow(id, input, actor, isMcpContext(ctx)))),
    saveWorkflowGraph: guarded(async ({ id, graph, expected_version }: Id & { graph: Graph; expected_version?: number | null }, actor) => read.workflowOut(await definitions.saveGraph(id, graph, actor, expected_version))),
    addWorkflowNode: guarded(async ({ workflow_id, input }: OfWorkflow & { input: nodes.AddNodeInput }, actor) => read.workflowOut(await nodes.addNode(workflow_id, input, actor))),
    updateWorkflowNode: guarded(async (args: OfWorkflow & { node_id: string; input: nodes.UpdateNodeInput }, actor) => read.workflowOut(await nodes.updateNode(args.workflow_id, args.node_id, args.input, actor))),
    removeWorkflowNode: guarded(async (args: OfWorkflow & { node_id: string; bridge?: boolean | null }, actor) => read.workflowOut(await nodes.removeNode(args.workflow_id, args.node_id, args.bridge === true, actor))),
    connectWorkflowNodes: guarded(async (args: OfWorkflow & { source: string; target: string; exit?: string | null }, actor) => read.workflowOut(await nodes.connectNodes(args.workflow_id, args.source, args.target, args.exit, actor))),
    disconnectWorkflowNodes: guarded(async (args: OfWorkflow & { source: string; target: string; exit?: string | null }, actor) => read.workflowOut(await nodes.disconnectNodes(args.workflow_id, args.source, args.target, args.exit, actor))),
    tidyWorkflow: guarded(async ({ workflow_id }: OfWorkflow, actor) => read.workflowOut(await nodes.tidyWorkflow(workflow_id, actor))),
    setWorkflowStatus: guarded(async ({ id, status }: Id & { status: WorkflowStatus }, actor) => read.workflowOut(await definitions.setStatus(id, status, actor))),
    duplicateWorkflow: guarded(async ({ id, name }: Id & { name?: string | null }, actor) => read.workflowOut(await definitions.duplicateWorkflow(id, name, actor))),
    deleteWorkflow: guarded(({ id }: Id, actor) => definitions.deleteWorkflow(id, actor)),
    restoreWorkflowVersion: guarded(async ({ workflow_id, version }: OfWorkflow & { version: number }, actor) => read.workflowOut(await definitions.restoreVersion(workflow_id, version, actor))),
    createWorkflowFromTemplate: guarded(fromTemplate),
    generateWorkflow: guarded(async ({ request }: { request: string }, actor) => read.workflowOut(await builder.generateWorkflow(request, actor))),
    reviseWorkflow: guarded(async ({ id, request }: Id & { request: string }, actor) => read.workflowOut(await builder.reviseWorkflow(id, request, actor))),
    trustWorkflowStep: byPerson(async (args: OfWorkflow & { node_id: string; trusted: boolean }, actor) => read.workflowOut(await definitions.trustStep(args.workflow_id, args.node_id, args.trusted, actor))),

    runWorkflow: guarded(start),
    pauseWorkflowRun: guarded(async ({ id }: Id, actor) => read.runOut(await runs.pauseRun(id), actor)),
    resumeWorkflowRun: guarded(async ({ id }: Id, actor) => read.runOut(await runs.resumeRun(id), actor)),
    stopWorkflowRun: guarded(async ({ id, mode }: Id & { mode?: runs.StopMode | null }, actor) => read.runOut(await runs.stopRun(id, mode ?? 'NOW'), actor)),
    retryWorkflowRun: guarded(async ({ id, mode }: Id & { mode?: runs.RetryInput['mode'] | null }, actor) => read.runOut(await runs.retryRun(id, { mode: mode ?? 'RETRY' }), actor)),
    rerunWorkflow: guarded(async ({ run_id }: { run_id: string }, actor) => read.runOut(await runs.rerun(run_id, actor), actor)),
    revertWorkflowRun: guarded(async ({ id }: Id, actor) => read.runOut(await revert.revertRun(id, actor), actor)),
    deleteWorkflowRun: guarded(({ id }: Id) => runs.deleteRun(id)),

    createWorkflowSchedule: guarded(async ({ input }: { input: object }, actor) => read.scheduleOut(await schedules.saveSchedule(null, input, actor))),
    updateWorkflowSchedule: guarded(async ({ id, input }: Id & { input: object }, actor) => read.scheduleOut(await schedules.saveSchedule(id, input, actor))),
    setWorkflowScheduleEnabled: guarded(async ({ id, enabled }: Id & { enabled: boolean }) => read.scheduleOut(await schedules.setScheduleEnabled(id, enabled))),
    deleteWorkflowSchedule: guarded(({ id }: Id) => schedules.deleteSchedule(id)),

    decideWorkflowApproval: byPerson(async ({ id, input }: Id & { input: object }, actor) => read.approvalOut(await approvals.decideApproval(id, input, actor))),
    reviewWorkflowDecision: guarded(async ({ id, input }: Id & { input: object }, actor) => read.decisionOut(await decisions.reviewDecision(id, input, actor))),
    createWorkflowLesson: guarded(async ({ input }: { input: object }, actor) => read.lessonOut(await lessons.saveLesson(null, input, actor))),
    updateWorkflowLesson: guarded(async ({ id, input }: Id & { input: object }, actor) => read.lessonOut(await lessons.saveLesson(id, input, actor))),
    deleteWorkflowLesson: guarded(({ id }: Id) => lessons.deleteLesson(id)),

    rateWorkflow: guarded(async ({ input }: { input: object }, actor) => read.ratingOut(await feedback.rateWorkflow(input, actor))),
    improveWorkflow: guarded(async ({ workflow_id }: OfWorkflow, actor) => read.improvementRows(await builder.improveWorkflow(workflow_id, actor))),
    setWorkflowImprovementStatus: guarded(async ({ id, status }: Id & { status: ImprovementStatus }, actor) => read.improvementRow(await feedback.setImprovementStatus(id, status, actor))),

    updateWorkflowSettings: guarded(async ({ input }: { input: object }, actor) => read.settingsOut(await settings.updateWorkflowSettings(input, actor))),
    updateWorkflowSafety: byPerson(async ({ input }: { input: object }, actor) => read.settingsOut(await settings.updateWorkflowSafety(input, actor))),
    pauseAllWorkflows: guarded(async (_args: Args, actor) => read.settingsOut(await settings.setWorkflowsPaused(true, actor))),
    resumeAllWorkflows: guarded(resumeAll),
  },
};
