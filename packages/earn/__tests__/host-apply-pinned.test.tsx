/**
 * On a surface that pins its main action (mWeb) the category levels are pills,
 * as the app draws them, and each step's buttons sit on the host's bar. A
 * console provides no bar and keeps its fields (the other host-apply suites).
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PinnedActionProvider, type PinnedActionBar } from '@duncit/ui/pinned-action';

import { CategoryStep } from '../src/host-apply/CategoryStep';
import { SurveyStepper } from '../src/host-apply/SurveyStepper';
import { fullCategoryMocks, makeSurvey, q, renderWithApollo, t } from './host-apply-test-utils';

const Bar: PinnedActionBar = ({ children, testId }) => <footer data-testid={testId}>{children}</footer>;

const renderStep = (onContinue = vi.fn(), disabledIds?: string[]) => {
  renderWithApollo(
    <PinnedActionProvider bar={Bar}>
      <CategoryStep submitting={false} onContinue={onContinue} disabledIds={disabledIds} />
    </PinnedActionProvider>,
    fullCategoryMocks,
  );
  return onContinue;
};

const chip = (testId: string) => screen.findByTestId(testId);

describe('CategoryStep on a pinned surface', () => {
  it('draws each level as pills once it has options, and continues from the bar', async () => {
    const onContinue = renderStep();
    expect(screen.getByTestId('category-step-loading')).toBeInTheDocument();
    const food = await chip('category-step-super-option-s1');
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByTestId('category-step-loading')).toBeNull();
    // Nothing to choose below until a super category is picked.
    expect(screen.queryByRole('radiogroup', { name: /^Category/ })).toBeNull();

    const bar = screen.getByTestId('category-step-bar');
    const next = within(bar).getByRole('button', { name: 'Continue' });
    fireEvent.click(next);
    expect(within(bar).getByTestId('category-error')).toHaveTextContent('Please select a Super Category.');

    fireEvent.click(food);
    expect(food).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(await chip('category-step-category-option-c1'));
    fireEvent.click(await chip('category-step-sub-option-sub1'));
    fireEvent.click(next);

    await waitFor(() =>
      expect(onContinue).toHaveBeenCalledWith(
        { super_category_id: 's1', category_id: 'c1', sub_category_id: 'sub1' },
        { super: 'Food', category: 'Snacks', sub: 'Chips' },
      ),
    );
  });

  it('greys out a category the host already holds', async () => {
    renderStep(vi.fn(), ['s2']);
    expect(await chip('category-step-super-option-s2')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('category-step-super-option-s1')).not.toHaveAttribute('aria-disabled');
  });
});

const TWO_SECTIONS = [
  q({ qid: 'sec1', type: 'SECTION', label: 'Section One' }),
  q({ qid: 'a', type: 'TEXT', label: 'Required A', required: true }),
  q({ qid: 'sec2', type: 'SECTION', label: 'Section Two' }),
  q({ qid: 'b', type: 'TEXT', label: 'Field B' }),
];

describe('SurveyStepper on a pinned surface', () => {
  const mount = (questions: typeof TWO_SECTIONS, onSubmit = vi.fn()) => {
    renderWithApollo(
      <PinnedActionProvider bar={Bar}>
        <SurveyStepper survey={makeSurvey(questions)} submitting={false} onSubmit={onSubmit} t={t} />
      </PinnedActionProvider>,
    );
    return { onSubmit, bar: screen.getByTestId('survey-stepper-bar') };
  };

  it('keeps Back, Next and the warning on the bar', () => {
    const { bar } = mount(TWO_SECTIONS);
    expect(within(bar).getByTestId('survey-back')).toBeDisabled();
    fireEvent.click(within(bar).getByRole('button', { name: 'Next' }));
    const barNow = screen.getByTestId('survey-stepper-bar');
    expect(within(barNow).getByTestId('survey-stepper-error')).toHaveTextContent('Required A');
  });

  it('pins the only button of a survey with nothing to ask', () => {
    const { bar, onSubmit } = mount([]);
    fireEvent.click(within(bar).getByRole('button', { name: 'Continue' }));
    expect(onSubmit).toHaveBeenCalledWith([]);
  });
});
