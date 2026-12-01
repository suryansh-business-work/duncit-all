import type { SimulatorStepAction, SimulatorTarget } from '@duncit/gql-types';
import type { KeyMap } from '../../../shared/labels';

/** What each kind of step needs, as the server and the worker read it. */

export type StepField =
  | 'target'
  | 'optionalTarget'
  | 'url'
  | 'value'
  | 'key'
  | 'direction'
  | 'distance'
  | 'dx'
  | 'dy'
  | 'ms'
  | 'state'
  | 'checked'
  | 'index'
  | 'media_id'
  | 'timeout_ms';

export const ACTION_FIELDS: Readonly<Record<SimulatorStepAction, readonly StepField[]>> = {
  NAVIGATE: ['url', 'timeout_ms'],
  BACK: [],
  FORWARD: [],
  RELOAD: [],
  CLICK: ['target', 'timeout_ms'],
  DOUBLE_CLICK: ['target', 'timeout_ms'],
  HOVER: ['target', 'timeout_ms'],
  FILL: ['target', 'value', 'timeout_ms'],
  TYPE: ['target', 'value', 'timeout_ms'],
  SELECT: ['target', 'value', 'timeout_ms'],
  CHECK: ['target', 'checked', 'timeout_ms'],
  PRESS: ['key', 'optionalTarget', 'timeout_ms'],
  SCROLL: ['optionalTarget', 'dx', 'dy'],
  SWIPE: ['direction', 'distance'],
  WAIT_FOR: ['optionalTarget', 'state', 'ms', 'timeout_ms'],
  UPLOAD: ['target', 'media_id', 'timeout_ms'],
  ROTATE: [],
  SWITCH_TAB: ['index'],
  ASSERT_VISIBLE: ['target', 'timeout_ms'],
  ASSERT_HIDDEN: ['target', 'timeout_ms'],
  ASSERT_TEXT: ['target', 'value', 'timeout_ms'],
  ASSERT_URL: ['value', 'timeout_ms'],
};

/** The ways to name an element, in the order the worker tries them. A step uses one. */
export const FIND_BY = ['test_id', 'role', 'label', 'placeholder', 'text', 'css'] as const;
export type FindBy = (typeof FIND_BY)[number];

export const FIND_BY_KEY: KeyMap = {
  test_id: 'simulatorStudio.step.findTestId',
  role: 'simulatorStudio.step.findRole',
  label: 'simulatorStudio.step.findLabel',
  placeholder: 'simulatorStudio.step.findPlaceholder',
  text: 'simulatorStudio.step.findText',
  css: 'simulatorStudio.step.findCss',
};

export const DIRECTION_KEY: KeyMap = {
  UP: 'simulatorStudio.step.up',
  DOWN: 'simulatorStudio.step.down',
  LEFT: 'simulatorStudio.step.left',
  RIGHT: 'simulatorStudio.step.right',
};

export const STATE_KEY: KeyMap = {
  visible: 'simulatorStudio.step.stateVisible',
  hidden: 'simulatorStudio.step.stateHidden',
};

/** The way a saved target names its element; undefined when it only has a snapshot reference. */
export const findByOf = (target: SimulatorTarget): FindBy | undefined => FIND_BY.find((by) => Boolean(target[by]));

/** A target in a few words, for a list of steps. */
export function describeTarget(target: SimulatorTarget | null | undefined): string {
  if (!target) return '';
  const by = findByOf(target);
  const named = by ? target[by] : target.ref;
  return [named, by === 'role' && target.name].filter(Boolean).join(' ');
}
