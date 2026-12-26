import type { StepContext, StepOutcome } from '../context';
import { agent } from './agent';
import { action, httpRequest, intelSearch, subflow, tool } from './duncit';
import { assertStep, condition, delay, end, merge, setVariable, switchStep, transform } from './logic';
import { approval, notify } from './people';
import { compose, decide } from './think';

export type Executor = (step: StepContext) => StepOutcome | Promise<StepOutcome>;

/** What runs each kind of step. `loop` is the runner's own: it runs other steps. */
export const EXECUTORS: Readonly<Record<string, Executor>> = {
  start: () => ({ exit: 'next', output: null }),
  tool,
  intel_search: intelSearch,
  subflow,
  http_request: httpRequest,
  whatsapp_send: action,
  social_post: action,
  social_reply: action,
  boost_create: action,
  boost_switch: action,
  ai_compose: compose,
  ai_decision: decide,
  ai_agent: agent,
  condition,
  switch: switchStep,
  merge,
  delay,
  set_variable: setVariable,
  transform,
  approval,
  notify,
  assert: assertStep,
  end,
};
