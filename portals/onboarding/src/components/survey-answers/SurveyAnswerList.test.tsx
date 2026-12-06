import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import SurveyAnswerList from './SurveyAnswerList';

const items = [
  { label: 'What will you teach?', answer: 'Pottery' },
  { label: 'Anything else?', answer: '' },
];

describe('SurveyAnswerList', () => {
  it('lists each question with its answer and a dash for a blank one', () => {
    render(<SurveyAnswerList items={items} />);
    expect(screen.getByText('What will you teach?')).toBeInTheDocument();
    expect(screen.getByText('Pottery')).toBeInTheDocument();
    expect(screen.getByText('Anything else?')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('says nothing is on file when there are no answers and nothing is loading', () => {
    render(<SurveyAnswerList items={[]} />);
    expect(screen.getByText('No survey answers on file.')).toBeInTheDocument();
  });

  it('shows a spinner instead of the empty message while loading', () => {
    render(<SurveyAnswerList items={[]} loading />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByText('No survey answers on file.')).not.toBeInTheDocument();
  });

  it('keeps showing answers already in hand during a refetch', () => {
    render(<SurveyAnswerList items={items} loading />);
    expect(screen.getByText('Pottery')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('renders the heading only when one is given', () => {
    const { rerender } = render(<SurveyAnswerList items={items} title="Survey answers" />);
    expect(screen.getByText('Survey answers')).toBeInTheDocument();
    rerender(<SurveyAnswerList items={items} />);
    expect(screen.queryByText('Survey answers')).not.toBeInTheDocument();
  });
});
