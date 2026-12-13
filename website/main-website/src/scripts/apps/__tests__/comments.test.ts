// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TUTORIAL_COMMENT_MAX } from '@duncit/utils';
import { copy } from '../../../lib/__tests__/apps-fixtures';
import { commentProblem, createComments, type CommentsDeps } from '../comments';
import type { VideoComment } from '../queries';
import { saveSession } from '../session';
import { submit, type } from './dom-fixtures';
import { Refusal, settle, stubApi } from './harness';

const URL = 'https://api.test/graphql';
const c = copy.comments;

const comment = (over: Partial<VideoComment> = {}): VideoComment => ({
  id: 'c1',
  text: 'Great tip',
  is_mine: false,
  created_at: '2026-12-01T10:00:00.000Z',
  author: { full_name: 'Ravi Kumar', profile_photo: null },
  ...over,
});
const page = (rows: VideoComment[], extra: { total?: number; has_more?: boolean; page?: number } = {}) => ({
  tutorialComments: { rows, total: extra.total ?? rows.length, page: extra.page ?? 1, has_more: extra.has_more ?? false },
});

let root: HTMLElement;
let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  document.body.innerHTML = '<div id="comments"></div>';
  root = document.getElementById('comments') as HTMLElement;
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.documentElement.lang = '';
});

const deps = (over: Partial<CommentsDeps> = {}): CommentsDeps => ({ url: URL, copy: c, signIn: vi.fn(async () => true), onAuthChange: vi.fn(), ...over });
const rows = () => [...root.querySelectorAll('li')];
const status = () => root.querySelector('[role="status"]')?.textContent;
const more = () => [...root.querySelectorAll('button')].find((button) => button.textContent === c.more) as HTMLButtonElement;

describe('commentProblem', () => {
  it('asks for some text, and for less than the limit, like the server', () => {
    expect(commentProblem('   ', c)).toBe(c.required);
    expect(commentProblem('x'.repeat(TUTORIAL_COMMENT_MAX + 1), c)).toBe(`Keep it under ${TUTORIAL_COMMENT_MAX} characters.`);
    expect(commentProblem(` ${'x'.repeat(TUTORIAL_COMMENT_MAX)} `, c)).toBe('');
  });
});

describe('createComments', () => {
  it('lists a video\'s comments to anyone, with name, picture or initial, and date', async () => {
    document.documentElement.lang = 'en-IN';
    const api = stubApi({ SiteTutorialComments: page([comment(), comment({ id: 'c2', author: { full_name: ' ', profile_photo: 'https://cdn.test/a.jpg' }, created_at: 'not a date' }), comment({ id: 'c3', author: null })]) });
    const panel = createComments(root, deps());
    panel.show('t1');
    await settle();
    expect(api.sent[0].variables).toEqual({ tutorial_id: 't1', page: 1 });
    expect(rows()).toHaveLength(3);
    expect(rows()[0].textContent).toContain('Ravi Kumar');
    expect(rows()[0].textContent).toContain('R');
    expect(rows()[0].querySelector('time')?.textContent).not.toBe('');
    expect(rows()[1].querySelector('img')?.getAttribute('src')).toBe('https://cdn.test/a.jpg');
    expect(rows()[1].textContent).toContain(c.you);
    expect(rows()[1].querySelector('time')?.textContent).toBe('');
    expect(rows()[2].textContent).toContain(c.you);
    expect(root.textContent).toContain('3 comments');
    expect(more().hidden).toBe(true);
    expect(root.textContent).toContain(c.signIn);
  });

  it('says there are none yet, or that they could not be loaded', async () => {
    stubApi({ SiteTutorialComments: page([]) });
    const panel = createComments(root, deps());
    panel.show('t1');
    await settle();
    expect(status()).toBe(c.empty);
    stubApi({ SiteTutorialComments: new Refusal('down') });
    panel.show('t2');
    await settle();
    expect(status()).toBe(c.error);
    expect(warn).toHaveBeenCalledWith('comments not loaded', expect.any(Error));
  });

  it('loads more on request, and ignores answers for a video no longer shown', async () => {
    const api = stubApi({ SiteTutorialComments: (variables: Record<string, unknown>) => (variables.page === 1 ? page([comment()], { total: 2, has_more: true }) : page([comment({ id: 'c2' })], { total: 2, page: 2 })) });
    const panel = createComments(root, deps());
    panel.show('t1');
    await settle();
    expect(more().hidden).toBe(false);
    more().click();
    await settle();
    expect(rows()).toHaveLength(2);
    expect(api.sent[1].variables).toEqual({ tutorial_id: 't1', page: 2 });
    panel.show('t1');
    panel.show('t2');
    await settle();
    expect(api.sent.slice(-2).map((call) => call.variables.tutorial_id)).toEqual(['t1', 't2']);
    expect(rows()).toHaveLength(1);
    stubApi({ SiteTutorialComments: new Refusal('down') });
    panel.show('t3');
    panel.show('t4');
    await settle();
    expect(status()).toBe(c.error);
  });

  it('signs a visitor in from the panel and tells the page; a sign-in left unfinished changes nothing', async () => {
    stubApi({ SiteTutorialComments: page([]) });
    const signIn = vi.fn(async () => true);
    const onAuthChange = vi.fn();
    createComments(root, deps({ signIn, onAuthChange }));
    (root.querySelector('button') as HTMLButtonElement).click();
    await settle();
    expect(onAuthChange).toHaveBeenCalledTimes(1);
    const cancelled = vi.fn(async () => false);
    const failed = vi.fn(async () => Promise.reject(new Error('closed')));
    document.body.innerHTML = '<div id="a"></div><div id="b"></div>';
    createComments(document.getElementById('a') as HTMLElement, deps({ signIn: cancelled, onAuthChange }));
    createComments(document.getElementById('b') as HTMLElement, deps({ signIn: failed, onAuthChange }));
    (document.querySelector('#a button') as HTMLButtonElement).click();
    (document.querySelector('#b button') as HTMLButtonElement).click();
    await settle();
    expect(onAuthChange).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('sign-in did not finish', expect.any(Error));
  });

  it('lets a signed-in member post a checked comment, counting as they type', async () => {
    saveSession('tok', 'Asha');
    const api = stubApi({ SiteTutorialComments: page([]), SiteAddTutorialComment: { addTutorialComment: comment({ id: 'new', text: 'Thanks!', is_mine: true }) } });
    const panel = createComments(root, deps());
    panel.show('t1');
    await settle();
    expect(root.textContent).toContain('Signed in as Asha');
    const field = root.querySelector('textarea') as HTMLTextAreaElement;
    const form = root.querySelector('form') as HTMLFormElement;
    submit(form);
    expect(root.querySelector('[role="alert"]')?.textContent).toBe(c.required);
    type(field, '  Thanks!  ');
    expect(root.querySelector('[role="alert"]')?.textContent).toBe('');
    expect(root.textContent).toContain(`11/${TUTORIAL_COMMENT_MAX}`);
    submit(form);
    await settle();
    expect(api.sent.at(-1)?.variables).toEqual({ tutorial_id: 't1', text: 'Thanks!' });
    expect(rows()[0].textContent).toContain('Thanks!');
    expect(field.value).toBe('');
    expect(root.textContent).toContain('1 comments');
    expect(status()).toBe('');
    expect((root.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('says when a comment could not be posted', async () => {
    saveSession('tok', '');
    stubApi({ SiteTutorialComments: page([]), SiteAddTutorialComment: new Refusal('nope') });
    const panel = createComments(root, deps());
    panel.show('t1');
    await settle();
    expect(root.textContent).toContain(`Signed in as ${c.you}`);
    type(root.querySelector('textarea') as HTMLTextAreaElement, 'Hi');
    submit(root.querySelector('form') as HTMLFormElement);
    await settle();
    expect(root.querySelector('[role="alert"]')?.textContent).toBe(c.failed);
  });

  it('lets a member delete their own comment, and says when that fails', async () => {
    saveSession('tok', 'Asha');
    stubApi({ SiteTutorialComments: page([comment({ is_mine: true }), comment({ id: 'c2' })]), SiteDeleteTutorialComment: { deleteMyTutorialComment: true } });
    const panel = createComments(root, deps());
    panel.show('t1');
    await settle();
    expect(rows()[1].querySelector(`button[aria-label="${c.remove}"]`)).toBeNull();
    (rows()[0].querySelector(`button[aria-label="${c.remove}"]`) as HTMLButtonElement).click();
    await settle();
    expect(rows()).toHaveLength(1);
    expect(root.textContent).toContain('1 comments');
    stubApi({ SiteTutorialComments: page([comment({ is_mine: true })], { total: 0 }), SiteDeleteTutorialComment: new Refusal('nope') });
    panel.show('t1');
    await settle();
    (rows()[0].querySelector(`button[aria-label="${c.remove}"]`) as HTMLButtonElement).click();
    await settle();
    expect(rows()).toHaveLength(1);
    expect(document.querySelector('[data-toast]')?.textContent).toBe(c.removeFailed);
    stubApi({ SiteTutorialComments: page([comment({ is_mine: true })], { total: 0 }), SiteDeleteTutorialComment: { deleteMyTutorialComment: true } });
    panel.show('t1');
    await settle();
    (rows()[0].querySelector(`button[aria-label="${c.remove}"]`) as HTMLButtonElement).click();
    await settle();
    expect(root.textContent).toContain('0 comments');
    expect(status()).toBe(c.empty);
  });

  it('signs out, says when comments are off, and reloads on refresh', async () => {
    saveSession('tok', 'Asha');
    const api = stubApi({ SiteTutorialComments: page([]) });
    const onAuthChange = vi.fn();
    const panel = createComments(root, deps({ onAuthChange }));
    panel.refresh();
    expect(api.ops()).toEqual([]);
    panel.show('t1');
    await settle();
    ([...root.querySelectorAll('button')].find((button) => button.textContent === c.signOut) as HTMLButtonElement).click();
    expect(onAuthChange).toHaveBeenCalled();
    expect(localStorage.getItem('duncit_web_token')).toBeNull();
    panel.setAllowed(false);
    expect(root.textContent).toContain(c.closed);
    expect(root.querySelector('form')).toBeNull();
    panel.refresh();
    await settle();
    expect(api.ops()).toEqual(['SiteTutorialComments', 'SiteTutorialComments']);
  });
});
