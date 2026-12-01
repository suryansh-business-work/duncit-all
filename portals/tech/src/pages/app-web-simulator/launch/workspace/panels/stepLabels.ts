import type { KeyMap } from '../../../shared/labels';

/** The directions of a swipe. */
export const DIRECTION_KEY: KeyMap = {
  UP: 'simulator.direction.up',
  DOWN: 'simulator.direction.down',
  LEFT: 'simulator.direction.left',
  RIGHT: 'simulator.direction.right',
};

/** How a step names an element. */
export const TARGET_BY_KEY: KeyMap = {
  ROLE: 'simulator.targetBy.role',
  TEST_ID: 'simulator.targetBy.testId',
  TEXT: 'simulator.targetBy.text',
};
