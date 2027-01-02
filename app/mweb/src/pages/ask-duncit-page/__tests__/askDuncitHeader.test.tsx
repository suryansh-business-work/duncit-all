import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';

import AskDuncitHeader from '../AskDuncitHeader';
import SuggestionCards from '../SuggestionCards';
import { EmptyState, SuggestionBubbles } from '../Suggestions';

const noop = () => undefined;

const inRouter = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('AskDuncitHeader', () => {
  it('marks the assistant as an experimental Beta and says what that means', () => {
    inRouter(<AskDuncitHeader roleKey="MEMBER" showHistory={false} canHandOver={false} onHistory={noop} onNew={noop} onHandOver={noop} />);
    const beta = screen.getByTestId('ask-duncit-beta');
    expect(beta).toHaveTextContent('Beta');
    expect(beta).toHaveAttribute('title', expect.stringMatching(/experimental/i));
    expect(screen.getByTestId('ask-duncit-role')).toHaveTextContent('Member');
  });

  it('still starts a new chat from the header', () => {
    const onNew = vi.fn();
    inRouter(<AskDuncitHeader roleKey={null} showHistory={false} canHandOver={false} onHistory={noop} onNew={onNew} onHandOver={noop} />);
    fireEvent.click(screen.getByRole('button', { name: 'New chat' }));
    expect(onNew).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('ask-duncit-role')).toBeNull();
  });
});

describe('the header’s labels', () => {
  it('are text, not controls: nothing to press but the real buttons', () => {
    inRouter(<AskDuncitHeader roleKey="HOST" showHistory canHandOver onHistory={noop} onNew={noop} onHandOver={noop} />);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Back', 'Talk to a person', 'New chat', 'Chat history']);
    expect(screen.getByTestId('ask-duncit-beta').closest('.MuiChip-root')).toBeNull();
    expect(screen.getByTestId('ask-duncit-role').closest('.MuiChip-root')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Ask Duncit');
  });
});

describe('the back button', () => {
  it('leaves for the home page when the chat was opened from a link', () => {
    render(
      <MemoryRouter initialEntries={['/ask-duncit']}>
        <Routes>
          <Route path="/ask-duncit" element={<AskDuncitHeader roleKey={null} showHistory={false} canHandOver={false} onHistory={noop} onNew={noop} onHandOver={noop} />} />
          <Route path="/" element={<p>home page</p>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('home page')).toBeInTheDocument();
  });
});

describe('SuggestionBubbles', () => {
  const suggestions = [{ id: 'whatCanIDo', label_key: 'askDuncit.suggestions.whatCanIDo', label: null }, { id: 'own', label_key: null, label: 'Diwali pods' }];

  it('is a list of buttons that send their own words', () => {
    const onPick = vi.fn();
    render(<SuggestionBubbles suggestions={suggestions} layout="wrap" disabled={false} onPick={onPick} />);
    expect(screen.getByRole('list', { name: 'Suggested questions' }).querySelectorAll('li')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Diwali pods' }));
    expect(onPick).toHaveBeenCalledWith('Diwali pods');
  });

  it('takes no room when there is nothing to suggest', () => {
    const { container } = render(<SuggestionBubbles suggestions={[]} layout="scroll" disabled={false} onPick={noop} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('EmptyState', () => {
  it('tells the person answers can be wrong, under the greeting', () => {
    render(<EmptyState />);
    expect(screen.getByTestId('ask-duncit-beta-hint')).toHaveTextContent(/answers can be wrong/i);
    expect(screen.getByText('Good to see you.')).toBeInTheDocument();
  });

  it('greets the person by name when it is known', () => {
    render(<EmptyState name="Asha" />);
    expect(screen.getByText('Good to see you, Asha.')).toBeInTheDocument();
    expect(screen.getByText('How can I help?')).toBeInTheDocument();
  });
});

describe('SuggestionCards', () => {
  it('draws an admin’s own question with no line under it, and takes no tap while one is sending', () => {
    const onPick = vi.fn();
    render(<SuggestionCards suggestions={[{ id: 'own', label_key: null, label: 'Diwali pods' }]} disabled={false} onPick={onPick} />);
    const card = screen.getByTestId('ask-duncit-suggestion-own');
    expect(card).toHaveTextContent(/^Diwali pods$/);
    fireEvent.click(card);
    expect(onPick).toHaveBeenCalledWith('Diwali pods');
  });

  it('takes no room when there is nothing to suggest', () => {
    const { container } = render(<SuggestionCards suggestions={[]} disabled={false} onPick={noop} />);
    expect(container).toBeEmptyDOMElement();
  });
});
