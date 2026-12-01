// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { guard, show, type Installed } from '../helpers/guard.ts';

const TYPED = 'what somebody typed';

let installed: Installed;

beforeEach(() => {
  installed = guard({ selectors: ['.salary'] });
});

const click = (element: Element | null, at: MouseEventInit = {}): void => {
  element?.dispatchEvent(new MouseEvent('click', { bubbles: true, ...at }));
};
const fire = (element: EventTarget | null, type: string): void => {
  element?.dispatchEvent(new Event(type, { bubbles: true }));
};

/** The one thing that was reported. */
function report(): Record<string, unknown> {
  const reports = installed.reports();
  expect(reports).toHaveLength(1);
  return reports[0] ?? {};
}

describe('a click', () => {
  it('is reported by role, name and test id, as a share of the screen', () => {
    vi.stubGlobal('innerWidth', 400);
    vi.stubGlobal('innerHeight', 800);
    click(show('<button data-testid="join">  Join \n pod </button>'), { clientX: 100, clientY: 600 });
    expect(report()).toEqual({ type: 'CLICK', role: 'button', name: 'Join pod', test_id: 'join', placeholder: '', sensitive: false, x: 0.25, y: 0.75 });
  });

  it('inside something pressable is a click on that', () => {
    click(show('<a href="#"><span><b>Pods</b> near you</span></a>').querySelector('b'));
    expect(report()).toMatchObject({ role: 'link', name: 'Pods near you' });
  });

  it('on nothing pressable is a click on what is there', () => {
    click(show('<p>Welcome</p>'));
    expect(report()).toMatchObject({ role: '', name: 'Welcome' });
  });

  it('on the page itself is not reported', () => {
    document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(installed.sent).toEqual([]);
  });

  it('is not reported where nobody listens', () => {
    vi.unstubAllGlobals();
    expect(() => click(show('<button>Join</button>'))).not.toThrow();
    expect(installed.sent).toEqual([]);
  });

  it('is heard even when the application keeps it to itself', () => {
    const button = show('<button>Join</button>');
    button.addEventListener('click', (event) => event.stopPropagation());
    click(button);
    expect(report()).toMatchObject({ name: 'Join' });
  });
});

describe('a role', () => {
  it.each([
    ['<div role="tab">All</div>', 'tab'],
    ['<button role="switch">On</button>', 'switch'],
    ['<a href="#">Home</a>', 'link'],
    ['<button>Save</button>', 'button'],
    ['<select></select>', 'combobox'],
    ['<textarea></textarea>', 'textbox'],
    ['<input>', 'textbox'],
    ['<input type="email">', 'textbox'],
    ['<input type="checkbox">', 'checkbox'],
    ['<input type="radio">', 'radio'],
    ['<input type="submit">', 'button'],
    ['<input type="button">', 'button'],
    ['<input type="range">', 'slider'],
    ['<summary>More</summary>', ''],
  ])('of %s is %j', (html, role) => {
    click(show(html));
    // Pressing a box also changes it, which is a report of its own.
    expect(installed.reports().find((sent) => sent.type === 'CLICK')?.role).toBe(role);
  });
});

describe('a name', () => {
  it.each([
    ['what it is called', '<button aria-label="Close" title="t">x</button>', 'Close'],
    ['its label', '<input id="city" placeholder="p">', 'City'],
    ['its words', '<button title="t">Save</button>', 'Save'],
    ['its placeholder', '<input placeholder="Search pods" title="t">', 'Search pods'],
    ['its title', '<button title="Back"></button>', 'Back'],
    ['nothing', '<button></button>', ''],
  ])('is %s', (_what, html, name) => {
    const element = show(html);
    if (element.id) document.body.insertAdjacentHTML('beforeend', `<label for="${element.id}">City</label>`);
    click(element);
    expect(report().name).toBe(name);
  });

  it('is at most 80 characters', () => {
    click(show(`<button>${'x'.repeat(200)}</button>`));
    expect(report().name).toBe('x'.repeat(80));
  });

  it('leaves out words that are hidden inside it', async () => {
    const row = show('<a href="#">Host <span>ABCDE1234F</span> <em class="salary">42000</em> Delhi</a>');
    await vi.waitFor(() => expect(row.querySelector('span')?.hasAttribute('data-sim-mask')).toBe(true));
    click(row);
    expect(report().name).toBe('Host Delhi');
  });

  it('of something hidden is its label, never its words', async () => {
    const button = show('<button>rahul@duncit.com</button>');
    await vi.waitFor(() => expect(button.hasAttribute('data-sim-mask')).toBe(true));
    click(button);
    button.setAttribute('aria-label', 'Account');
    click(button);
    expect(installed.reports().map((sent) => sent.name)).toEqual(['', 'Account']);
  });
});

describe('what somebody typed or chose', () => {
  const type = (element: Element | null): Element | null => {
    if (element) (element as HTMLInputElement).value = TYPED;
    return element;
  };

  it.each([
    ['a text field', '<input placeholder="Name">', 'Name'],
    ['a password', '<input type="password" aria-label="Password">', 'Password'],
    ['a search', '<input type="search" title="Search">', 'Search'],
  ])('in %s is never reported', (_what, html, name) => {
    const field = type(show(html));
    fire(field, 'change');
    click(field);
    expect(installed.reports().map((sent) => sent.name)).toEqual([name, name]);
    expect(installed.sent.join('')).not.toContain(TYPED);
  });

  it.each([
    ['a text area the application keeps in step', `<textarea aria-label="Bio">${TYPED}</textarea>`, 'Bio'],
    ['a text area without a label', `<textarea placeholder="About you">${TYPED}</textarea>`, 'About you'],
    ['an editor', `<div contenteditable="true" tabindex="0">${TYPED}</div>`, ''],
    ['an editor with a role', `<div role="textbox" tabindex="0" aria-label="Message"><p>${TYPED}</p></div>`, 'Message'],
    ['a list that shows its choice', `<div role="combobox" tabindex="0" title="City">${TYPED}</div>`, 'City'],
    ['a list', `<select title="City"><option selected>${TYPED}</option></select>`, 'City'],
    ['a number field', `<span role="spinbutton" tabindex="0">${TYPED}</span>`, ''],
  ])('in %s is never reported', (_what, html, name) => {
    const field = show(html);
    fire(field, 'change');
    click(field.querySelector('p') ?? field);
    for (const sent of installed.reports()) expect(sent.name).toBe(name);
    expect(installed.sent.join('')).not.toContain(TYPED);
  });

  it('is never reported as part of what is around it', () => {
    const form = show(`<form data-testid="profile"><label>Bio <textarea>${TYPED}</textarea></label><label>City <select><option>${TYPED}</option></select></label><button>Save</button></form>`);
    fire(form, 'submit');
    fire(form.querySelector('label'), 'click');
    fire(form.querySelector('textarea'), 'change');
    expect(installed.reports().map(({ type: kind, name, test_id }) => ({ kind, name, test_id }))).toEqual([
      { kind: 'SUBMIT', name: 'Bio City Save', test_id: 'profile' },
      { kind: 'CLICK', name: 'Bio', test_id: '' },
      { kind: 'CHANGE', name: 'Bio', test_id: '' },
    ]);
    expect(installed.sent.join('')).not.toContain(TYPED);
  });
});

describe('a change', () => {
  it('is reported at the middle of what changed', () => {
    vi.stubGlobal('innerWidth', 400);
    vi.stubGlobal('innerHeight', 800);
    const field = show('<input type="checkbox" aria-label="Online">');
    vi.spyOn(field, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 200, width: 40, height: 20 } as DOMRect);
    fire(field, 'change');
    expect(report()).toMatchObject({ type: 'CHANGE', role: 'checkbox', name: 'Online', x: 0.3, y: 0.2625 });
  });

  it('of the page itself is not reported, and breaks nothing', () => {
    const failed = vi.fn();
    globalThis.addEventListener('error', failed);
    fire(document, 'change');
    fire(document, 'submit');
    globalThis.removeEventListener('error', failed);
    expect(installed.sent).toEqual([]);
    expect(failed).not.toHaveBeenCalled();
  });
});

describe('a sensitive field', () => {
  it.each([
    '<input type="password">',
    '<input autocomplete="one-time-code">',
    '<input autocomplete="cc-number">',
    '<input autocomplete="current-password">',
    '<input autocomplete="new-password">',
    '<input name="userPassword">',
    '<input name="OTP">',
    '<input id="otp-1">',
    '<input name="card_cvv">',
    '<input name="bank_account_number">',
  ])('is said to be one: %s', (html) => {
    fire(show(html), 'change');
    expect(report().sensitive).toBe(true);
  });

  it('is not what only holds a contact', () => {
    fire(show('<input type="email" aria-label="Email">'), 'change');
    expect(report()).toMatchObject({ sensitive: false, name: 'Email' });
  });
});
