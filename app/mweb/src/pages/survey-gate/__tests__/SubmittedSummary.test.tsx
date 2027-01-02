import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SubmittedSummary from '../SubmittedSummary';
import type { ActiveSurvey } from '../queries';

const survey = {
  id: 'sv1',
  title: 'Survey',
  questions: [
    { qid: 'years', label: 'How long have you been doing this?' },
    { qid: 'days', label: 'Which days suit you?' },
  ],
} as unknown as ActiveSurvey;

describe('SubmittedSummary', () => {
  it('folds the answers into one row and opens to each question', () => {
    render(
      <SubmittedSummary
        survey={survey}
        answers={[
          { qid: 'years', value: '1 – 3 years' },
          { qid: 'days', values: ['Sat', 'Sun'] },
          { qid: 'blank', value: '  ' },
        ]}
      />,
    );
    expect(screen.getByTestId('submitted-summary-preview')).toHaveTextContent('1 – 3 years · Sat, Sun');
    const row = screen.getByRole('button', { name: /Your answers/ });
    expect(row).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('How long have you been doing this?')).toBeInTheDocument();
    expect(screen.getByText('Which days suit you?')).toBeInTheDocument();
    expect(screen.queryByText('blank')).not.toBeInTheDocument();
  });

  it('names a question it no longer knows by its id', () => {
    render(<SubmittedSummary survey={survey} answers={[{ qid: 'gone', value: 'Yes' }]} />);
    fireEvent.click(screen.getByRole('button', { name: /Your answers/ }));
    expect(screen.getByText('gone')).toBeInTheDocument();
  });

  it('draws nothing when no question was answered', () => {
    const { container } = render(<SubmittedSummary survey={survey} answers={[{ qid: 'years', value: '' }]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
