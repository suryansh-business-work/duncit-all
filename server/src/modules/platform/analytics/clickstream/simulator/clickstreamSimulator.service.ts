import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { PORTAL_REGISTRY } from '@modules/platform/portalMode/portalMode.registry';
import { requireSimulator } from '@modules/platform/simulator/access/simulatorAccess.service';
import { simulatorScenarioRunner } from '@modules/platform/simulator/scenarios/simulatorScenario.runner';
import { simulatorScenarioService } from '@modules/platform/simulator/scenarios/simulatorScenario.service';
import { SimulatorSessionModel } from '@modules/platform/simulator/sessions/simulatorSession.model';
import { simulatorSettings } from '@modules/platform/simulator/settings/simulatorSettings.store';
import { LIVE_STATUSES } from '@modules/platform/simulator/simulator.constants';
import { AppEventModel } from '../../appEvent.model';
import type { ClickstreamActor } from '../access/clickstreamAccess';
import { recordClickstreamAudit } from '../audit/clickstreamAudit.recorder';
import { clickstreamEnvironment } from '../clickstream.features';
import { isServerFeatureOn } from '../config/clickstreamConfig.flags';
import { cypressDraft, sessionToSteps, type RecordedEvent, type StepsDraft } from './sessionSteps';

/**
 * Clickstream ↔ App & Web Simulator (spec §8). A recorded session becomes a
 * simulator scenario — on STAGING, as a DRAFT, signed in (if at all) with a
 * test account the tester picks in the Tech portal. Nothing here touches
 * production, impersonates the member, or reuses anything of theirs: the
 * events never held a token, a password, an OTP or a typed value to reuse.
 * Production mutations are impossible by construction: the scenario's
 * environment is STAGING, and the simulator opens production read-only anyway.
 */

const MAX_EVENTS = 2_000;
const FIELDS = '_id event_name occurred_at platform screen_name path element_id element_type target_label micro';

const failed = (message: string, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });

async function sessionEvents(sessionId: string): Promise<RecordedEvent[]> {
  const rows = await AppEventModel.find({ session_id: sessionId.slice(0, 120) }).sort({ occurred_at: 1 }).limit(MAX_EVENTS).select(FIELDS).lean();
  if (rows.length === 0) throw failed('No events were recorded for this session (or they have passed their retention).', 'NOT_FOUND');
  return rows.map((row) => ({
    id: String(row._id),
    event_name: row.event_name,
    occurred_at: row.occurred_at,
    platform: row.platform,
    screen_name: row.screen_name,
    path: row.path,
    element_id: row.element_id,
    element_type: row.element_type,
    target_label: row.target_label,
    micro: (row.micro ?? null) as Record<string, unknown> | null,
  }));
}

async function assertReconstruction(): Promise<void> {
  if (!(await isServerFeatureOn('simulator_reconstruction'))) throw failed('Simulator Reconstruction is switched off in Clickstream configuration.', 'FEATURE_DISABLED');
  const settings = await simulatorSettings();
  if (settings.emergency_stop) throw failed('The simulator is stopped for everyone right now.', 'EMERGENCY_STOP');
}

/** The Tech portal page of a scenario, in this server's environment. */
export function scenarioLink(scenarioId: string): string {
  const tech = PORTAL_REGISTRY.find((entry) => entry.key === 'tech');
  if (!tech) throw failed('The Tech portal is missing from the portal registry.', 'INTERNAL_SERVER_ERROR');
  const base = new URL(tech.url);
  if (clickstreamEnvironment() === 'staging') base.hostname = `staging.${base.hostname}`;
  return new URL(`/app-web-simulator/scenarios/${scenarioId}`, base).toString();
}

function scenarioPayload(name: string, sessionId: string, draft: StepsDraft, expected: string) {
  return {
    name: name.slice(0, 120),
    description: `Reconstructed from clickstream session ${sessionId} (accuracy ${Math.round(draft.accuracy * 100)}%). ${draft.gaps.join(' ')}`.slice(0, 1000),
    status: 'DRAFT',
    application_key: draft.application_key,
    environment: 'STAGING',
    preconditions: [
      'Pick a staging test account if the journey needs one; never a member account.',
      draft.had_network_failure ? 'The member lost the network during this session: run with the OFFLINE or SLOW network profile to reproduce it.' : '',
    ].filter(Boolean).join(' ').slice(0, 1000),
    expected_result: expected.slice(0, 1000),
    steps: draft.steps.map(({ note, optional, ...step }) => ({ ...step, note, optional: optional ?? null })),
    variables: draft.variables,
  };
}

async function createScenario(ctx: GraphQLContext, actor: ClickstreamActor, sessionId: string, name: string, draft: StepsDraft, expected: string, action: string) {
  if (draft.steps.length === 0) throw failed('Nothing in this session can be replayed as a step.');
  const simulatorActor = await requireSimulator(ctx, 'simulator.automation.execute', action);
  const scenario = await simulatorScenarioService.create(scenarioPayload(name, sessionId, draft, expected), simulatorActor);
  await recordClickstreamAudit({ category: 'DATA_ACCESS', action, actor, scope: { session_id: sessionId, scenario_id: scenario.id } });
  return { scenario_id: scenario.id, link: scenarioLink(scenario.id), application_key: draft.application_key, steps: draft.steps.length, accuracy: draft.accuracy, gaps: draft.gaps, run_id: null as string | null };
}

export const clickstreamSimulatorService = {
  async replicate(ctx: GraphQLContext, actor: ClickstreamActor, sessionId: string, untilEventId?: string | null) {
    await assertReconstruction();
    const draft = sessionToSteps(await sessionEvents(sessionId), untilEventId);
    const name = untilEventId ? `Replay to event ${untilEventId.slice(-6)}` : `Replay of session ${sessionId.slice(-8)}`;
    return createScenario(ctx, actor, sessionId, name, draft, 'The journey completes the way the member’s did.', untilEventId ? 'replayClickstreamEvent' : 'replicateClickstreamSession');
  },

  async reproduceError(ctx: GraphQLContext, actor: ClickstreamActor, sessionId: string) {
    await assertReconstruction();
    const events = await sessionEvents(sessionId);
    const draft = sessionToSteps(events);
    if (!draft.error) throw failed('This session recorded no error to reproduce.');
    const errorEvent = [...events].reverse().find((event) => event.event_name === draft.error?.event_name);
    const upTo = sessionToSteps(events, errorEvent?.id);
    const expected = `No ${draft.error.event_name} on ${draft.error.screen_name}${draft.error.error_code ? ` (${draft.error.error_code})` : ''}. If it appears, the error is reproduced.`;
    return createScenario(ctx, actor, sessionId, `Reproduce ${draft.error.event_name} on ${draft.error.screen_name}`, upTo, expected, 'reproduceClickstreamError');
  },

  /** Replicates the session and runs it now, so the recorded journey can be compared with what the app does today. */
  async compare(ctx: GraphQLContext, actor: ClickstreamActor, sessionId: string) {
    const created = await this.replicate(ctx, actor, sessionId);
    const simulatorActor = await requireSimulator(ctx, 'simulator.automation.execute', 'compareClickstreamSession');
    const run = await simulatorScenarioRunner.execute({ scenario_id: created.scenario_id }, simulatorActor);
    return { ...created, run_id: run.id };
  },

  async generateTestCase(actor: ClickstreamActor, sessionId: string) {
    if (!(await isServerFeatureOn('test_generation'))) throw failed('Automated Test Generation is switched off in Clickstream configuration.', 'FEATURE_DISABLED');
    const draft = sessionToSteps(await sessionEvents(sessionId));
    await recordClickstreamAudit({ category: 'DATA_ACCESS', action: 'generateClickstreamTestCase', actor, scope: { session_id: sessionId } });
    const name = draft.error ? `does not hit ${draft.error.event_name} on ${draft.error.screen_name}` : `replays session ${sessionId.slice(-8)}`;
    return {
      name,
      application_key: draft.application_key,
      accuracy: draft.accuracy,
      gaps: draft.gaps,
      steps_json: JSON.stringify(draft.steps),
      cypress: cypressDraft(name, draft),
      reproduction_steps: draft.steps.map((step, index) => `${index + 1}. ${step.note}`),
    };
  },

  async status() {
    const [settings, live, reconstruction, generation] = await Promise.all([
      simulatorSettings(),
      SimulatorSessionModel.countDocuments({ status: { $in: LIVE_STATUSES } }),
      isServerFeatureOn('simulator_reconstruction'),
      isServerFeatureOn('test_generation'),
    ]);
    return {
      reconstruction_enabled: reconstruction,
      test_generation_enabled: generation,
      emergency_stop: settings.emergency_stop,
      sessions_in_use: live,
      max_sessions: settings.limits.max_sessions,
      environment: 'STAGING',
    };
  },
};
