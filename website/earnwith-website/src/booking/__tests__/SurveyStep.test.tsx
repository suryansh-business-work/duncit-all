// @vitest-environment jsdom
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { CrmSurveyAnswers } from '@duncit/utils';
import { fill } from '../copy';
import type { ActiveSurvey } from '../operations';
import { SurveyStep } from '../SurveyStep';
import { copy, SURVEY } from './fixtures';

function Harness({ survey = SURVEY, onContinue, onBack }: Readonly<{ survey?: ActiveSurvey; onContinue: () => void; onBack: (() => void) | null }>) {
  const [answers, setAnswers] = useState<CrmSurveyAnswers>({});
  return (
    <>
      <SurveyStep survey={survey} answers={answers} onAnswers={setAnswers} onContinue={onContinue} onBack={onBack} copy={copy} />
      <output data-testid="answers">{JSON.stringify(answers)}</output>
    </>
  );
}

const answers = () => JSON.parse(screen.getByTestId('answers').textContent ?? '{}') as CrmSurveyAnswers;

describe('SurveyStep', () => {
  it('asks one section at a time and holds each until its required questions are answered', async () => {
    const onContinue = vi.fn();
    const onBack = vi.fn();
    const user = userEvent.setup();
    render(<Harness onContinue={onContinue} onBack={onBack} />);

    expect(screen.getByRole('heading', { name: 'Your experience' })).toHaveFocus();
    expect(screen.getByText('Tell us a little')).toBeInTheDocument();
    expect(screen.getByText('Any group counts')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: copy.continue }));
    expect(screen.getByRole('alert')).toHaveTextContent(fill(copy.required, { label: 'Have you hosted before?' }));
    expect(screen.getByRole('group', { name: 'Have you hosted before? *' })).toHaveAttribute('aria-invalid', 'true');

    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: copy.continue }));
    expect(screen.getByRole('alert')).toHaveTextContent('Which days suit you?');

    await user.click(screen.getByRole('checkbox', { name: 'Sat' }));
    await user.click(screen.getByRole('checkbox', { name: 'Sun' }));
    await user.click(screen.getByRole('checkbox', { name: 'Sat' }));
    expect(answers().q2).toEqual({ value: '', values: ['Sun'] });
    await user.click(screen.getByRole('button', { name: copy.continue }));

    expect(await screen.findByRole('heading', { name: 'About you' })).toBeInTheDocument();
    expect(screen.getByText(SURVEY.title)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: copy.back }));
    expect(await screen.findByRole('heading', { name: 'Your experience' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Yes' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: copy.back }));
    expect(onBack).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: copy.continue }));
    await screen.findByRole('heading', { name: 'About you' });
    await user.type(screen.getByRole('textbox', { name: 'Instagram handle' }), '@asha');
    await user.click(screen.getByRole('button', { name: copy.continue }));
    expect(screen.getByRole('alert')).toHaveTextContent('Your idea');
    await user.type(screen.getByRole('textbox', { name: 'Your idea *' }), 'Clay nights');
    await user.click(screen.getByRole('button', { name: copy.continue }));

    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(answers()).toEqual({
      q1: { value: 'Yes', values: [] },
      q2: { value: '', values: ['Sun'] },
      q3: { value: '@asha', values: [] },
      q4: { value: 'Clay nights', values: [] },
    });
  });

  it('keeps an error showing while another field changes, and offers no Back from the first section without one', async () => {
    const user = userEvent.setup();
    const survey: ActiveSurvey = { id: 's', title: 'Quick', questions: [SURVEY.questions[4], SURVEY.questions[5]] };
    render(<Harness survey={survey} onContinue={vi.fn()} onBack={null} />);

    expect(screen.getByRole('heading', { name: copy.surveyFallbackTitle })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: copy.back })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: copy.continue }));
    await user.type(screen.getByRole('textbox', { name: 'Instagram handle' }), 'x');
    expect(screen.getByRole('alert')).toHaveTextContent('Your idea');
    expect(screen.getByRole('textbox', { name: 'Your idea *' })).toHaveAccessibleDescription('One or two lines');
  });
});
