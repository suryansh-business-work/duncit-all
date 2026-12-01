/**
 * The script every page of every session starts with, before any of its own.
 *
 * It does two jobs:
 *  - PRIVACY: hides password, OTP, card and contact fields, and any text that
 *    reads like a contact or an account number, before the page is painted —
 *    so the frames that reach a recording never held them. A frame is only used
 *    while this script answers for the page it came from (see session.ts).
 *  - INTERACTIONS: reports what was pressed or changed by its accessible name,
 *    never by what was typed, so a manual session can become a scenario.
 *
 * `installGuard` is sent to the browser as source, so it must not reach for
 * anything outside its own body.
 */

export interface GuardOptions {
  /** Also hide contacts, account numbers and other personal text. */
  maskPersonalText: boolean;
  /** Extra elements an application asks to hide. */
  selectors: readonly string[];
  /** The function the worker exposes to the page. */
  binding: string;
}

export const GUARD_BINDING = '__duncitSimReport';
export const GUARD_FLAG = '__duncitSimGuard';

/** A field whose value nobody but its owner may see or automate. */
export const SENSITIVE_FIELDS = [
  'input[type="password"]',
  'input[autocomplete="one-time-code"]',
  'input[autocomplete^="cc-"]',
  'input[autocomplete="current-password"]',
  'input[autocomplete="new-password"]',
  'input[name*="password" i]',
  'input[name*="otp" i]',
  'input[id*="otp" i]',
  'input[name*="cvv" i]',
  'input[name*="account_number" i]',
].join(',');

export const PERSONAL_FIELDS = ['input[type="email"]', 'input[type="tel"]', 'input[autocomplete^="tel"]', 'input[autocomplete="email"]'].join(',');

export interface GuardSelectors {
  sensitive: string;
  personal: string;
}

export function installGuard(options: GuardOptions, selectors: GuardSelectors, flag: string): void {
  const page = globalThis as unknown as Record<string, unknown>;
  if (page[flag]) return;

  const MARK = 'data-sim-mask';
  // A selector somebody typed may not parse, or not end; one such would take the whole rule down with it.
  const probe = document.createElement('sim-probe');
  const probed = document.createDocumentFragment();
  probed.append(probe);
  const isWhole = (selector: string): boolean => {
    try {
      return probed.querySelector(`${selector},sim-probe`) === probe;
    } catch {
      return false;
    }
  };
  const hidden = [selectors.sensitive, `[${MARK}]`, ...options.selectors.filter(isWhole)];
  if (options.maskPersonalText) hidden.push(selectors.personal);
  const rules = `${hidden.join(',')}{filter:blur(7px) !important;-webkit-text-security:disc !important;}`;

  const addStyle = (): void => {
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(rules);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    } catch {
      const style = document.createElement('style');
      style.textContent = rules;
      document.documentElement.append(style);
    }
  };
  addStyle();

  const PERSONAL = [
    /[\w.+-]{2,64}@[\w-]{2,64}(?:\.[\w-]{2,24})*/,
    /\+?\d(?:[\s-]?\d){9,17}/,
    /\b[A-Z]{4}0[A-Z0-9]{6}\b/,
    /\b[A-Z]{5}\d{4}[A-Z]\b/,
  ];
  const isPersonal = (text: string): boolean => PERSONAL.some((pattern) => pattern.test(text));

  const markText = (node: Text): void => {
    const parent = node.parentElement;
    if (!parent || parent.closest('script,style')) return;
    if (isPersonal(node.data)) parent.setAttribute(MARK, '');
    else if (parent.hasAttribute(MARK) && !isPersonal(parent.textContent)) parent.removeAttribute(MARK);
  };
  const markTree = (root: Node): void => {
    if (root.nodeType === Node.TEXT_NODE) markText(root as Text);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) markText(walker.currentNode as Text);
  };

  if (options.maskPersonalText) {
    new MutationObserver((changes) => {
      for (const change of changes) {
        if (change.type === 'characterData') markText(change.target as Text);
        else change.addedNodes.forEach(markTree);
      }
    }).observe(document, { subtree: true, childList: true, characterData: true });
    markTree(document);
  }

  const INTERACTIVE = 'a,button,input,select,textarea,label,summary,[role],[data-testid],[tabindex]';
  const text = (value: string | null | undefined): string => (value ?? '').replaceAll(/\s+/g, ' ').trim().slice(0, 80);
  // Elements whose text is what somebody typed or chose (React keeps a text area's text in step), or is hidden.
  const UNREADABLE = [
    ...hidden,
    'textarea,select,[contenteditable],[role="textbox"],[role="searchbox"],[role="combobox"],[role="spinbutton"]',
  ].join(',');
  const contentOf = (element: Element): string => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let content = '';
    while (walker.nextNode()) {
      const { data, parentElement } = walker.currentNode as Text;
      if (!parentElement?.closest(UNREADABLE)) content += data;
    }
    return text(content);
  };
  const labelOf = (element: Element): string => {
    const label = (element as HTMLInputElement).labels?.[0];
    return text(element.getAttribute('aria-label')) || (label ? contentOf(label) : '');
  };
  const nameOf = (element: Element): string => {
    if (element.matches(hidden.join(','))) return labelOf(element);
    return labelOf(element) || contentOf(element) || text(element.getAttribute('placeholder')) || text(element.getAttribute('title'));
  };
  const ROLES: Record<string, string> = { A: 'link', BUTTON: 'button', SELECT: 'combobox', TEXTAREA: 'textbox' };
  const INPUT_ROLES: Record<string, string> = { checkbox: 'checkbox', radio: 'radio', button: 'button', submit: 'button', range: 'slider' };
  const roleOf = (element: Element): string => {
    const explicit = element.getAttribute('role');
    if (explicit) return explicit;
    if (element.tagName === 'INPUT') return INPUT_ROLES[(element as HTMLInputElement).type] ?? 'textbox';
    return ROLES[element.tagName] ?? '';
  };

  const centre = (element: Element): { x: number; y: number } => {
    const box = element.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  };
  const report = (type: string, target: EventTarget | null, at?: { x: number; y: number }): void => {
    const send = page[options.binding];
    if (typeof send !== 'function' || !(target instanceof Element)) return;
    const element = target.closest(INTERACTIVE) ?? target;
    const point = at ?? centre(target);
    send(
      JSON.stringify({
        type,
        role: roleOf(element),
        name: nameOf(element),
        test_id: text(element.getAttribute('data-testid')),
        placeholder: text(element.getAttribute('placeholder')),
        sensitive: element.matches(selectors.sensitive),
        x: point.x / globalThis.innerWidth,
        y: point.y / globalThis.innerHeight,
      }),
    );
  };
  document.addEventListener('click', (event) => report('CLICK', event.target, { x: event.clientX, y: event.clientY }), true);
  document.addEventListener('change', (event) => report('CHANGE', event.target), true);
  document.addEventListener('submit', (event) => report('SUBMIT', event.target), true);

  // Said last: a guard that failed on the way has not been installed, and the picture stays held.
  Object.defineProperty(page, flag, { value: true, configurable: false, writable: false });
}

/** The source Playwright runs in every new document. */
export function guardSource(options: GuardOptions): string {
  const args = [options, { sensitive: SENSITIVE_FIELDS, personal: PERSONAL_FIELDS }, GUARD_FLAG];
  return `(${installGuard.toString()})(${args.map((value) => JSON.stringify(value)).join(',')});`;
}
