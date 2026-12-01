import { auditActorName } from '@utils/audit-actor';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { validate } from '@utils/validate';
import { isSimulatorAdmin, type SimulatorActor } from '../access/simulatorAccess.service';
import { idOrNotFound, notFound } from '../simulator.errors';
import { checkScenario } from './simulatorScenario.check';
import { SimulatorScenarioModel, SimulatorScenarioVersionModel, type ISimulatorScenario } from './simulatorScenario.model';
import { scenarioInput, type ScenarioInput, type ScenarioStep } from './simulatorScenario.types';

/** Allowlists for the shared table engine (simulatorScenariosTable). */
export const SCENARIO_TABLE: TableEntityConfig = {
  searchFields: ['name', 'description', 'application_key', 'role_label'],
  sortFields: { name: 'name', application_key: 'application_key', environment: 'environment', status: 'status', version: 'version', runs: 'runs', last_run_at: 'last_run_at', updated_at: 'updated_at' },
  filterFields: {
    name: { type: 'string' },
    application_key: { type: 'string' },
    environment: { type: 'enum' },
    status: { type: 'enum' },
    last_run_status: { type: 'enum' },
    record: { type: 'boolean' },
    updated_at: { type: 'date' },
  },
  defaultSort: { updated_at: -1 },
};

const stepPub = (step: ScenarioStep) => ({ ...step, target: step.target ?? null });

export async function toScenarioPub(doc: ISimulatorScenario) {
  return {
    id: String(doc._id),
    name: doc.name,
    description: doc.description,
    status: doc.status,
    application_key: doc.application_key,
    environment: doc.environment,
    role_label: doc.role_label,
    device_id: doc.device_id,
    account_id: doc.account_id,
    preconditions: doc.preconditions,
    expected_result: doc.expected_result,
    narration: doc.narration,
    steps: doc.steps.map(stepPub),
    variables: doc.variables.map(({ key, value, label }) => ({ key, value, label })),
    record: doc.record,
    preset: doc.preset,
    aspect: doc.aspect,
    fps: doc.fps,
    max_seconds: doc.max_seconds,
    retries: doc.retries,
    shared: doc.shared,
    version: doc.version,
    owner_id: doc.owner_id,
    owner_name: await auditActorName(doc.owner_id),
    runs: doc.runs,
    passes: doc.passes,
    last_run_at: doc.last_run_at?.toISOString() ?? null,
    last_run_status: doc.last_run_status,
    updated_at: doc.updated_at.toISOString(),
  };
}

const scope = (actor: SimulatorActor): Record<string, unknown> => (isSimulatorAdmin(actor) ? {} : { $or: [{ owner_id: actor.id }, { shared: true }] });

export async function visibleScenario(id: string, actor: SimulatorActor): Promise<ISimulatorScenario> {
  const doc = await SimulatorScenarioModel.findOne({ _id: idOrNotFound(id, 'scenario'), ...scope(actor) });
  if (!doc) throw notFound('scenario');
  return doc;
}

async function ownedScenario(id: string, actor: SimulatorActor): Promise<ISimulatorScenario> {
  const doc = await visibleScenario(id, actor);
  if (doc.owner_id !== actor.id && !isSimulatorAdmin(actor)) throw notFound('scenario');
  return doc;
}

const snapshotOf = (doc: ISimulatorScenario): Record<string, unknown> => {
  const { name, description, status, application_key, environment, role_label, device_id, account_id, preconditions, expected_result, narration, steps, variables, record, preset, aspect, fps, max_seconds, retries, shared } = doc.toObject();
  return { name, description, status, application_key, environment, role_label, device_id, account_id, preconditions, expected_result, narration, steps, variables, record, preset, aspect, fps, max_seconds, retries, shared };
};

async function keepVersion(doc: ISimulatorScenario, actor: SimulatorActor): Promise<void> {
  await SimulatorScenarioVersionModel.updateOne(
    { scenario_id: String(doc._id), version: doc.version },
    { $setOnInsert: { snapshot: snapshotOf(doc), saved_by_id: actor.id } },
    { upsert: true }
  );
}

async function apply(doc: ISimulatorScenario, input: ScenarioInput | Record<string, unknown>, actor: SimulatorActor) {
  await keepVersion(doc, actor);
  doc.set({ ...input, version: doc.version + 1, updated_by_id: actor.id });
  doc.markModified('steps');
  await doc.save();
  return toScenarioPub(doc);
}

export const simulatorScenarioService = {
  async table(query: TableQueryInput | null | undefined, actor: SimulatorActor) {
    const { docs, total, page, page_size } = await runTableQuery<ISimulatorScenario>(SimulatorScenarioModel, scope(actor), query, SCENARIO_TABLE);
    return { rows: await Promise.all(docs.map(toScenarioPub)), total, page, page_size };
  },

  get: async (id: string, actor: SimulatorActor) => toScenarioPub(await visibleScenario(id, actor)),

  /** Everything wrong with a scenario that has not been saved. */
  check: async (raw: unknown) => checkScenario(await validate(scenarioInput, raw)),

  async create(raw: unknown, actor: SimulatorActor) {
    const input = await validate(scenarioInput, raw);
    return toScenarioPub(await SimulatorScenarioModel.create({ ...input, owner_id: actor.id, updated_by_id: actor.id }));
  },

  async update(id: string, raw: unknown, actor: SimulatorActor) {
    const input = await validate(scenarioInput, raw);
    return apply(await ownedScenario(id, actor), input, actor);
  },

  async setArchived(id: string, archived: boolean, actor: SimulatorActor) {
    const doc = await ownedScenario(id, actor);
    doc.set({ status: archived ? 'ARCHIVED' : 'DRAFT', updated_by_id: actor.id });
    await doc.save();
    return toScenarioPub(doc);
  },

  async duplicate(id: string, actor: SimulatorActor) {
    const source = await visibleScenario(id, actor);
    const copy = { ...snapshotOf(source), name: `${source.name} (2)`.slice(0, 120), status: 'DRAFT', shared: false };
    return toScenarioPub(await SimulatorScenarioModel.create({ ...copy, owner_id: actor.id, updated_by_id: actor.id }));
  },

  async versions(id: string, actor: SimulatorActor) {
    const doc = await visibleScenario(id, actor);
    const rows = await SimulatorScenarioVersionModel.find({ scenario_id: String(doc._id) }).sort({ version: -1 }).limit(50).lean();
    return Promise.all(
      rows.map(async (row) => ({
        version: row.version,
        steps: (row.snapshot.steps as unknown[]).length,
        saved_by_name: await auditActorName(row.saved_by_id),
        created_at: row.created_at.toISOString(),
      }))
    );
  },

  /** Puts an older version back, as a new one. */
  async restore(id: string, version: number, actor: SimulatorActor) {
    const doc = await ownedScenario(id, actor);
    const row = await SimulatorScenarioVersionModel.findOne({ scenario_id: String(doc._id), version }).lean();
    if (!row) throw notFound('version');
    return apply(doc, row.snapshot, actor);
  },
};
