import type { StatusColorMap } from '@duncit/ui';
import type { KeyMap } from '../shared/labels';

/** What the scenario pages say about the values the server sends. Each key is written out whole for the shipped-key gate. */

export const SCENARIO_STATUS_KEY: KeyMap = {
  DRAFT: 'simulatorStudio.scenarios.statusDraft',
  ACTIVE: 'simulatorStudio.scenarios.statusActive',
  ARCHIVED: 'simulatorStudio.scenarios.statusArchived',
};

export const SCENARIO_STATUS_COLOR: StatusColorMap = { DRAFT: 'warning', ACTIVE: 'success', ARCHIVED: 'default' };

export const RUN_STATUS_KEY: KeyMap = {
  RUNNING: 'simulatorStudio.runs.statusRunning',
  PASSED: 'simulatorStudio.runs.statusPassed',
  FAILED: 'simulatorStudio.runs.statusFailed',
  CANCELLED: 'simulatorStudio.runs.statusCancelled',
};

export const RUN_STATUS_COLOR: StatusColorMap = { RUNNING: 'info', PASSED: 'success', FAILED: 'error', CANCELLED: 'default' };

export const STEP_ACTION_KEY: KeyMap = {
  NAVIGATE: 'simulatorStudio.step.actionNavigate',
  BACK: 'simulatorStudio.step.actionBack',
  FORWARD: 'simulatorStudio.step.actionForward',
  RELOAD: 'simulatorStudio.step.actionReload',
  CLICK: 'simulatorStudio.step.actionClick',
  DOUBLE_CLICK: 'simulatorStudio.step.actionDoubleClick',
  HOVER: 'simulatorStudio.step.actionHover',
  FILL: 'simulatorStudio.step.actionFill',
  TYPE: 'simulatorStudio.step.actionType',
  SELECT: 'simulatorStudio.step.actionSelect',
  CHECK: 'simulatorStudio.step.actionCheck',
  PRESS: 'simulatorStudio.step.actionPress',
  SCROLL: 'simulatorStudio.step.actionScroll',
  SWIPE: 'simulatorStudio.step.actionSwipe',
  WAIT_FOR: 'simulatorStudio.step.actionWaitFor',
  UPLOAD: 'simulatorStudio.step.actionUpload',
  ROTATE: 'simulatorStudio.step.actionRotate',
  SWITCH_TAB: 'simulatorStudio.step.actionSwitchTab',
  ASSERT_VISIBLE: 'simulatorStudio.step.actionAssertVisible',
  ASSERT_HIDDEN: 'simulatorStudio.step.actionAssertHidden',
  ASSERT_TEXT: 'simulatorStudio.step.actionAssertText',
  ASSERT_URL: 'simulatorStudio.step.actionAssertUrl',
};

/** The codes of scenarios/simulatorScenario.check.ts on the server. */
export const ISSUE_KEY: KeyMap = {
  STEP_INCOMPLETE: 'simulatorStudio.check.stepIncomplete',
  UNKNOWN_VARIABLE: 'simulatorStudio.check.unknownVariable',
  SNAPSHOT_REFERENCE: 'simulatorStudio.check.snapshotReference',
  CSS_SELECTOR: 'simulatorStudio.check.cssSelector',
  ACCOUNT_MISSING: 'simulatorStudio.check.accountMissing',
  ACCOUNT_MISMATCH: 'simulatorStudio.check.accountMismatch',
  ACCOUNT_UNUSABLE: 'simulatorStudio.check.accountUnusable',
  ACCOUNT_NOT_FOR_AUTOMATION: 'simulatorStudio.check.accountNotForAutomation',
  ACCOUNT_NOT_FOR_RECORDING: 'simulatorStudio.check.accountNotForRecording',
  APPLICATION_MISSING: 'simulatorStudio.check.applicationMissing',
  APPLICATION_DISABLED: 'simulatorStudio.check.applicationDisabled',
  RECORDING_NOT_ALLOWED: 'simulatorStudio.check.recordingNotAllowed',
  PRODUCTION_READ_ONLY: 'simulatorStudio.check.productionReadOnly',
  DEVICE_MISSING: 'simulatorStudio.check.deviceMissing',
  NO_ASSERTION: 'simulatorStudio.check.noAssertion',
};
