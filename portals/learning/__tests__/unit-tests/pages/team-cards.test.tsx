import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import TeamPage from '../../../src/pages/team/TeamPage';
import { teamColumns } from '../../../src/pages/team/teamColumns';
import { codedError, portalsAnswer, renderScreen, sentNamed, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../helpers/render';

const session = vi.hoisted(() => ({ roles: ['LEARNING_MANAGER'] as string[], loading: false }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/app-settings')>()), useSession: () => session }));
vi.mock('@mui/x-date-pickers/DatePicker', async () => ({ DatePicker: (await import('../helpers/fakeDatePicker')).FakeDatePicker }));

const teamRow = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'LearningTeamRow',
  user_id: id,
  name: `Person ${id}`,
  roles: ['CRM_MANAGER'],
  videos_completed: 5,
  videos_total: 10,
  percent_complete: 50,
  hours_watched: 2,
  active_days: 4,
  streak_days: 1,
  last_active_at: '2026-12-23T10:00:00.000Z',
  flags: [],
  ...over,
});
const teamPage = (rows: unknown[], total = rows.length) => ({ learningTeamOverview: { __typename: 'LearningTeamPage', rows, total, page: 1, page_size: 10, has_more: false } });

const mount = (team: ScriptedAnswer, sent: SentOperation[] = []) =>
  renderScreen(<TeamPage />, { StaffLearningPortals: portalsAnswer([{ portal: 'crm', label: 'CRM', count: 1 }]), LearningTeamOverview: team }, '/team', sent);

// A narrow screen: every width query below the breakpoint matches.
beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('max-width'),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }));
});

describe('the team on a narrow screen', () => {
  it('is a card per person, progress first, with the role in plain words, and opens the report', async () => {
    mount(teamPage([teamRow('a'), teamRow('b', { last_active_at: null, roles: [] })]));

    const list = await screen.findByRole('list', { name: 'Team progress' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText(/CRM Manager/)).toBeTruthy();
    expect(within(list).getByText(/Not yet/)).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();

    fireEvent.click(within(list).getByRole('button', { name: /Person a/ }));
    expect(screen.getByTestId('location').textContent).toContain('/team/a?');
  });

  it('searches by name and pages through the people', async () => {
    const sent: SentOperation[] = [];
    mount((variables) => teamPage([teamRow(`p${String(variables.page)}`)], 25), sent);

    fireEvent.click(await screen.findByRole('button', { name: 'Go to page 2' }));
    expect(await screen.findByText('Person p2')).toBeTruthy();

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: ' riya ' } });
    await waitFor(() => expect(sentNamed(sent, 'LearningTeamOverview').at(-1)?.variables).toMatchObject({ search: 'riya', page: 1, page_size: 10 }));
  });

  it('holds the place while loading', async () => {
    mount(STAY_PENDING);

    expect(await screen.findByRole('status', { name: /Loading/ })).toBeTruthy();
  });

  it('says nobody matches', async () => {
    mount(teamPage([]));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Team progress' })).toBeNull();
  });

  it('says the team could not be loaded and asks again on retry', async () => {
    const sent: SentOperation[] = [];
    mount(codedError('INTERNAL_SERVER_ERROR'), sent);

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(sentNamed(sent, 'LearningTeamOverview')).toHaveLength(2));
  });
});

describe('teamColumns', () => {
  const t = (key: string) => key;

  it('pins the name only when asked to, and puts the progress right after it', () => {
    expect(teamColumns(t, String, true)[0]?.pinned).toBe('left');
    expect(teamColumns(t, String)[0]?.pinned).toBeUndefined();
    expect(teamColumns(t, String).map((column) => column.field).slice(0, 2)).toEqual(['name', 'percent_complete']);
  });
});
