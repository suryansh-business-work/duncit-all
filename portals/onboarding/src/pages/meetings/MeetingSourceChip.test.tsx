import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import MeetingSourceChip from './MeetingSourceChip';

describe('MeetingSourceChip', () => {
  it('renders nothing for an in-app request', () => {
    const { container } = render(<MeetingSourceChip meeting={{ source: 'APP', is_guest: false }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing for an older row that carries no source at all', () => {
    const { container } = render(<MeetingSourceChip meeting={{}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('marks a website booking made with an account', () => {
    render(<MeetingSourceChip meeting={{ source: 'WEBSITE', is_guest: false }} />);
    expect(screen.getByTestId('meeting-source-chip')).toHaveTextContent('Website');
    expect(screen.queryByText('Website guest')).not.toBeInTheDocument();
  });

  it('calls out a website guest booking', () => {
    render(<MeetingSourceChip meeting={{ source: 'WEBSITE', is_guest: true }} />);
    expect(screen.getByTestId('meeting-source-chip')).toHaveTextContent('Website guest');
  });
});
