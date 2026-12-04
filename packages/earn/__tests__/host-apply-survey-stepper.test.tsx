/**
 * The section-stepped survey both host-apply surfaces and mWeb's survey gate
 * render (moved here from mWeb's survey-gate suite with the component). One
 * step per SECTION, required fields block Next / Submit, and the surface hears
 * about each section change so it can scroll to the top.
 */
import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SurveyStepper, type SurveyAnswerState } from '../src/host-apply/SurveyStepper';
import { splitSections } from '../src/host-apply/surveySections';
import { makeSurvey, q, t } from './host-apply-test-utils';

const TWO_SECTIONS = [
  q({ qid: 'sec1', type: 'SECTION', label: 'Section One' }),
  q({ qid: 'a', type: 'TEXT', label: 'Required A', required: true }),
  q({ qid: 'sec2', type: 'SECTION', label: 'Section Two' }),
  q({ qid: 'b', type: 'TEXT', label: 'Field B' }),
];

describe('SurveyStepper', () => {
  it('renders the Continue button and submits empty when there are no input questions', () => {
    const onSubmit = vi.fn();
    render(<SurveyStepper survey={makeSurvey([])} submitting={false} onSubmit={onSubmit} t={t} />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onSubmit).toHaveBeenCalledWith([]);
  });

  it('honors a custom submitLabel and disables the empty-state button while submitting', () => {
    render(<SurveyStepper survey={makeSurvey([])} submitting onSubmit={vi.fn()} t={t} submitLabel="Finish" />);
    expect(screen.getByRole('button', { name: 'Finish' })).toBeDisabled();
  });

  it('renders a single section (no progress bar) and submits text answers', () => {
    const onSubmit = vi.fn();
    render(
      <SurveyStepper
        survey={makeSurvey([q({ qid: 'name', type: 'TEXT', label: 'Your name' })])}
        submitting={false}
        onSubmit={onSubmit}
        t={t}
      />,
    );
    // single step => no progress bar => the section falls back to the survey title
    expect(screen.getByText('My Survey')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Alice' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onSubmit).toHaveBeenCalledWith([{ qid: 'name', value: 'Alice' }]);
  });

  it('titles an untitled survey’s first section "Survey"', () => {
    render(
      <SurveyStepper
        survey={makeSurvey([q({ qid: 'name', type: 'TEXT', label: 'Your name' })], '')}
        submitting={false}
        onSubmit={vi.fn()}
        t={t}
      />,
    );
    expect(screen.getByText('Survey')).toBeInTheDocument();
  });

  it('blocks Next when a required field is empty and shows a warning', () => {
    const onSubmit = vi.fn();
    const onStepChange = vi.fn();
    render(
      <SurveyStepper survey={makeSurvey(TWO_SECTIONS)} submitting={false} onSubmit={onSubmit} t={t} onStepChange={onStepChange} />,
    );
    const bar = screen.getByRole('progressbar', { name: 'Section One' });
    expect(bar).toHaveAttribute('aria-valuenow', '1');
    expect(bar).toHaveAttribute('aria-valuemax', '2');
    expect(screen.getByText('Section One')).toBeInTheDocument();
    expect(screen.queryByText('Section Two')).not.toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('alert')).toHaveTextContent('This field is required: Required A');
    expect(onSubmit).not.toHaveBeenCalled();
    // A refused Next stays on the section, so nothing scrolls.
    expect(onStepChange).not.toHaveBeenCalled();
  });

  it('advances through sections, allows Back, tells the surface each time, and submits the full payload', () => {
    const onSubmit = vi.fn();
    const onStepChange = vi.fn();
    render(
      <SurveyStepper
        survey={makeSurvey([
          q({ qid: 'sec1', type: 'SECTION', label: 'Section One', help: 'help text' }),
          q({ qid: 'a', type: 'TEXTAREA', label: 'About you', required: true }),
          q({ qid: 'sec2', type: 'SECTION', label: 'Section Two' }),
          q({ qid: 'colors', type: 'MCQ', label: 'Colors', multi: true, options: ['Red', 'Blue'], help: 'Pick any' }),
          q({ qid: 'pick', type: 'MCQ', label: 'Pick', multi: false, options: ['X', 'Y'] }),
        ])}
        submitting={false}
        onSubmit={onSubmit}
        t={t}
        onStepChange={onStepChange}
      />,
    );
    expect(screen.getByText('help text')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onStepChange).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Pick any')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Blue' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Y' }));

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onStepChange).toHaveBeenCalledTimes(2);
    expect(screen.getByText('About you *')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onSubmit).toHaveBeenCalledWith([
      { qid: 'a', value: 'hello' },
      { qid: 'colors', values: ['Blue'] },
      { qid: 'pick', value: 'Y' },
    ]);
  });

  it('blocks submit when a required multi MCQ has no selection', () => {
    const onSubmit = vi.fn();
    render(
      <SurveyStepper
        survey={makeSurvey([q({ qid: 'm', type: 'MCQ', label: 'Choose', multi: true, required: true, options: ['A', 'B'] })])}
        submitting={false}
        onSubmit={onSubmit}
        t={t}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('alert')).toHaveTextContent('This field is required: Choose');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('a whitespace-only answer does not count as filled', () => {
    const onSubmit = vi.fn();
    render(
      <SurveyStepper
        survey={makeSurvey([q({ qid: 'n', type: 'TEXT', label: 'Name', required: true })])}
        submitting={false}
        onSubmit={onSubmit}
        t={t}
      />,
    );
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByTestId('survey-stepper-error')).toHaveTextContent('This field is required: Name');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Asha' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.queryByTestId('survey-stepper-error')).toBeNull();
    expect(onSubmit).toHaveBeenCalledWith([{ qid: 'n', value: 'Asha' }]);
  });

  it('moves between sections on a surface that does not scroll', () => {
    render(<SurveyStepper survey={makeSurvey(TWO_SECTIONS)} submitting={false} onSubmit={vi.fn()} t={t} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Filled' } });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Section Two')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Section Two' })).toHaveAttribute('aria-valuenow', '2');
  });

  it('disables Next while submitting', () => {
    render(<SurveyStepper survey={makeSurvey(TWO_SECTIONS)} submitting onSubmit={vi.fn()} t={t} />);
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('shows the submitting label on the final step', () => {
    render(
      <SurveyStepper
        survey={makeSurvey([q({ qid: 'n', type: 'TEXT', label: 'Name' })])}
        submitting
        onSubmit={vi.fn()}
        t={t}
        submitLabel="Submit"
      />,
    );
    expect(screen.getByRole('button', { name: 'Submitting…' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Submit' })).toBeNull();
  });

  it('uses parent-owned answer state when answers/setAnswers props are supplied', () => {
    const onSubmit = vi.fn();
    function Harness() {
      const [answers, setAnswers] = useState<SurveyAnswerState>({ name: { value: 'Seed', values: [] } });
      return (
        <SurveyStepper
          survey={makeSurvey([q({ qid: 'name', type: 'TEXT', label: 'Name' })])}
          submitting={false}
          onSubmit={onSubmit}
          t={t}
          answers={answers}
          setAnswers={setAnswers}
        />
      );
    }
    render(<Harness />);
    expect(screen.getByRole('textbox')).toHaveValue('Seed');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Bob' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onSubmit).toHaveBeenCalledWith([{ qid: 'name', value: 'Bob' }]);
  });

  it('toggling a checkbox off removes it from the values', () => {
    const onSubmit = vi.fn();
    render(
      <SurveyStepper
        survey={makeSurvey([q({ qid: 'm', type: 'MCQ', label: 'Choose', multi: true, options: ['A', 'B'] })])}
        submitting={false}
        onSubmit={onSubmit}
        t={t}
      />,
    );
    const boxA = within(screen.getByRole('group')).getByRole('checkbox', { name: 'A' });
    fireEvent.click(boxA);
    fireEvent.click(boxA);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onSubmit).toHaveBeenCalledWith([{ qid: 'm', values: [] }]);
  });
});

describe('splitSections', () => {
  it('puts questions before the first SECTION under the fallback title and drops empty sections', () => {
    const sections = splitSections([
      q({ qid: 'lead', type: 'TEXT', label: 'Lead' }),
      q({ qid: 'empty', type: 'SECTION', label: 'Empty' }),
      q({ qid: 'untitled', type: 'SECTION', label: '', help: 'No title given' }),
      q({ qid: 'x', type: 'TEXT', label: 'X' }),
    ]);
    expect(sections.map((s) => [s.title, s.help ?? null, s.questions.map((qq) => qq.qid)])).toEqual([
      ['Details', null, ['lead']],
      ['Details', 'No title given', ['x']],
    ]);
  });

  it('returns no sections for an empty survey', () => {
    expect(splitSections([], 'Survey')).toEqual([]);
  });
});
