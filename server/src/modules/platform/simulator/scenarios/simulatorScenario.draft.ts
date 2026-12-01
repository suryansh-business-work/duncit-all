import type { SimulatorActor } from '../access/simulatorAccess.service';
import { SimulatorEventModel } from '../events/simulatorEvent.model';
import { visibleSession } from '../sessions/simulatorSession.store';
import type { ScenarioStep } from './simulatorScenario.types';

/**
 * Turns what a person did in a session into steps. Only what can be named is
 * kept: a press on something with a role and a name, a label or a test id. What
 * was typed was never recorded, so each typed field becomes a variable to fill
 * in, and a password or code field becomes nothing at all.
 */

type Data = Record<string, string | number | boolean>;

const PRESSABLE = new Set(['button', 'link', 'tab', 'menuitem', 'checkbox', 'radio', 'switch', 'option', 'combobox']);
const MAX_STEPS = 100;

function targetOf(data: Data): ScenarioStep['target'] {
  const text = (key: string): string => (typeof data[key] === 'string' ? (data[key] as string) : '');
  if (text('test_id')) return { test_id: text('test_id') };
  if (text('role') && text('name')) return { role: text('role'), name: text('name') };
  if (text('placeholder')) return { placeholder: text('placeholder') };
  return text('name') ? { text: text('name') } : null;
}

export interface ScenarioDraft {
  steps: ScenarioStep[];
  variables: { key: string; value: string; label: string }[];
  skipped: number;
}

export async function draftFromSession(sessionId: string, actor: SimulatorActor): Promise<ScenarioDraft> {
  const session = await visibleSession(sessionId, actor);
  const events = await SimulatorEventModel.find({ session_id: String(session._id), category: 'INTERACTION' }).sort({ at: 1 }).limit(500).lean();
  const draft: ScenarioDraft = { steps: [], variables: [], skipped: 0 };
  for (const event of events) {
    const data = Object.fromEntries(Object.entries(event.data)) as Data;
    const target = targetOf(data);
    const usable = target && data.sensitive !== true && draft.steps.length < MAX_STEPS;
    if (!usable) draft.skipped += 1;
    else if (event.type === 'CHANGE') addFill(draft, target, String(data.name ?? data.placeholder ?? ''));
    else if (event.type === 'CLICK' && (!data.role || PRESSABLE.has(String(data.role)))) draft.steps.push({ action: 'CLICK', target });
    else draft.skipped += 1;
  }
  return draft;
}

function addFill(draft: ScenarioDraft, target: NonNullable<ScenarioStep['target']>, label: string): void {
  const key = `input_${draft.variables.length + 1}`;
  draft.variables.push({ key, value: '', label: label.slice(0, 80) });
  draft.steps.push({ action: 'FILL', target, value: `{{${key}}}` });
}
