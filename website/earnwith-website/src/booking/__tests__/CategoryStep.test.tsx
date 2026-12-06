// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CategoryStep, sortCategories } from '../CategoryStep';
import { EMPTY_SCOPE } from '../flow';
import { CATS, copy, mockApi, ok, refused, SUBS, SUPERS, URL } from './fixtures';

afterEach(() => vi.unstubAllGlobals());

const taxonomy = (subs = SUBS, cats = CATS) => ({
  EarnRoleCategories: (variables: Record<string, unknown>) => {
    if (variables.level === 'SUPER') return ok({ categories: SUPERS });
    if (variables.level === 'CATEGORY') return ok({ categories: cats });
    return ok({ categories: subs });
  },
});

const renderStep = (submitting = false) => {
  const onContinue = vi.fn();
  render(<CategoryStep graphqlUrl={URL} copy={copy} initial={EMPTY_SCOPE} submitting={submitting} onContinue={onContinue} />);
  return { onContinue, user: userEvent.setup() };
};

describe('sortCategories', () => {
  it("hides retired options and orders by the admin's sort, then by name", () => {
    expect(sortCategories([...SUPERS, { id: 's3', name: 'Books', sort_order: 1 }, { id: 's4', name: 'Zines', sort_order: null }, { id: 's5', name: 'Yarn' }]).map((c) => c.name)).toEqual([
      'Yarn',
      'Zines',
      'Arts',
      'Books',
      'Sports',
    ]);
  });
});

describe('CategoryStep', () => {
  it('walks super, category and sub, asking for each level that has options', async () => {
    mockApi(taxonomy());
    const { onContinue, user } = renderStep();
    const supers = await screen.findByRole('combobox', { name: copy.superLabel });
    await waitFor(() => expect(screen.getByRole('option', { name: 'Arts' })).toBeInTheDocument());
    expect(screen.queryByRole('option', { name: 'Retired' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: copy.continue }));
    expect(screen.getByRole('alert')).toHaveTextContent(copy.pickSuper);
    expect(supers).toHaveAttribute('aria-describedby');

    await user.selectOptions(supers, 's1');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    const type = await screen.findByRole('combobox', { name: copy.categoryLabel });
    await user.click(screen.getByRole('button', { name: copy.continue }));
    expect(screen.getByRole('alert')).toHaveTextContent(copy.pickCategory);

    await user.selectOptions(type, 'c1');
    const speciality = await screen.findByRole('combobox', { name: copy.subLabel });
    await user.click(screen.getByRole('button', { name: copy.continue }));
    expect(screen.getByRole('alert')).toHaveTextContent(copy.pickSub);

    await user.selectOptions(speciality, 'u1');
    await user.click(screen.getByRole('button', { name: copy.continue }));
    expect(onContinue).toHaveBeenCalledWith({ super_category_id: 's1', category_id: 'c1', sub_category_id: 'u1' });
  });

  it('lets a category with nothing under it continue without a speciality', async () => {
    mockApi(taxonomy([], []));
    const { onContinue, user } = renderStep();
    await user.selectOptions(await screen.findByRole('combobox', { name: copy.superLabel }), await screen.findByRole('option', { name: 'Sports' }));
    await waitFor(() => expect(screen.getByRole('button', { name: copy.continue })).toBeEnabled());

    await user.click(screen.getByRole('button', { name: copy.continue }));
    expect(onContinue).toHaveBeenCalledWith({ super_category_id: 's2', category_id: '', sub_category_id: '' });
  });

  it('clears the lower levels when a higher one changes', async () => {
    mockApi(taxonomy());
    const { onContinue, user } = renderStep();
    const supers = await screen.findByRole('combobox', { name: copy.superLabel });
    await user.selectOptions(supers, await screen.findByRole('option', { name: 'Arts' }));
    await user.selectOptions(await screen.findByRole('combobox', { name: copy.categoryLabel }), 'c1');
    await user.selectOptions(await screen.findByRole('combobox', { name: copy.subLabel }), 'u1');

    await user.selectOptions(supers, 's2');
    await waitFor(() => expect(screen.getByRole('combobox', { name: copy.categoryLabel })).toHaveValue(''));
    await user.click(screen.getByRole('button', { name: copy.continue }));
    expect(onContinue).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(copy.pickCategory);
  });

  it('shows why the list did not load and tries again on Retry', async () => {
    let down = true;
    mockApi({ EarnRoleCategories: () => (down ? refused('Categories are down') : ok({ categories: SUPERS })) });
    const { user } = renderStep();

    expect(await screen.findByRole('alert')).toHaveTextContent('Categories are down');
    down = false;
    await user.click(screen.getByRole('button', { name: copy.retry }));
    expect(await screen.findByRole('option', { name: 'Arts' })).toBeInTheDocument();
  });

  it('holds the button while the choice is being sent', async () => {
    mockApi(taxonomy());
    renderStep(true);
    expect(await screen.findByRole('button', { name: copy.loading })).toBeDisabled();
  });
});
