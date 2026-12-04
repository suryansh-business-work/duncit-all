/**
 * A recorded session as App & Web Simulator steps (spec §8). Pure.
 *
 * What can be replayed is replayed: screens become NAVIGATE steps on mWeb,
 * presses become CLICKs on the same test id (React Native's testID is the
 * web build's data-testid), scrolls become SCROLLs, back becomes BACK. What
 * was never captured stays out, and says so: no value a person typed is in
 * the events, so a field becomes a FILL of a `{{variable}}` the tester fills
 * with test data, and nothing here ever signs in as the member — the scenario
 * runs on staging with a test account the tester picks.
 *
 * Accuracy is the share of recorded interactions that became a faithful step.
 */

export interface RecordedEvent {
  id: string;
  event_name: string;
  occurred_at: Date;
  platform: string;
  screen_name: string;
  path: string;
  element_id: string;
  element_type: string;
  target_label: string;
  micro?: Record<string, unknown> | null;
}

export interface ScenarioStepDraft {
  action: 'NAVIGATE' | 'BACK' | 'CLICK' | 'SCROLL' | 'FILL' | 'WAIT_FOR' | 'ASSERT_URL';
  url?: string;
  target?: { test_id?: string; role?: string; name?: string };
  value?: string;
  direction?: 'UP' | 'DOWN';
  distance?: number;
  ms?: number;
  note: string;
  optional?: boolean;
}

export interface StepsDraft {
  application_key: string;
  steps: ScenarioStepDraft[];
  variables: { key: string; value: string; label: string }[];
  gaps: string[];
  accuracy: number;
  had_network_failure: boolean;
  error: { event_name: string; screen_name: string; error_code: string } | null;
}

const MAX_STEPS = 120;
const INTERACTIONS = new Set(['screen_view', 'element_click', 'element_tap', 'scroll_ended', 'back_pressed', 'field_focused', 'form_submitted']);
const ERRORS = new Set(['render_error', 'app_crash', 'network_failure', 'navigation_failed', 'validation_failed']);

/** Native screens have route names, not paths: the member app's mWeb twin is driven by its test ids instead. */
const isWeb = (platform: string) => platform === 'mweb' || platform === 'web';

/** Only the path of a URL: a query or a fragment may carry a code or a token, so neither is ever kept. */
export function safePath(path: string): string {
  const bare = path.split(/[?#]/, 1)[0] ?? '';
  return bare.startsWith('/') && !bare.startsWith('//') ? bare.slice(0, 300) : '';
}

export function applicationFor(platform: string): string {
  if (platform === 'crm_android' || platform === 'crm_ios') return 'crm';
  return 'mweb';
}

const isWordChar = (char: string) => (char >= 'a' && char <= 'z') || (char >= '0' && char <= '9');

/** `field_2_email_input` from a test id: lowercase letters and digits joined by single underscores. */
function variableName(index: number, component: string): string {
  const words: string[] = [];
  let word = '';
  for (const char of component.toLowerCase()) {
    if (isWordChar(char)) {
      word += char;
      continue;
    }
    if (word) words.push(word);
    word = '';
  }
  if (word) words.push(word);
  return `field_${index}_${words.join('_').slice(0, 20) || 'value'}`;
}

interface Builder {
  steps: ScenarioStepDraft[];
  variables: StepsDraft['variables'];
  gaps: Set<string>;
  faithful: number;
  interactions: number;
}

function addScreen(builder: Builder, event: RecordedEvent): void {
  const path = safePath(event.path);
  if (isWeb(event.platform) && path) {
    builder.steps.push({ action: 'NAVIGATE', url: path, note: `Open ${event.screen_name}` });
    builder.faithful += 1;
  } else {
    builder.steps.push({ action: 'WAIT_FOR', ms: 500, note: `The member was on ${event.screen_name} (native screen; reached through the steps around it)`, optional: true });
    builder.gaps.add('Native screens are reached through the presses around them; a screen opened from a push or a deep link may not be reachable this way.');
  }
}

function addClick(builder: Builder, event: RecordedEvent): void {
  if (event.element_id) {
    builder.steps.push({ action: 'CLICK', target: { test_id: event.element_id }, note: `Press ${event.target_label || event.element_id}` });
    builder.faithful += 1;
  } else if (event.target_label) {
    builder.steps.push({ action: 'CLICK', target: { role: 'button', name: event.target_label }, note: `Press "${event.target_label}" (matched by its label)` });
    builder.faithful += 0.5;
  } else {
    builder.gaps.add('Some presses landed on parts of the screen with no test id or label; they are left out.');
  }
}

function addField(builder: Builder, event: RecordedEvent): void {
  if (!event.element_id) return;
  const key = variableName(builder.variables.length + 1, event.element_id);
  builder.variables.push({ key, value: '', label: `Test value for ${event.element_id}` });
  builder.steps.push({ action: 'FILL', target: { test_id: event.element_id }, value: `{{${key}}}`, note: 'What the member typed was never recorded: fill in test data' });
  builder.gaps.add('Typed values are never recorded; every field is a variable to fill with test data.');
  builder.faithful += 0.5;
}

function addScroll(builder: Builder, event: RecordedEvent): void {
  const depth = typeof event.micro?.scroll_depth === 'number' ? event.micro.scroll_depth : 50;
  const direction = event.micro?.scroll_direction === 'up' ? 'UP' : 'DOWN';
  builder.steps.push({ action: 'SCROLL', direction, distance: Math.min(0.9, Math.max(0.1, depth / 100)), note: `Scroll ${direction.toLowerCase()} to about ${Math.round(depth)}%` });
  builder.faithful += 0.75;
}

function addEvent(builder: Builder, event: RecordedEvent): void {
  if (INTERACTIONS.has(event.event_name)) builder.interactions += 1;
  switch (event.event_name) {
    case 'screen_view':
      addScreen(builder, event);
      break;
    case 'element_click':
      addClick(builder, event);
      break;
    case 'element_tap':
      // A bare touch with coordinates only: the press on the component it hit is its own element_click.
      builder.interactions -= 1;
      break;
    case 'field_focused':
      addField(builder, event);
      break;
    case 'scroll_ended':
      addScroll(builder, event);
      break;
    case 'back_pressed':
      builder.steps.push({ action: 'BACK', note: 'Go back' });
      builder.faithful += 1;
      break;
    default:
      break;
  }
}

/** The steps of a session, up to (and including) `untilId` when given — replaying one event, or reproducing an error. */
export function sessionToSteps(events: readonly RecordedEvent[], untilId?: string | null): StepsDraft {
  const ordered = [...events].sort((a, b) => a.occurred_at.getTime() - b.occurred_at.getTime());
  const stop = untilId ? ordered.findIndex((event) => event.id === untilId) : -1;
  const slice = stop >= 0 ? ordered.slice(0, stop + 1) : ordered;
  const builder: Builder = { steps: [], variables: [], gaps: new Set(), faithful: 0, interactions: 0 };
  for (const event of slice) addEvent(builder, event);
  const error = [...slice].reverse().find((event) => ERRORS.has(event.event_name));
  if (builder.steps.length > MAX_STEPS) {
    builder.gaps.add(`The session had more than ${MAX_STEPS} steps; only the last ${MAX_STEPS} are kept.`);
    builder.steps = builder.steps.slice(-MAX_STEPS);
  }
  const platform = ordered[0]?.platform ?? 'mweb';
  if (!isWeb(platform)) builder.gaps.add('Recorded on a native app: replayed on its mWeb twin, which shares its flows and test ids but not every native feature.');
  return {
    application_key: applicationFor(platform),
    steps: builder.steps,
    variables: builder.variables,
    gaps: [...builder.gaps],
    accuracy: builder.interactions > 0 ? Math.min(1, Math.round((builder.faithful / builder.interactions) * 100) / 100) : 0,
    had_network_failure: slice.some((event) => event.event_name === 'network_failure'),
    error: error ? { event_name: error.event_name, screen_name: error.screen_name, error_code: typeof error.micro?.error_code === 'string' ? error.micro.error_code : '' } : null,
  };
}

/** A Cypress draft of the steps — a starting point a person reviews, never a test that passes as is. */
export function cypressDraft(name: string, draft: StepsDraft): string {
  const lines = draft.steps.map((step) => {
    const target = step.target?.test_id ? `cy.get('[data-testid="${step.target.test_id}"]')` : `cy.contains('${(step.target?.name ?? '').replaceAll("'", String.raw`\'`)}')`;
    switch (step.action) {
      case 'NAVIGATE':
        return `    cy.visit('${step.url}');`;
      case 'CLICK':
        return `    ${target}.click();`;
      case 'FILL':
        return `    ${target}.clear().type(Cypress.env('${step.value?.replaceAll(/[{}]/g, '') ?? 'value'}'));`;
      case 'SCROLL':
        return `    cy.scrollTo('${step.direction === 'UP' ? 'top' : 'bottom'}', { ensureScrollable: false });`;
      case 'BACK':
        return '    cy.go(\'back\');';
      default:
        return `    // ${step.note}`;
    }
  });
  const expectation = draft.error ? `    // Expected: no ${draft.error.event_name} on ${draft.error.screen_name}${draft.error.error_code ? ` (${draft.error.error_code})` : ''}.` : '    // Add the assertion this journey must satisfy.';
  return [
    `// Draft generated from a recorded session (accuracy ${Math.round(draft.accuracy * 100)}%). Review before use.`,
    ...draft.gaps.map((gap) => `// Gap: ${gap}`),
    `describe('${name.replaceAll("'", String.raw`\'`)}', () => {`,
    "  it('replays the recorded journey', () => {",
    ...lines,
    expectation,
    '  });',
    '});',
    '',
  ].join('\n');
}
