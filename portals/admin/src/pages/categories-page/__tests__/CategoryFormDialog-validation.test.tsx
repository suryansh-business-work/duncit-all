/**
 * The category dialog's tabs, accordions and validation: an invalid field turns
 * its field, its accordion section and its tab red, a failed save opens the
 * first red tab and every red section, and fixing the field clears the red.
 */
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import CategoryFormDialog from '../CategoryFormDialog';
import { blankForm, type FormState, type Level } from '../queries';
import type { DialogState } from '../CategoryFormDialog/constants';
import { renderWithProviders } from './testkit';

vi.mock('@duncit/media-picker', async () => ({
  default: () => null,
  MediaPickerField: (await import('../../branding-page/__tests__/form-harness')).MediaPickerFieldStub,
}));

const stateFor = (level: Level, form: Partial<FormState> = {}): DialogState => ({
  open: true,
  level,
  parentId: 'p1',
  form: { ...blankForm, name: 'Cricket', ...form },
});

/** A real parent: edits flow back in, so validation re-runs as a person types. */
function Harness({ initial, onSubmit, opError = null }: Readonly<{ initial: DialogState; onSubmit: () => void; opError?: string | null }>) {
  const [dialog, setDialog] = useState<DialogState | null>(initial);
  return <CategoryFormDialog dialog={dialog} setDialog={setDialog} busy={false} opError={opError} onSubmit={onSubmit} />;
}

const renderHarness = (initial: DialogState, opError: string | null = null) => {
  const onSubmit = vi.fn();
  const view = renderWithProviders(<Harness initial={initial} onSubmit={onSubmit} opError={opError} />);
  return { ...view, onSubmit };
};

const tab = (id: string) => screen.getByTestId(`category-tab-${id}`);
const section = (id: string) => screen.getByTestId(`category-section-${id}`);
const save = () => fireEvent.click(screen.getByTestId('category-form-save'));
/** The section's accordion header, which carries its open/closed state. */
const header = (id: string) => {
  const el = document.getElementById(`category-section-${id}-header`);
  if (!el) throw new Error(`no header for section ${id}`);
  return el;
};
const isOpen = (id: string) => header(id).getAttribute('aria-expanded') === 'true';

describe('CategoryFormDialog tabs', () => {
  it('offers Hosting only on a sub-category', () => {
    const sub = renderHarness(stateFor('SUB'));
    expect(screen.getAllByRole('tab').map((t) => t.getAttribute('data-testid'))).toEqual([
      'category-tab-general',
      'category-tab-appearance',
      'category-tab-media',
      'category-tab-hosting',
    ]);
    sub.unmount();

    renderHarness(stateFor('SUPER'));
    expect(screen.queryByTestId('category-tab-hosting')).toBeNull();
    expect(screen.getAllByRole('tab')).toHaveLength(3);
  });

  it('opens on General and shows only the chosen tab panel', () => {
    renderHarness(stateFor('CATEGORY'));
    expect(tab('general').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel').getAttribute('id')).toBe('category-form-panel-general');

    fireEvent.click(tab('appearance'));
    expect(tab('appearance').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel').getAttribute('id')).toBe('category-form-panel-appearance');
  });

  it('opens the first section of each tab and lets a section be collapsed and reopened', () => {
    renderHarness(stateFor('CATEGORY'));
    expect(isOpen('basics')).toBe(true);
    expect(isOpen('about')).toBe(false);

    fireEvent.click(header('basics'));
    expect(isOpen('basics')).toBe(false);
    fireEvent.click(header('basics'));
    expect(isOpen('basics')).toBe(true);
  });
});

describe('CategoryFormDialog on a phone', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fills the screen and lets the tab strip scroll', () => {
    // Every media query matches, so `down('sm')` reads as a phone.
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }));
    renderHarness(stateFor('SUB'));
    expect(document.querySelector('.MuiDialog-paperFullScreen')).not.toBeNull();
    expect(document.querySelector('.MuiTabs-scrollableX')).not.toBeNull();
  });

  it('keeps a bounded dialog with tabs sharing the width on a wider screen', () => {
    renderHarness(stateFor('SUB'));
    expect(document.querySelector('.MuiDialog-paperFullScreen')).toBeNull();
    expect(document.querySelector('.MuiTabs-scrollableX')).toBeNull();
  });
});

describe('CategoryFormDialog validation', () => {
  it('shows no red before the first save attempt', () => {
    renderHarness(stateFor('SUPER', { name: '' }));
    expect(screen.queryByText('Enter a name.')).toBeNull();
    expect(section('basics').getAttribute('data-error')).toBeNull();
    expect(screen.queryByTestId('category-form-summary')).toBeNull();
  });

  it('marks the field, its section and its tab red on a failed save, and clears them once fixed', () => {
    const { onSubmit } = renderHarness(stateFor('SUPER', { name: 'A' }));
    save();

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Use at least 2 characters.')).toBeTruthy();
    expect(section('basics').getAttribute('data-error')).toBe('true');
    expect(screen.getByTestId('category-section-basics-issues').textContent).toBe('1 to fix');
    expect(screen.getByRole('tab', { name: 'General: 1 to fix' })).toBeTruthy();
    expect(screen.getByTestId('category-form-summary').textContent).toContain('Fix 1 field(s)');

    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Archery' } });
    expect(screen.queryByText('Use at least 2 characters.')).toBeNull();
    expect(section('basics').getAttribute('data-error')).toBeNull();
    expect(screen.queryByTestId('category-form-summary')).toBeNull();

    save();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('counts every invalid field in a section and in its tab', () => {
    renderHarness(stateFor('SUPER', { name: '', sort_order: -1 }));
    save();
    expect(screen.getByTestId('category-section-basics-issues').textContent).toBe('2 to fix');
    expect(screen.getByRole('tab', { name: 'General: 2 to fix' })).toBeTruthy();
    expect(screen.getByText('Enter a whole number from 0 to 9999.')).toBeTruthy();
  });

  it('jumps to the first red tab and opens the red section when the error is elsewhere', () => {
    renderHarness(stateFor('CATEGORY', { icon_layout_mweb: { position: 'TOP', width: 0, height: 40 } }));
    expect(tab('general').getAttribute('aria-selected')).toBe('true');
    save();

    expect(tab('appearance').getAttribute('aria-selected')).toBe('true');
    expect(section('layout').getAttribute('data-error')).toBe('true');
    expect(isOpen('layout')).toBe(true);
    expect(screen.getByText('Enter a whole number from 1 to 200.')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /General: / })).toBeNull();
  });

  it('marks the other icon surface red when only it is invalid', () => {
    renderHarness(stateFor('CATEGORY', { icon_layout_native: { position: 'TOP', width: 40, height: 500 } }));
    save();
    expect(screen.getByTestId('category-icon-surface-NATIVE').getAttribute('data-error')).toBe('true');
    expect(screen.getByTestId('category-icon-surface-MWEB').getAttribute('data-error')).toBeNull();

    fireEvent.click(screen.getByTestId('category-icon-surface-NATIVE'));
    expect(screen.getByText('Enter a whole number from 1 to 200.')).toBeTruthy();
  });

  it('ignores fields a level does not send', () => {
    // A stale layout on a SUPER category is never sent, so it must not block a save.
    const { onSubmit } = renderHarness(stateFor('SUPER', { icon_layout_mweb: { position: 'TOP', width: 0, height: 0 } }));
    save();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe('CategoryFormDialog server refusals', () => {
  it('pins a duplicate-name refusal on the Name field instead of a banner, until the name changes', () => {
    renderHarness(stateFor('SUB', { name: 'Doubles' }), 'A sibling with that name already exists');

    expect(screen.getByText('Another item at this level already has this name.')).toBeTruthy();
    expect(screen.queryByTestId('category-form-error')).toBeNull();
    expect(tab('general').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'General: 1 to fix' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Mixed doubles' } });
    expect(screen.queryByText('Another item at this level already has this name.')).toBeNull();
  });

  it('shows any other refusal as a banner', () => {
    renderHarness(stateFor('SUPER'), 'Category parent must be a SUPER category');
    expect(screen.getByTestId('category-form-error').textContent).toBe('Category parent must be a SUPER category');
    expect(section('basics').getAttribute('data-error')).toBeNull();
  });
});
