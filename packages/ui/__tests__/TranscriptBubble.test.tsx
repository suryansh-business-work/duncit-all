import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { formatTime } from '@duncit/app-settings';
import { TranscriptBubble } from '../src/TranscriptBubble';

const labels = { agentLabel: 'You', leadLabel: 'Contact' };

describe('TranscriptBubble', () => {
  it('puts the agent on the right with their label and the time spoken', () => {
    const at = '2026-12-15T10:00:00.000Z';
    render(
      <ul>
        <TranscriptBubble speaker="AGENT" text={'Hello\nthere'} at={at} {...labels} />
      </ul>
    );
    const item = screen.getByRole('listitem');
    expect(item).toHaveAttribute('data-speaker', 'AGENT');
    expect(item).toHaveStyle({ alignSelf: 'flex-end' });
    expect(screen.getByText(`You · ${formatTime(new Date(at))}`)).toBeInTheDocument();
    expect(screen.getByText(/Hello/)).toHaveTextContent('Hello there');
  });

  it('puts the contact on the left and leaves the time out when it is unknown', () => {
    render(
      <ul>
        <TranscriptBubble speaker="LEAD" text="Hi" at={null} {...labels} />
      </ul>
    );
    expect(screen.getByRole('listitem')).toHaveStyle({ alignSelf: 'flex-start' });
    expect(screen.getByText('Contact')).toBeInTheDocument();
    expect(screen.queryByText('You')).not.toBeInTheDocument();
  });
});
