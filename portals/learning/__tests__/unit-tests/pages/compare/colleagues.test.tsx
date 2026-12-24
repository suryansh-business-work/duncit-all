import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import ColleaguesPanel from '../../../../src/pages/compare/ColleaguesPanel';
import { colleagueRow, colleaguesAnswer } from '../../helpers/fixtures';
import { renderScreen, sentNamed, STAY_PENDING, type ScriptedAnswer, type SentOperation } from '../../helpers/render';

const mount = (answer: ScriptedAnswer, portal: string | null = 'crm', sent: SentOperation[] = []) =>
  renderScreen(<ColleaguesPanel portal={portal} />, { LearningColleagues: answer }, '/', sent);

describe('ColleaguesPanel', () => {
  it('holds the place while the colleagues load', () => {
    mount(STAY_PENDING);

    expect(screen.getByRole('status', { name: 'Loading your colleagues' })).toBeTruthy();
  });

  it('says in plain words how the team is doing against you, with both bars', async () => {
    mount(colleaguesAnswer());

    expect(await screen.findByText('Your colleagues have finished 64% on average; you are at 41%.')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Your progress: 41%' }).getAttribute('aria-valuenow')).toBe('41');
    expect(screen.getByRole('progressbar', { name: 'Team average: 64%' }).getAttribute('aria-valuenow')).toBe('64');
    expect(screen.getByText('You are number 2 of 2.')).toBeTruthy();
  });

  it('lists the colleagues ranked, with the signed-in person marked You and highlighted', async () => {
    mount(colleaguesAnswer());

    const list = await screen.findByRole('list', { name: 'Colleagues, ranked by progress' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    const amit = screen.getByTestId('colleague-amit');
    expect(within(amit).getByText('Amit Rao')).toBeTruthy();
    expect(within(amit).getByText('amit@duncit.test')).toBeTruthy();
    expect(within(amit).getByText('finished 5 of 10')).toBeTruthy();
    expect(within(amit).getByText('AR')).toBeTruthy();
    expect(within(amit).queryByText('You')).toBeNull();
    expect(amit.getAttribute('aria-current')).toBeNull();

    const me = screen.getByTestId('colleague-me');
    expect(within(me).getByText('You')).toBeTruthy();
    expect(me.getAttribute('aria-current')).toBe('true');
    expect(within(me).getByText('finished 41 of 100')).toBeTruthy();
    expect(within(me).getByText(/^Last active /)).toBeTruthy();
  });

  it('says Not yet for a colleague who has not started', async () => {
    mount(colleaguesAnswer({ rows: [colleagueRow('new', { last_active_at: null, rank: 1 })], total: 1 }));

    expect(await screen.findByText('Not yet')).toBeTruthy();
  });

  it('asks only for the console it is on, and for everything the person may watch on the dashboard', async () => {
    const sent: SentOperation[] = [];
    mount(colleaguesAnswer(), null, sent);

    await screen.findByTestId('colleagues-panel');
    expect(sentNamed(sent, 'LearningColleagues')[0]?.variables).toMatchObject({ portal: null, search: null, page: 1, page_size: 10 });
  });

  it('searches by what is typed and starts again from the first page', async () => {
    const sent: SentOperation[] = [];
    mount(colleaguesAnswer(), 'crm', sent);
    await screen.findByTestId('colleagues-panel');

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search colleagues' }), { target: { value: 'amit' } });

    await waitFor(() => expect(sentNamed(sent, 'LearningColleagues').at(-1)?.variables).toMatchObject({ portal: 'crm', search: 'amit', page: 1 }));
  });

  it('says so when nobody matches the search, and when nobody has started', async () => {
    const empty = colleaguesAnswer({ rows: [], total: 0, me: null, my_rank: null, team_size: 0 });
    mount(empty);
    expect(await screen.findByText('No colleagues have started this training yet.')).toBeTruthy();
    expect(screen.getByText(/Watch a video to appear in this list/)).toBeTruthy();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search colleagues' }), { target: { value: 'zed' } });
    expect(await screen.findByText('No colleague matches "zed".')).toBeTruthy();
  });

  it('counts the people in the training when the person is not in the list yet', async () => {
    mount(colleaguesAnswer({ me: null, my_rank: null, team_size: 5, rows: [colleagueRow('amit')], total: 1 }));

    expect(await screen.findByText('5 people in this training.')).toBeTruthy();
  });

  it('pages through more colleagues than fit on a page', async () => {
    const sent: SentOperation[] = [];
    mount(colleaguesAnswer({ total: 25, has_more: true }), 'crm', sent);
    await screen.findByTestId('colleagues-panel');

    fireEvent.click(screen.getByRole('button', { name: /page 2/i }));

    await waitFor(() => expect(sentNamed(sent, 'LearningColleagues').at(-1)?.variables).toMatchObject({ page: 2 }));
  });

  it('offers a retry when the comparison fails to load', async () => {
    let calls = 0;
    mount(() => {
      calls += 1;
      return calls === 1 ? new Error('Network down') : colleaguesAnswer();
    });

    expect(await screen.findByText("We couldn't load your colleagues.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Your colleagues have finished 64% on average; you are at 41%.')).toBeTruthy();
  });
});
