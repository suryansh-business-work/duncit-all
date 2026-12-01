import { SimulatorApplicationModel } from '../registry/simulatorApplication.model';
import { SimulatorDeviceModel } from '../registry/simulatorDevice.model';
import { assertSteps } from '../sessions/simulatorSteps';
import { SimulatorAccountModel } from '../vault/simulatorAccount.model';
import { accountFits } from '../vault/simulatorAccount.place';
import { isExpired } from '../vault/simulatorAccount.pub';
import { placeholdersOf, type ScenarioInput, type ScenarioStep } from './simulatorScenario.types';

/** A dry run: everything that can be known to be wrong without opening a browser. */

export interface ScenarioIssue {
  /** The step it is about, from 0; -1 for the scenario itself. */
  step: number;
  level: 'ERROR' | 'WARNING';
  code: string;
}

const issue = (step: number, level: ScenarioIssue['level'], code: string): ScenarioIssue => ({ step, level, code });

const ASSERTS = /^ASSERT_/;

function stepIssues(step: ScenarioStep, index: number, known: ReadonlySet<string>): ScenarioIssue[] {
  const issues: ScenarioIssue[] = [];
  try {
    assertSteps([step]);
  } catch {
    issues.push(issue(index, 'ERROR', 'STEP_INCOMPLETE'));
  }
  if (placeholdersOf(step).some((key) => !known.has(key))) issues.push(issue(index, 'ERROR', 'UNKNOWN_VARIABLE'));
  if (step.target?.ref) issues.push(issue(index, 'ERROR', 'SNAPSHOT_REFERENCE'));
  if (step.target?.css) issues.push(issue(index, 'WARNING', 'CSS_SELECTOR'));
  return issues;
}

type Checked = Pick<ScenarioInput, 'application_key' | 'environment' | 'device_id' | 'account_id' | 'steps' | 'variables' | 'record'>;

async function accountIssues(input: Checked): Promise<ScenarioIssue[]> {
  if (!input.account_id) return [];
  const account = await SimulatorAccountModel.findById(input.account_id).lean();
  if (!account) return [issue(-1, 'ERROR', 'ACCOUNT_MISSING')];
  const issues: ScenarioIssue[] = [];
  if (!(await accountFits(account, input))) issues.push(issue(-1, 'ERROR', 'ACCOUNT_MISMATCH'));
  if (account.status !== 'ACTIVE' || isExpired(account)) issues.push(issue(-1, 'ERROR', 'ACCOUNT_UNUSABLE'));
  if (!account.allowed_operations.includes('AUTOMATION')) issues.push(issue(-1, 'ERROR', 'ACCOUNT_NOT_FOR_AUTOMATION'));
  if (input.record && !account.allowed_operations.includes('RECORDING')) issues.push(issue(-1, 'ERROR', 'ACCOUNT_NOT_FOR_RECORDING'));
  return issues;
}

async function applicationIssues(input: Checked): Promise<ScenarioIssue[]> {
  const application = await SimulatorApplicationModel.findOne({ key: input.application_key, environment: input.environment }).lean();
  if (!application) return [issue(-1, 'ERROR', 'APPLICATION_MISSING')];
  const issues: ScenarioIssue[] = [];
  if (!application.enabled) issues.push(issue(-1, 'ERROR', 'APPLICATION_DISABLED'));
  if (input.record && !application.recording_allowed) issues.push(issue(-1, 'ERROR', 'RECORDING_NOT_ALLOWED'));
  if (input.environment === 'PRODUCTION') issues.push(issue(-1, 'WARNING', 'PRODUCTION_READ_ONLY'));
  return issues;
}

export async function checkScenario(input: Checked): Promise<{ ok: boolean; issues: ScenarioIssue[] }> {
  const known = new Set(input.variables.map((variable) => variable.key));
  const issues = [...(await applicationIssues(input)), ...(await accountIssues(input))];
  if (input.device_id && !(await SimulatorDeviceModel.exists({ _id: input.device_id, archived: false }))) issues.push(issue(-1, 'ERROR', 'DEVICE_MISSING'));
  input.steps.forEach((step, index) => issues.push(...stepIssues(step, index, known)));
  if (!input.steps.some((step) => ASSERTS.test(step.action))) issues.push(issue(-1, 'WARNING', 'NO_ASSERTION'));
  return { ok: issues.every((entry) => entry.level !== 'ERROR'), issues };
}
