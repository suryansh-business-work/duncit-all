import { describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import LearningDashboardPage from '../../../src/pages/dashboard/LearningDashboardPage';
import { portalsAnswer, renderScreen, STAY_PENDING, type ScriptedAnswer } from '../helpers/render';

const mount = (answer: ScriptedAnswer) => renderScreen(<LearningDashboardPage />, { StaffLearningPortals: answer });

describe('Learning dashboard', () => {
  it('titles the page and holds the card places while the consoles load', async () => {
    mount(STAY_PENDING);

    expect(screen.getByRole('heading', { level: 1, name: 'Learning' })).toBeTruthy();
    expect(await screen.findByRole('status', { name: 'Loading your training' })).toBeTruthy();
  });

  it('shows a card per console the person may watch, with its video count, each opening its training', async () => {
    mount(
      portalsAnswer([
        { portal: 'crm', label: 'CRM & Calling', count: 12 },
        { portal: 'finance', label: null, count: 1 },
        { portal: 'legal', label: null, count: 0 },
      ]),
    );

    const list = await screen.findByRole('list', { name: 'Your training by console' });
    const cards = within(list).getAllByRole('listitem');
    expect(cards.map((card) => within(card).getByRole('heading').textContent)).toEqual(['CRM & Calling', 'Finance', 'legal']);
    expect(within(cards[0] as HTMLElement).getByText('Videos: 12')).toBeTruthy();

    fireEvent.click(screen.getByRole('link', { name: /^Finance/ }));
    expect(screen.getByTestId('location').textContent).toBe('/learn/finance');
  });

  it('says so when no console has training for this person yet', async () => {
    mount(portalsAnswer([]));

    expect(await screen.findByText('There are no training videos for your consoles yet.')).toBeTruthy();
  });

  it('offers a retry when the consoles fail to load, and shows them once it works', async () => {
    let calls = 0;
    mount(() => {
      calls += 1;
      return calls === 1 ? new Error('Network down') : portalsAnswer([{ portal: 'support', label: null, count: 3 }]);
    });

    expect(await screen.findByText("We couldn't load your training.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Support' })).toBeTruthy();
  });
});
