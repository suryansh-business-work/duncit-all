import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { strategicFallbackT as t } from '@duncit/strategic-network';
import { EMPTY_CATEGORY, type AdminCategoryValue } from '@duncit/category';
import { ResearchForm, toResearchInput } from '.';
import { emptyResearchForm, type ResearchFormValues } from './research.types';

const category: AdminCategoryValue = { ...EMPTY_CATEGORY, super_id: 'super-1', category_id: 'cat-1', sub_id: 'sub-1' };
vi.mock('@duncit/category', async (load) => ({
  ...(await load<object>()),
  // The picker has its own tests and reads the admin tree; here a press picks one category.
  RhfAdminCategory: ({ control, name }: { control: { register: (name: string) => { onChange: (event: object) => void } }; name: string }) => (
    <button type="button" onClick={() => control.register(name).onChange({ target: { name, value: category }, type: 'change' })}>
      pick a category
    </button>
  ),
}));

const open = (names: string[] = ['Asha Pottery']) => {
  const onSubmit = vi.fn<(values: ResearchFormValues) => Promise<void>>(async () => undefined);
  const onClose = vi.fn();
  render(<ResearchForm names={names} onClose={onClose} onSubmit={onSubmit} />);
  return { onSubmit, onClose };
};
const type = (testId: string, value: string) => fireEvent.change(screen.getByTestId(testId), { target: { value } });
const choose = (testId: string, ...options: string[]) => {
  fireEvent.mouseDown(within(screen.getByTestId(testId)).getByRole('combobox'));
  for (const option of options) fireEvent.click(screen.getByRole('option', { name: option }));
  // A list of one choice closes itself; a list of several stays open until Escape.
  const open = screen.queryByRole('listbox');
  if (open) fireEvent.keyDown(open, { key: 'Escape' });
};
const start = () => fireEvent.click(screen.getByTestId('research-submit'));

describe('toResearchInput', () => {
  it('starts as 5 km, everything, from every source, with no limits', () => {
    expect(toResearchInput(emptyResearchForm())).toEqual({
      radius_km: 5,
      targets: ['HOST', 'VENUE', 'COMMUNITY'],
      category_ids: [],
      keywords: '',
      min_quality_score: null,
      min_compatibility_score: null,
      min_capacity: null,
      max_capacity: null,
      max_price: null,
      require_contact: false,
      require_events: false,
      include_onboarded: true,
      include_crm: true,
      include_new: true,
    });
  });

  it('sends the most exact category picked', () => {
    const ids = (change: Partial<AdminCategoryValue>) => toResearchInput({ ...emptyResearchForm(), category: { ...category, ...change } }).category_ids;
    expect(ids({})).toEqual(['sub-1']);
    expect(ids({ sub_id: '' })).toEqual(['cat-1']);
    expect(ids({ sub_id: '', category_id: '' })).toEqual(['super-1']);
  });

  it('keeps a typed 0 as 0: free is a price, empty is not', () => {
    expect(toResearchInput({ ...emptyResearchForm(), max_price: '0' }).max_price).toBe(0);
  });
});

describe('ResearchForm', () => {
  it('names one centre, and counts several', () => {
    open();
    expect(screen.getByText(t('strategic.research.centres', { count: 1, vars: { name: 'Asha Pottery' } }))).toBeInTheDocument();
    open(['Asha Pottery', 'Neel Art']);
    expect(screen.getByText(t('strategic.research.centres', { count: 2 }))).toBeInTheDocument();
  });

  it('submits what was chosen', async () => {
    const { onSubmit } = open();
    choose('research-radius', t('strategic.units.km', { vars: { km: '10' } }));
    choose('research-targets', t('strategic.typeTabs.COMMUNITY'));
    choose('research-sources', t('strategic.research.includeCrm'));
    choose('research-repeat', t('strategic.research.repeatDays', { vars: { days: '30' } }));
    fireEvent.click(screen.getByRole('button', { name: 'pick a category' }));
    type('research-keywords', ' pottery ');
    type('research-min_quality_score', '60');
    type('research-min_compatibility_score', '45');
    type('research-min_capacity', '10');
    type('research-max_capacity', '40');
    type('research-max_price', '499');
    fireEvent.click(screen.getByRole('switch', { name: t('strategic.research.requireContact') }));
    fireEvent.click(screen.getByRole('switch', { name: t('strategic.research.requireEvents') }));
    start();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
    const [values] = onSubmit.mock.calls[0];
    expect(values.every_days).toBe('30');
    expect(toResearchInput(values)).toEqual({
      radius_km: 10,
      targets: ['HOST', 'VENUE'],
      category_ids: ['sub-1'],
      keywords: 'pottery',
      min_quality_score: 60,
      min_compatibility_score: 45,
      min_capacity: 10,
      max_capacity: 40,
      max_price: 499,
      require_contact: true,
      require_events: true,
      include_onboarded: true,
      include_crm: false,
      include_new: true,
    });
  });

  it.each([
    ['0.4', false],
    ['0.5', true],
    ['50', true],
    ['50.5', false],
    ['', false],
  ])('takes a custom radius of "%s": %s', async (km, accepted) => {
    const { onSubmit } = open();
    expect(screen.queryByTestId('research-custom-radius')).toBeNull();
    choose('research-radius', t('strategic.research.custom'));
    type('research-custom-radius', km);
    start();
    if (accepted) {
      await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
      expect(toResearchInput(onSubmit.mock.calls[0][0]).radius_km).toBe(Number(km));
    } else {
      expect(await screen.findByText(t('strategic.research.radiusRange', { vars: { min: 0.5, max: 50 } }))).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    }
  });

  it('needs somebody to look for and somewhere to look', async () => {
    const { onSubmit } = open();
    choose('research-targets', ...['HOST', 'VENUE', 'COMMUNITY'].map((one) => t(`strategic.typeTabs.${one}`)));
    choose('research-sources', t('strategic.research.includeOnboarded'), t('strategic.research.includeCrm'), t('strategic.research.includeNew'));
    start();
    expect(await screen.findByText(t('strategic.research.lookRequired'))).toBeInTheDocument();
    expect(screen.getByText(t('strategic.research.sourcesRequired'))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each([
    ['research-min_quality_score', '101', 'strategic.research.scoreRange'],
    ['research-min_compatibility_score', '-1', 'strategic.research.scoreRange'],
    ['research-min_capacity', '0', 'strategic.research.wholeNumber'],
    ['research-max_capacity', '2.5', 'strategic.research.wholeNumber'],
    ['research-max_price', '-5', 'strategic.research.priceRange'],
  ])('refuses %s = %s', async (field, value, message) => {
    const { onSubmit } = open();
    type(field, value);
    start();
    expect(await screen.findByText(t(message))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a largest size under the smallest, and keywords that are too long', async () => {
    const { onSubmit } = open();
    type('research-min_capacity', '40');
    type('research-max_capacity', '9');
    start();
    expect(await screen.findByText(t('strategic.research.capacityOrder'))).toBeInTheDocument();
    type('research-max_capacity', '40');
    type('research-keywords', 'k'.repeat(201));
    start();
    expect(await screen.findByText(t('strategic.research.keywordsLong', { vars: { max: 200 } }))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    type('research-keywords', 'k'.repeat(200));
    start();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
  });

  it('closes without starting anything', () => {
    const { onSubmit, onClose } = open();
    fireEvent.click(screen.getByRole('button', { name: t('strategic.cancel') }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
