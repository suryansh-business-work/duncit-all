import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import IdDocumentsReview from './IdDocumentsReview';

describe('IdDocumentsReview', () => {
  it('shows each switched-on document with its number and a link to its scan', () => {
    render(
      <IdDocumentsReview
        docs={[
          { kind: 'PASSPORT', number: 'K1234567', image_url: 'https://i/p.jpg' },
          { kind: 'VOTER_ID', number: '', image_url: '' },
        ]}
      />,
    );
    expect(screen.getByText('Passport number')).toBeInTheDocument();
    expect(screen.getByText('K1234567')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View document' })).toHaveAttribute('href', 'https://i/p.jpg');
    expect(screen.getByText('Voter ID number')).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(screen.queryByText('Driving Licence number')).not.toBeInTheDocument();
  });

  it('renders nothing for a record with no document switched on', () => {
    const { container } = render(<IdDocumentsReview docs={null} inline />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lays its rows out inline for the host review', () => {
    render(<IdDocumentsReview docs={[{ kind: 'PASSPORT', number: 'K1234567', image_url: '' }]} inline />);
    expect(screen.getByText('K1234567')).toBeInTheDocument();
  });
});
