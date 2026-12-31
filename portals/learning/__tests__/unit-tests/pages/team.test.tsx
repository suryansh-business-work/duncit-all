import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import ManagerOnly from '../../../src/components/ManagerOnly';
import TeamPage from '../../../src/pages/team/TeamPage';
import UserReportPage from '../../../src/pages/team/UserReportPage';
import { dailyPoint } from '../helpers/fixtures';
import { codedError, portalsAnswer, renderScreen, sentNamed, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../helpers/render';

const session = vi.hoisted(() => ({ roles: ['LEARNING_MANAGER'] as string[], loading: false }));
vi.mock('@duncit/app-settings', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/app-settings')>()), useSession: () => session }));
vi.mock('@duncit/table', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/table')>()), DuncitTable: (await import('../helpers/fakeTable')).default }));
vi.mock('@mui/x-date-pickers/DatePicker', async () => ({ DatePicker: (await import('../helpers/fakeDatePicker')).FakeDatePicker }));
vi.mock('react-chartjs-2', () => ({ Bar: (props: { 'aria-label'?: string }) => <canvas role="img" aria-label={props['aria-label']} /> }));

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PORTALS = portalsAnswer([
  { portal: 'crm', label: 'CRM & Calling', count: 4 },
  { portal: 'finance', label: null, count: 2 },
]);

const teamRow = (id: string, over: Record<string, unknown> = {}) => ({
  __typename: 'LearningTeamRow',
  user_id: id,
  name: `Person ${id}`,
  roles: ['SUPPORT', 'SALES'],
  videos_completed: 5,
  videos_total: 10,
  percent_complete: 50,
  hours_watched: 2,
  active_days: 4,
  streak_days: 1,
  last_active_at: '2026-12-23T10:00:00.000Z',
  flags: ['skipped_ahead'],
  ...over,
});
const teamPage = (rows: unknown[]) => ({ learningTeamOverview: { __typename: 'LearningTeamPage', rows, total: rows.length, page: 1, page_size: 10, has_more: false } });

const mountTeam = (team: ScriptedAnswer, route = '/team', sent: SentOperation[] = []) =>
  renderScreen(<TeamPage />, { StaffLearningPortals: PORTALS, LearningTeamOverview: team }, route, sent);

beforeEach(() => {
  session.roles = ['LEARNING_MANAGER'];
  session.loading = false;
  // The default range ends today: on 31 December its start was the very day a test picks.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T06:00:00.000Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('ManagerOnly', () => {
  it('shows its page to a manager', () => {
    renderScreen(<ManagerOnly><p>Secret</p></ManagerOnly>, {});
    expect(screen.getByText('Secret')).toBeTruthy();
  });

  it('shows a super admin the page too', () => {
    session.roles = ['SUPER_ADMIN'];
    renderScreen(<ManagerOnly><p>Secret</p></ManagerOnly>, {});
    expect(screen.getByText('Secret')).toBeTruthy();
  });

  it('tells anyone else why, with a way back', () => {
    session.roles = ['SUPPORT'];
    renderScreen(<ManagerOnly><p>Secret</p></ManagerOnly>, {});

    expect(screen.queryByText('Secret')).toBeNull();
    expect(screen.getByText('Only Learning managers can open this page.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'All training' }).getAttribute('href')).toBe('/');
  });

  it('shows nothing while the roles are still loading, so a manager never sees a flash of the refusal', () => {
    session.loading = true;
    session.roles = [];
    renderScreen(<ManagerOnly><p>Secret</p></ManagerOnly>, {});

    expect(screen.queryByText('Secret')).toBeNull();
    expect(screen.queryByText('Only Learning managers can open this page.')).toBeNull();
  });
});

describe('Team progress', () => {
  it('lists the team for the last month with progress, time, streak, last activity and plain notes', async () => {
    const sent: SentOperation[] = [];
    mountTeam(teamPage([teamRow('a'), teamRow('b', { last_active_at: null, flags: [] })]), '/team', sent);

    const first = await screen.findByTestId('row-a');
    expect(within(first).getByText('Person a')).toBeTruthy();
    expect(within(first).getByText('Support, Sales')).toBeTruthy();
    expect(within(first).getByRole('progressbar', { name: 'Person a: 5 of 10 videos completed' })).toBeTruthy();
    expect(within(first).getByText('5 of 10')).toBeTruthy();
    expect(within(first).getByText('Skipped parts')).toBeTruthy();
    const second = screen.getByTestId('row-b');
    expect(within(second).getByText('Not yet')).toBeTruthy();
    expect(within(second).getByText('Nothing to note')).toBeTruthy();
    const variables = sentNamed(sent, 'LearningTeamOverview')[0]?.variables;
    expect(variables).toMatchObject({ portal: null, search: null, page: 1, page_size: 10 });
    expect(variables?.from).toMatch(DAY);
    expect(variables?.to).toMatch(DAY);
  });

  it('opens a person report from their row, keeping the filters in the address', async () => {
    mountTeam(teamPage([teamRow('a')]), '/team?portal=crm&from=2026-12-01&to=2026-12-24');

    fireEvent.click(await screen.findByTestId('row-a'));

    expect(screen.getByTestId('location').textContent).toBe('/team/a?portal=crm&from=2026-12-01&to=2026-12-24');
  });

  it('says so when nobody has watched anything in the range', async () => {
    mountTeam(teamPage([]));

    expect(await screen.findByText('No one has watched anything in this period.')).toBeTruthy();
  });

  it('narrows to one console and back to all of them, in the address', async () => {
    const sent: SentOperation[] = [];
    mountTeam(teamPage([teamRow('a')]), '/team', sent);
    await screen.findByTestId('row-a');

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Console' }));
    fireEvent.click(await screen.findByRole('option', { name: 'CRM & Calling' }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toContain('portal=crm'));
    await waitFor(() => expect(sentNamed(sent, 'LearningTeamOverview').at(-1)?.variables).toMatchObject({ portal: 'crm' }));

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Console' }));
    fireEvent.click(await screen.findByRole('option', { name: 'All consoles' }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).not.toContain('portal='));
  });

  it('changes the dates from the pickers, and drops a cleared or impossible one back to the default', async () => {
    mountTeam(teamPage([teamRow('a')]));
    await screen.findByTestId('row-a');

    fireEvent.change(screen.getByRole('textbox', { name: 'From' }), { target: { value: '2026-12-02' } });
    await waitFor(() => expect(screen.getByTestId('location').textContent).toContain('from=2026-12-02'));
    fireEvent.change(screen.getByRole('textbox', { name: 'To' }), { target: { value: '2026-12-10' } });
    await waitFor(() => expect(screen.getByTestId('location').textContent).toContain('to=2026-12-10'));

    fireEvent.change(screen.getByRole('textbox', { name: 'From' }), { target: { value: '' } });
    await waitFor(() => expect(screen.getByTestId('location').textContent).not.toContain('from='));
    fireEvent.change(screen.getByRole('textbox', { name: 'To' }), { target: { value: 'not a day' } });
    await waitFor(() => expect(screen.getByTestId('location').textContent).not.toContain('to='));
  });

  it('asks the server nothing while the start is after the end, and says what to fix', async () => {
    const sent: SentOperation[] = [];
    mountTeam(teamPage([teamRow('a')]), '/team?from=2026-12-24&to=2026-12-01', sent);

    expect(await screen.findByText('Fix the dates above to see the team.')).toBeTruthy();
    expect(screen.getByText('The start date is after the end date.')).toBeTruthy();
    expect(sentNamed(sent, 'LearningTeamOverview')).toHaveLength(0);
  });

  it('asks for no more than a year at a time', async () => {
    mountTeam(teamPage([]), '/team?from=2024-01-01&to=2026-12-01');

    expect(await screen.findByText('Pick at most 366 days.')).toBeTruthy();
  });

  it('shows the managers-only note to anyone else, and no table', async () => {
    session.roles = ['SUPPORT'];
    mountTeam(teamPage([teamRow('a')]));

    expect(await screen.findByText('Only Learning managers can see the team.')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});

const REPORT = {
  __typename: 'LearningUserReport',
  user_id: 'u1',
  name: 'Amit Rao',
  email: 'amit@duncit.test',
  roles: ['SUPPORT'],
  from: '2026-12-01',
  to: '2026-12-24',
  videos_total: 10,
  videos_completed: 4,
  hours_watched: 2.5,
  active_days: 6,
  streak_days: 2,
  longest_gap_days: 3,
  continuous: false,
  verdict: 'Amit studied on 6 of the 24 days and finished 4 of 10 videos.',
  flags: ['sped_through'],
  daily: [dailyPoint('2026-12-22', 30, { fast_minutes: 10 }), dailyPoint('2026-12-24', 45)],
  portals: [{ __typename: 'LearningPortalProgress', portal: 'crm', label: 'CRM & Calling', videos_total: 6, videos_completed: 3, seconds_total: 7200, seconds_watched: 3600, bytes_total: 1024 ** 3 }],
  videos: [
    {
      __typename: 'LearningVideoReport',
      tutorial_id: 'a',
      title: 'Making a call',
      portal: 'crm',
      playlist: 'Calling basics',
      duration_sec: 125,
      coverage_pct: 80,
      completed: true,
      watch_seconds: 100,
      skipped_seconds: 120,
      skip_count: 3,
      avg_speed: 1.5,
      max_speed: 2,
      sessions: 2,
      first_watched_at: '2026-12-22T09:00:00.000Z',
      last_watched_at: '2026-12-23T09:00:00.000Z',
      flags: ['skipped_ahead'],
    },
    {
      __typename: 'LearningVideoReport',
      tutorial_id: 'b',
      title: 'Follow ups',
      portal: 'crm',
      playlist: null,
      duration_sec: 60,
      coverage_pct: 10,
      completed: false,
      watch_seconds: 6,
      skipped_seconds: 0,
      skip_count: 1,
      avg_speed: 1,
      max_speed: 1,
      sessions: 1,
      first_watched_at: null,
      last_watched_at: null,
      flags: [],
    },
  ],
};
const reportAnswer = (over: Record<string, unknown> = {}) => ({ learningUserReport: { ...REPORT, ...over } });

const mountReport = (report: ScriptedAnswer, route = '/team/u1?from=2026-12-01&to=2026-12-24', sent: SentOperation[] = []) =>
  renderScreen(<UserReportPage userId="u1" />, { StaffLearningPortals: PORTALS, LearningUserReport: report }, route, sent);

describe('One person report', () => {
  it("opens with the person's name, the verdict in a sentence and the notes in plain words", async () => {
    const sent: SentOperation[] = [];
    mountReport(reportAnswer(), '/team/u1?from=2026-12-01&to=2026-12-24', sent);

    expect(await screen.findByRole('heading', { level: 1, name: 'Amit Rao' })).toBeTruthy();
    expect(screen.getByTestId('report-verdict').textContent).toContain('Amit studied on 6 of the 24 days');
    expect(screen.getByText('Watched very fast')).toBeTruthy();
    expect(screen.getByText('Longest gap: 3 days')).toBeTruthy();
    expect(within(screen.getByTestId('report-completed')).getByText('4 / 10')).toBeTruthy();
    expect(within(screen.getByTestId('report-streak')).getByText('2 days')).toBeTruthy();
    expect(sentNamed(sent, 'LearningUserReport')[0]?.variables).toEqual({ user_id: 'u1', from: '2026-12-01', to: '2026-12-24', portal: null });
  });

  it('says a person who studied every day is learning continuously, and a single day of gap in singular', async () => {
    mountReport(reportAnswer({ continuous: true, longest_gap_days: 1 }));

    expect(await screen.findByText('Learning continuously')).toBeTruthy();
    expect(within(screen.getByTestId('report-gap')).getByText('1 day')).toBeTruthy();
  });

  it('draws the daily chart with the fast part separate, the progress per console and each video with how it was watched', async () => {
    mountReport(reportAnswer());

    expect(await screen.findByRole('img', { name: /Minutes watched per day/ })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'CRM & Calling: 3 of 6 videos completed' })).toBeTruthy();
    const row = screen.getByTestId('row-a');
    expect(within(row).getByText('Making a call')).toBeTruthy();
    expect(within(row).getByText('2 min in 3 jumps')).toBeTruthy();
    expect(within(row).getByText('1.5x on average, up to 2x')).toBeTruthy();
    expect(within(row).getByText('Skipped parts')).toBeTruthy();
    expect(within(row).getByText('80%')).toBeTruthy();
    expect(within(row).getByText('Yes')).toBeTruthy();
    expect(within(row).getByText('CRM')).toBeTruthy();
    const other = screen.getByTestId('row-b');
    expect(within(other).getByText('0 min in 1 jump')).toBeTruthy();
    expect(within(other).getByText('Nothing to note')).toBeTruthy();
    expect(within(other).getByText('No')).toBeTruthy();
  });

  it('holds the places while the report loads', async () => {
    mountReport(STAY_PENDING);

    expect(await screen.findByRole('status', { name: 'Loading the report' })).toBeTruthy();
  });

  it('says so when the server refuses the report, or the person is not found', async () => {
    mountReport(codedError('FORBIDDEN'));
    expect(await screen.findByText('Only Learning managers can see the team.')).toBeTruthy();
  });

  it('says the person was not found', async () => {
    mountReport(codedError('NOT_FOUND'));
    expect(await screen.findByText('This person was not found.')).toBeTruthy();
  });

  it('offers a retry when the report fails to load', async () => {
    let calls = 0;
    mountReport(() => {
      calls += 1;
      return calls === 1 ? new Error('Network down') : reportAnswer();
    });

    expect(await screen.findByText("We couldn't load this report.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Amit Rao' })).toBeTruthy();
  });

  it('asks nothing for a range the server would refuse, and links back to the team with the same filters', async () => {
    const sent: SentOperation[] = [];
    mountReport(reportAnswer(), '/team/u1?portal=crm&from=2026-12-24&to=2026-12-01', sent);

    expect(await screen.findByText('Fix the dates above to see the team.')).toBeTruthy();
    expect(sentNamed(sent, 'LearningUserReport')).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Back to the team' }).getAttribute('href')).toBe('/team?portal=crm&from=2026-12-24&to=2026-12-01');
  });

  it('shows the managers-only note to anyone else', async () => {
    session.roles = ['SUPPORT'];
    mountReport(reportAnswer());

    expect(await screen.findByText('Only Learning managers can see the team.')).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 1, name: 'Amit Rao' })).toBeNull();
  });
});
