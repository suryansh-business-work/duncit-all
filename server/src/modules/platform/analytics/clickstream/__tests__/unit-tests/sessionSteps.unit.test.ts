import { applicationFor, cypressDraft, safePath, sessionToSteps, type RecordedEvent, type StepsDraft } from '../../simulator/sessionSteps';

/**
 * A recorded session as App & Web Simulator steps: what can be replayed is,
 * what was never captured (typed values) becomes a variable, and the gaps say so.
 */

const START = new Date('2026-12-02T10:00:00Z').getTime();

let seq = 0;
const ev = (over: Partial<RecordedEvent>): RecordedEvent => {
  seq += 1;
  return {
    id: `e${seq}`,
    event_name: 'element_click',
    occurred_at: new Date(START + seq * 1_000),
    platform: 'mweb',
    screen_name: 'Pods',
    path: '/pods',
    element_id: '',
    element_type: '',
    target_label: '',
    micro: null,
    ...over,
  };
};

beforeEach(() => {
  seq = 0;
});

describe('safePath / applicationFor', () => {
  it('keeps only the path: never the query or the fragment, never another host', () => {
    expect(safePath('/pods/abc?token=secret#frag')).toBe('/pods/abc');
    expect(safePath('/pods#otp=1234')).toBe('/pods');
    expect(safePath('//evil.example/x')).toBe('');
    expect(safePath('pods')).toBe('');
    expect(safePath('')).toBe('');
    expect(safePath(`/${'a'.repeat(400)}`)).toHaveLength(300);
  });

  it('replays the CRM app on the CRM web app and every other platform on mWeb', () => {
    expect(applicationFor('crm_android')).toBe('crm');
    expect(applicationFor('crm_ios')).toBe('crm');
    expect(applicationFor('android')).toBe('mweb');
    expect(applicationFor('web')).toBe('mweb');
  });
});

describe('sessionToSteps — steps', () => {
  it('navigates by path on the web, stripping the query', () => {
    const draft = sessionToSteps([ev({ event_name: 'screen_view', screen_name: 'Pod', path: '/pods/abc?ref=wa' })]);
    expect(draft.steps).toEqual([{ action: 'NAVIGATE', url: '/pods/abc', note: 'Open Pod' }]);
    expect(draft.application_key).toBe('mweb');
    expect(draft.gaps).toEqual([]);
    expect(draft.accuracy).toBe(1);
  });

  it('waits on a native screen instead of navigating, and says why', () => {
    const draft = sessionToSteps([ev({ event_name: 'screen_view', platform: 'android', screen_name: 'Home', path: '/home' })]);
    expect(draft.steps).toEqual([expect.objectContaining({ action: 'WAIT_FOR', ms: 500, optional: true })]);
    expect(draft.gaps).toHaveLength(2);
    expect(draft.accuracy).toBe(0);
  });

  it('also waits on a web screen with no usable path', () => {
    const draft = sessionToSteps([ev({ event_name: 'screen_view', path: 'https://duncit.com/pods' })]);
    expect(draft.steps[0].action).toBe('WAIT_FOR');
  });

  it('presses by test id first, by label second, and leaves out a press with neither', () => {
    const draft = sessionToSteps([
      ev({ element_id: 'book_btn', target_label: 'Book' }),
      ev({ element_id: 'menu_btn' }),
      ev({ target_label: 'Join' }),
      ev({}),
    ]);
    expect(draft.steps).toEqual([
      { action: 'CLICK', target: { test_id: 'book_btn' }, note: 'Press Book' },
      { action: 'CLICK', target: { test_id: 'menu_btn' }, note: 'Press menu_btn' },
      { action: 'CLICK', target: { role: 'button', name: 'Join' }, note: 'Press "Join" (matched by its label)' },
    ]);
    expect(draft.gaps).toEqual(['Some presses landed on parts of the screen with no test id or label; they are left out.']);
    // 1 + 1 + 0.5 + 0 over four presses.
    expect(draft.accuracy).toBe(0.63);
  });

  it('turns a focused field into a FILL of a variable, never of anything the member typed', () => {
    const draft = sessionToSteps([
      ev({ event_name: 'field_focused', element_id: 'Email Input#1', target_label: 'priya@example.com' }),
      ev({ event_name: 'field_focused', element_id: '###' }),
      ev({ event_name: 'field_focused', element_id: '' }),
    ]);
    expect(draft.variables).toEqual([
      { key: 'field_1_email_input_1', value: '', label: 'Test value for Email Input#1' },
      { key: 'field_2_value', value: '', label: 'Test value for ###' },
    ]);
    expect(draft.steps.map((step) => step.value)).toEqual(['{{field_1_email_input_1}}', '{{field_2_value}}']);
    expect(JSON.stringify(draft)).not.toContain('priya@example.com');
    // 0.5 + 0.5 over three fields (the one without a test id is lost).
    expect(draft.accuracy).toBe(0.33);
  });

  it('scrolls by the recorded depth and direction, kept between 10% and 90%', () => {
    const draft = sessionToSteps([
      ev({ event_name: 'scroll_ended', micro: { scroll_depth: 80, scroll_direction: 'up' } }),
      ev({ event_name: 'scroll_ended', micro: { scroll_depth: 5 } }),
      ev({ event_name: 'scroll_ended', micro: { scroll_depth: 100 } }),
      ev({ event_name: 'scroll_ended' }),
    ]);
    expect(draft.steps).toEqual([
      { action: 'SCROLL', direction: 'UP', distance: 0.8, note: 'Scroll up to about 80%' },
      { action: 'SCROLL', direction: 'DOWN', distance: 0.1, note: 'Scroll down to about 5%' },
      { action: 'SCROLL', direction: 'DOWN', distance: 0.9, note: 'Scroll down to about 100%' },
      { action: 'SCROLL', direction: 'DOWN', distance: 0.5, note: 'Scroll down to about 50%' },
    ]);
    expect(draft.accuracy).toBe(0.75);
  });

  it('goes back on back_pressed and ignores bare taps and other events', () => {
    const draft = sessionToSteps([ev({ event_name: 'element_tap', micro: { x: 0.2 } }), ev({ event_name: 'back_pressed' }), ev({ event_name: 'app_open' })]);
    expect(draft.steps).toEqual([{ action: 'BACK', note: 'Go back' }]);
    expect(draft.accuracy).toBe(1);
  });

  it('counts a submitted form as an interaction it could not replay', () => {
    expect(sessionToSteps([ev({ element_id: 'pay' }), ev({ event_name: 'form_submitted' })]).accuracy).toBe(0.5);
  });

  it('reads accuracy 0 when there was nothing to replay', () => {
    expect(sessionToSteps([ev({ event_name: 'app_open' })]).accuracy).toBe(0);
    expect(sessionToSteps([])).toMatchObject({ steps: [], accuracy: 0, application_key: 'mweb', error: null, had_network_failure: false });
  });
});

describe('sessionToSteps — order, slicing and errors', () => {
  it('replays events in the order they happened, whatever order they arrive in', () => {
    const first = ev({ element_id: 'first' });
    const second = ev({ element_id: 'second' });
    const draft = sessionToSteps([second, first]);
    expect(draft.steps.map((step) => step.target?.test_id)).toEqual(['first', 'second']);
  });

  it('stops at untilId, inclusive, and ignores an id it does not know', () => {
    const events = [ev({ element_id: 'a' }), ev({ element_id: 'b' }), ev({ element_id: 'c' })];
    expect(sessionToSteps(events, 'e2').steps.map((step) => step.target?.test_id)).toEqual(['a', 'b']);
    expect(sessionToSteps(events, 'missing').steps).toHaveLength(3);
    expect(sessionToSteps(events, null).steps).toHaveLength(3);
  });

  it('reports the last error inside the slice, with its code, and any network failure', () => {
    const events = [
      ev({ event_name: 'network_failure', screen_name: 'Pods' }),
      ev({ event_name: 'render_error', screen_name: 'Pod', micro: { error_code: 'E42' } }),
      ev({ element_id: 'retry' }),
      ev({ event_name: 'app_crash', screen_name: 'Checkout', micro: { error_code: 500 } }),
    ];
    expect(sessionToSteps(events, 'e3')).toMatchObject({ error: { event_name: 'render_error', screen_name: 'Pod', error_code: 'E42' }, had_network_failure: true });
    expect(sessionToSteps(events).error).toEqual({ event_name: 'app_crash', screen_name: 'Checkout', error_code: '' });
    expect(sessionToSteps(events.slice(2)).had_network_failure).toBe(false);
  });

  it('keeps the last 120 steps of a very long session and says so', () => {
    const draft = sessionToSteps(Array.from({ length: 130 }, () => ev({ event_name: 'back_pressed' })));
    expect(draft.steps).toHaveLength(120);
    expect(draft.gaps).toContain('The session had more than 120 steps; only the last 120 are kept.');
  });

  it('marks a CRM session for the CRM app', () => {
    expect(sessionToSteps([ev({ platform: 'crm_android', element_id: 'call' })]).application_key).toBe('crm');
  });
});

describe('cypressDraft', () => {
  const draft: StepsDraft = {
    application_key: 'mweb',
    steps: [
      { action: 'NAVIGATE', url: '/pods', note: 'Open Pods' },
      { action: 'CLICK', target: { test_id: 'book_btn' }, note: 'Press Book' },
      { action: 'CLICK', target: { role: 'button', name: "Don't go" }, note: 'Press' },
      { action: 'FILL', target: { test_id: 'email' }, value: '{{field_1_email}}', note: 'Fill' },
      { action: 'SCROLL', direction: 'UP', distance: 0.5, note: 'Scroll up' },
      { action: 'SCROLL', direction: 'DOWN', distance: 0.5, note: 'Scroll down' },
      { action: 'BACK', note: 'Go back' },
      { action: 'WAIT_FOR', ms: 500, note: 'The member was on Home', optional: true },
    ],
    variables: [{ key: 'field_1_email', value: '', label: 'Test value for email' }],
    gaps: ['Typed values are never recorded.'],
    accuracy: 0.876,
    had_network_failure: false,
    error: { event_name: 'render_error', screen_name: 'Pod', error_code: 'E42' },
  };

  it('writes each step as Cypress, escaping quotes, with the gaps and the expectation as comments', () => {
    const lines = cypressDraft("Priya's booking", draft).split('\n');
    expect(lines).toEqual([
      '// Draft generated from a recorded session (accuracy 88%). Review before use.',
      '// Gap: Typed values are never recorded.',
      String.raw`describe('Priya\'s booking', () => {`,
      "  it('replays the recorded journey', () => {",
      "    cy.visit('/pods');",
      `    cy.get('[data-testid="book_btn"]').click();`,
      String.raw`    cy.contains('Don\'t go').click();`,
      `    cy.get('[data-testid="email"]').clear().type(Cypress.env('field_1_email'));`,
      "    cy.scrollTo('top', { ensureScrollable: false });",
      "    cy.scrollTo('bottom', { ensureScrollable: false });",
      "    cy.go('back');",
      '    // The member was on Home',
      '    // Expected: no render_error on Pod (E42).',
      '  });',
      '});',
      '',
    ]);
  });

  it('asks for an assertion when no error was reproduced, and leaves out an empty code', () => {
    expect(cypressDraft('x', { ...draft, error: null })).toContain('    // Add the assertion this journey must satisfy.');
    expect(cypressDraft('x', { ...draft, error: { event_name: 'app_crash', screen_name: 'Pod', error_code: '' } })).toContain('    // Expected: no app_crash on Pod.');
  });
});
