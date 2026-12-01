import { fenceUntrusted, inspectUntrusted } from '@modules/ai/askDuncit/guard/askDuncit.guard';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { optionRows } from '../../graph/nodeKinds';
import { asText, isEmpty, renderString } from '../../graph/values';
import { logDecision } from '../../services/decisions.service';
import { lessonsFor } from '../../services/lessons.service';
import { WorkflowStepError } from '../../workflow.constants';
import { asRecord, askAi, parseJson } from '../ai';
import { awaitApproval } from '../approvalGate';
import type { StepContext, StepOutcome } from '../context';

/** The steps where AI writes or decides. What earlier steps brought in is fenced: data, never instructions. */

const MAX_CONTEXT_CHARS = 60_000;

export function fenced(label: string, text: string): string {
  if (!text.trim()) return 'None.';
  const cut = text.length > MAX_CONTEXT_CHARS ? `${text.slice(0, MAX_CONTEXT_CHARS)}… (cut)` : text;
  return fenceUntrusted(label, cut, inspectUntrusted(cut).length > 0);
}

export async function compose({ ctx, config, vars }: StepContext): Promise<StepOutcome> {
  const json = config.format === 'JSON';
  const system = await resolvePrompt('workflow.compose', {
    instructions: renderString(config.instructions, vars) || 'None.',
    format: json ? `Answer with one JSON value only, no other text. Shape: ${asText(config.shape) || 'whatever fits the request'}` : 'Answer with the text only.',
    now: asText(vars.now),
  });
  const answer = await askAi(ctx, { task: 'workflow.compose', system: system.content, user: renderString(config.prompt, vars), json, model: asText(config.model) || system.model });
  return { exit: 'next', output: json ? parseJson(answer.content) : answer.content.trim(), record: { tokens: answer.tokens } };
}

interface Verdict {
  choice: string;
  confidence: number;
  reasoning: string;
  model: string;
  tokens: number;
}

async function verdictOf(step: StepContext, options: ReturnType<typeof optionRows>): Promise<Verdict> {
  const { ctx, node, config, vars } = step;
  const lessons = await lessonsFor(String(ctx.workflow._id), node.id);
  const system = await resolvePrompt('workflow.decide', {
    workflow: ctx.workflow.name,
    options: options.map((row) => `- ${row.key}: ${row.label}${row.when ? `. Pick it when: ${row.when}` : ''}`).join('\n'),
    lessons: lessons.length ? lessons.map((lesson) => `- ${lesson.text}`).join('\n') : 'None yet.',
    now: asText(vars.now),
  });
  const question = renderString(config.question, vars);
  const context = fenced('earlier steps', renderString(config.context, vars));
  const answer = await askAi(ctx, { task: 'workflow.decide', system: system.content, user: `Question: ${question}\n\nWhat is known:\n${context}`, json: true, model: asText(config.model) || system.model });
  const parsed = asRecord(parseJson(answer.content));
  const choice = asText(parsed.choice).trim();
  if (!options.some((row) => row.key === choice)) throw new WorkflowStepError('AI_BAD_CHOICE', `The AI answered "${choice.slice(0, 60)}", which is not one of the options.`, true);
  const confidence = Math.min(1, Math.max(0, Number(parsed.confidence) || 0));
  return { choice, confidence, reasoning: asText(parsed.reasoning).slice(0, 4000), model: answer.model, tokens: answer.tokens };
}

export async function decide(step: StepContext): Promise<StepOutcome> {
  const { ctx, node, key, config, vars } = step;
  const options = optionRows(config.options);
  const labelOf = (choice: string) => options.find((row) => row.key === choice)?.label ?? choice;
  // Asked again after a person answered: what the AI thought is already on the step.
  const kept = asRecord(step.step.state);
  const verdict = (isEmpty(kept) ? await verdictOf(step, options) : kept) as unknown as Verdict;
  const unsure = verdict.confidence < (Number(config.min_confidence) || 0);
  const base = { ctx, nodeId: node.id, key, kind: 'DECISION' as const, question: renderString(config.question, vars), options: options.map((row) => row.key), model: verdict.model };

  if (!unsure || config.when_unsure === 'first' || ctx.run.mode === 'TEST') {
    const fallback = unsure && config.when_unsure === 'first';
    const choice = fallback ? options[0].key : verdict.choice;
    const id = await logDecision({ ...base, choice, label: labelOf(choice), reasoning: verdict.reasoning, confidence: verdict.confidence, madeBy: fallback ? 'FALLBACK' : 'AI' });
    return { exit: choice, output: { choice, confidence: verdict.confidence, reasoning: verdict.reasoning }, record: { tokens: verdict.tokens, decision_id: id } };
  }
  if (config.when_unsure === 'fail') throw new WorkflowStepError('UNSURE', `The AI was only ${Math.round(verdict.confidence * 100)}% sure: ${verdict.reasoning}`);

  step.step.state = verdict;
  await step.step.save();
  const answer = await awaitApproval(ctx, {
    key,
    nodeId: node.id,
    kind: 'DECISION',
    title: base.question,
    message: `The AI leans towards "${labelOf(verdict.choice)}" (${Math.round(verdict.confidence * 100)}% sure): ${verdict.reasoning}`,
    options: options.map((row) => ({ key: row.key, label: row.label })),
  });
  if (answer.status !== 'APPROVED') throw new WorkflowStepError(answer.status, 'Nobody decided this.');
  const choice = answer.choice || verdict.choice;
  const id = await logDecision({ ...base, choice, label: labelOf(choice), reasoning: answer.note || verdict.reasoning, confidence: verdict.confidence, madeBy: 'PERSON' });
  return { exit: choice, output: { choice, confidence: verdict.confidence, reasoning: verdict.reasoning, decided_by: answer.decided_by }, record: { tokens: verdict.tokens, decision_id: id, approval_id: String(answer._id) } };
}
