// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copy, hr, job } from '../../../lib/careers/__tests__/fixtures';
import { renderJobDetail } from '../../../lib/careers/render-detail';
import { renderJobList } from '../../../lib/careers/render-list';
import { askCareers } from '../api';
import { bootCareers } from '../boot';

const URL = 'https://api.test/graphql';

/** Answers each POST by what it asks for; a mutation is recorded like any other. */
function stubApi(answers: { list?: unknown; detail?: unknown; fail?: boolean } = {}) {
  const fetchMock = vi.fn(async (_url: string, init: { body: string }) => {
    const { query } = JSON.parse(init.body) as { query: string };
    if (answers.fail) return { status: 500, json: async () => ({ errors: [{ message: 'down' }] }) };
    if (query.includes('recordJobPostView')) return { status: 200, json: async () => ({ data: { recordJobPostView: true } }) };
    const data = query.includes('SiteCareerJobs') ? answers.list : answers.detail;
    return { status: 200, json: async () => ({ data }) };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const sent = (fetchMock: ReturnType<typeof stubApi>) =>
  fetchMock.mock.calls.map((call) => JSON.parse(call[1].body) as { query: string; variables?: Record<string, unknown> });

const replace = vi.fn();

function at(pathname: string) {
  vi.stubGlobal('location', { pathname, href: `https://duncit.com${pathname}`, replace });
}

function page(mode: 'list' | 'detail', content = ''): HTMLElement {
  document.body.innerHTML = `<h1 data-page-heading>Open role</h1><div data-careers data-mode="${mode}" data-graphql-url="${URL}">${content}</div>`;
  return document.querySelector('[data-careers]') as HTMLElement;
}

const detailData = { publicJobPost: job(), publicJobPosts: [], publicCareerSettings: hr };
const twoJobs = [job(), job({ id: 'j2', slug: 'designer', title: 'Designer', department: 'Design', location: 'Delhi', summary: 'Draw.' })];

beforeEach(() => {
  at('/careers/qa-tester');
  sessionStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  replace.mockReset();
});

describe('careers boot on a listing', () => {
  const change = (element: HTMLInputElement | HTMLSelectElement, value: string) => {
    element.value = value;
    element.dispatchEvent(new Event('input', { bubbles: true }));
  };

  it('does not ask again for jobs the server drew, and narrows them by search and picks', async () => {
    const fetchMock = stubApi();
    const root = page('list', renderJobList(twoJobs, hr, copy));
    await bootCareers(root, copy);
    expect(fetchMock).not.toHaveBeenCalled();
    const cards = [...root.querySelectorAll<HTMLElement>('[data-job]')];
    const none = root.querySelector('[data-careers-nomatch]') as HTMLElement;
    const search = root.querySelector('input[name=q]') as HTMLInputElement;
    change(search, ' DRAW ');
    expect(cards.map((card) => card.hidden)).toEqual([true, false]);
    change(search, '');
    change(root.querySelector('select[name=location]') as HTMLSelectElement, 'Lucknow');
    expect(cards.map((card) => card.hidden)).toEqual([false, true]);
    expect(none.hidden).toBe(true);
    change(search, 'nothing like this');
    expect(none.hidden).toBe(false);
    const submit = new Event('submit', { cancelable: true });
    root.querySelector('form')?.dispatchEvent(submit);
    expect(submit.defaultPrevented).toBe(true);
  });

  it('narrows by the picks alone on a bar with no search box', async () => {
    const root = page('list', '<div data-careers-rendered><form data-careers-filters></form><ul><li data-job></li></ul></div>');
    await bootCareers(root, copy);
    const card = root.querySelector('[data-job]') as HTMLElement;
    card.hidden = true;
    root.querySelector('form')?.dispatchEvent(new Event('change'));
    // Nothing picked and nothing typed shows every card, with or without a "no match" line.
    expect(card.hidden).toBe(false);
  });

  it('asks its own address when the page names no API', async () => {
    const fetchMock = stubApi({ list: { publicJobPosts: [], publicCareerSettings: hr } });
    const root = page('list');
    delete root.dataset.graphqlUrl;
    await bootCareers(root, copy);
    expect(fetchMock.mock.calls[0][0]).toBe('');
  });

  it('loads and draws the jobs when the server did not', async () => {
    stubApi({ list: { publicJobPosts: [job()], publicCareerSettings: hr } });
    const root = page('list');
    await bootCareers(root, copy);
    expect(root.querySelector('h3')?.textContent).toBe('QA Tester');
  });

  it('shows the friendly line and logs the reason when loading fails', async () => {
    stubApi({ fail: true });
    const root = page('list');
    await bootCareers(root, copy);
    expect(root.textContent).toContain('We could not load the roles');
    expect(console.error).toHaveBeenCalledWith('careers page failed to load', expect.objectContaining({ message: 'down' }));
  });

  it('refuses an answer with no data, naming the status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ status: 502, json: async () => ({}) })));
    await expect(askCareers(URL, '{ x }')).rejects.toThrow('HTTP 502');
  });
});

describe('careers boot on a job page', () => {
  it('counts a first visit once per browser session', async () => {
    const fetchMock = stubApi();
    const content = renderJobDetail({ job: job(), others: [], hr }, copy);
    await bootCareers(page('detail', content), copy);
    await bootCareers(page('detail', content), copy);
    expect(sent(fetchMock).map((body) => body.variables)).toEqual([
      { job_id: 'j1', first_view: true },
      { job_id: 'j1', first_view: false },
    ]);
  });

  it('draws the job itself when the server did not, retitling the page', async () => {
    const fetchMock = stubApi({ detail: detailData });
    const root = page('detail');
    await bootCareers(root, copy);
    expect(sent(fetchMock)[0].variables).toEqual({ slug: 'qa-tester' });
    expect(document.querySelector('[data-page-heading]')?.textContent).toBe('QA Tester');
    expect(document.title).toBe('QA Tester — Careers');
    expect(root.querySelector('[data-apply-role]')).not.toBeNull();
  });

  it('goes back to the listing for a job that is not there, or no job at all', async () => {
    stubApi({ detail: { ...detailData, publicJobPost: null } });
    await bootCareers(page('detail'), copy);
    expect(replace).toHaveBeenCalledWith('/careers');
    at('/careers/post');
    const fetchMock = stubApi();
    await bootCareers(page('detail'), copy);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledTimes(2);
  });

  it('draws a job even on a page without a hero heading', async () => {
    stubApi({ detail: detailData });
    const root = page('detail');
    document.querySelector('[data-page-heading]')?.remove();
    await bootCareers(root, copy);
    expect(document.title).toBe('QA Tester — Careers');
  });

  it('counts nothing without a job, and never as new when storage is blocked', async () => {
    const fetchMock = stubApi();
    await bootCareers(page('detail', '<div data-careers-rendered></div>'), copy);
    expect(fetchMock).not.toHaveBeenCalled();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await bootCareers(page('detail', renderJobDetail({ job: job(), others: [], hr }, copy)), copy);
    expect(sent(fetchMock)[0].variables).toEqual({ job_id: 'j1', first_view: false });
  });

  it('logs a visit that could not be counted and leaves the page as it is', async () => {
    stubApi({ fail: true });
    const root = page('detail', renderJobDetail({ job: job(), others: [], hr }, copy));
    await bootCareers(root, copy);
    expect(console.warn).toHaveBeenCalledWith('job view not counted', expect.any(Error));
    expect(root.querySelector('[data-job-id]')).not.toBeNull();
  });
});

describe('sharing a job', () => {
  const content = () => renderJobDetail({ job: job(), others: [], hr }, copy);
  const click = async () => {
    (document.querySelector('[data-job-share]') as HTMLButtonElement).click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  const label = () => document.querySelector('[data-job-share] span')?.textContent;
  const useNavigator = (value: Record<string, unknown>) => vi.stubGlobal('navigator', value);

  beforeEach(() => {
    stubApi();
  });

  it('opens the share sheet where there is one', async () => {
    const share = vi.fn(async () => undefined);
    useNavigator({ share });
    await bootCareers(page('detail', content()), copy);
    await click();
    expect(share).toHaveBeenCalledWith({ title: document.title, url: 'https://duncit.com/careers/qa-tester' });
    expect(label()).toBe('Share this role');
  });

  it('copies the link otherwise, and says so to screen readers too', async () => {
    const writeText = vi.fn(async () => undefined);
    useNavigator({ clipboard: { writeText } });
    await bootCareers(page('detail', content()), copy);
    await click();
    expect(writeText).toHaveBeenCalledWith('https://duncit.com/careers/qa-tester');
    expect(label()).toBe('Link copied');
    expect(document.querySelector('[data-job-share-status]')?.textContent).toBe('Link copied');
  });

  it('stays quiet when the visitor closes the sheet, and says when sharing failed', async () => {
    const abort = Object.assign(new Error('closed'), { name: 'AbortError' });
    const share = vi.fn().mockRejectedValueOnce(abort).mockRejectedValueOnce(new Error('denied'));
    useNavigator({ share });
    await bootCareers(page('detail', content()), copy);
    await click();
    expect(label()).toBe('Share this role');
    expect(console.error).not.toHaveBeenCalled();
    await click();
    expect(label()).toBe('Could not share. Copy the address from your browser.');
    expect(console.error).toHaveBeenCalledWith('job share failed', expect.any(Error));
  });

  it('logs a crash in announcing, and tolerates a button without its parts', async () => {
    useNavigator({ clipboard: { writeText: async () => undefined } });
    const root = page('detail', '<div data-careers-rendered><button data-job-share></button></div>');
    await bootCareers(root, copy);
    await click();
    expect(console.error).not.toHaveBeenCalled();
    const broken = page('detail', content());
    await bootCareers(broken, copy);
    const status = broken.querySelector('[data-job-share-status]') as HTMLElement;
    Object.defineProperty(status, 'textContent', {
      set() {
        throw new Error('detached');
      },
    });
    await click();
    expect(console.error).toHaveBeenCalledWith('job share failed', expect.any(Error));
  });
});
