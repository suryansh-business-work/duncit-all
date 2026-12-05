/**
 * What the broad CategoriesPage.test.tsx never reaches: editing a category
 * whose icon is an uploaded image, a second press on Save / Delete while the
 * dialog is already fading out, and dismissing the toast.
 */
import { describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import CategoriesPage from '../CategoriesPage';
import { CREATE_CATEGORY, DELETE_CATEGORY } from '../queries';
import { brandingMock, catNode, categoriesMock, renderWithProviders } from './testkit';

vi.mock('@duncit/media-picker', async () => ({
  default: () => null,
  MediaPickerField: (await import('../../branding-page/__tests__/form-harness')).MediaPickerFieldStub,
}));

const human = catNode({ id: 's1', name: 'Human', level: 'SUPER' });

const rowOf = (name: string) => {
  const row = screen
    .getAllByText(name)
    .map((node) => node.closest('div[role="button"]'))
    .find(Boolean);
  if (!row) throw new Error(`no row for ${name}`);
  return row as HTMLElement;
};

const clickRowIcon = (name: string, icon: 'EditIcon' | 'DeleteIcon') => {
  fireEvent.click(within(rowOf(name)).getByTestId(icon).closest('button') as HTMLButtonElement);
};

const addButtons = () =>
  screen.getAllByTestId('AddIcon').map((icon) => icon.closest('button') as HTMLButtonElement);

describe('CategoriesPage — an uploaded icon', () => {
  it('opens a category whose icon is an image in image mode, showing the image URL', async () => {
    const pictured = catNode({ id: 's1', name: 'Human', level: 'SUPER', icon: 'https://cdn.duncit.com/icons/human.png' });
    renderWithProviders(<CategoriesPage />, [brandingMock(), categoriesMock('SUPER', null, [pictured])]);

    await screen.findByText('Human');
    clickRowIcon('Human', 'EditIcon');
    // The icon fields live on the Icon & look tab.
    fireEvent.click(screen.getByTestId('category-tab-appearance'));

    expect(screen.getByRole('button', { name: 'Image' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('textbox', { name: 'Light mode image' })).toHaveValue('https://cdn.duncit.com/icons/human.png');
  });
});

describe('CategoriesPage — a second press while the dialog closes', () => {
  it('does not create the category twice', async () => {
    let creates = 0;
    const create: MockedResponse = {
      request: { query: CREATE_CATEGORY, variables: () => true },
      result: () => {
        creates += 1;
        return { data: { createCategory: { __typename: 'Category', id: 's2' } } };
      },
    };
    renderWithProviders(<CategoriesPage />, [
      brandingMock(),
      categoriesMock('SUPER', null, [human]),
      create,
      categoriesMock('SUPER', null, [human]),
    ]);

    await screen.findByText('Human');
    fireEvent.click(addButtons()[0]);
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Bird' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();

    // The dialog is fading out; its Save button is still on screen but can no longer be pressed.
    // The page's own vibe cards also have Save buttons, so look inside the closing dialog only.
    const closingDialog = screen.getByRole('dialog', { hidden: true });
    const fadingSave = within(closingDialog).getByText('Save', { selector: 'button' });
    expect(fadingSave).toBeDisabled();
    fireEvent.click(fadingSave);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(creates).toBe(1);
  });

  it('does not delete the category twice', async () => {
    let deletes = 0;
    const remove: MockedResponse = {
      request: { query: DELETE_CATEGORY, variables: { category_id: 's1' } },
      // Would answer a second delete too — so the count below proves none was sent.
      maxUsageCount: 2,
      result: () => {
        deletes += 1;
        return { data: { deleteCategory: true } };
      },
    };
    renderWithProviders(<CategoriesPage />, [
      brandingMock(),
      categoriesMock('SUPER', null, [human]),
      remove,
      categoriesMock('SUPER', null, []),
    ]);

    await screen.findByText('Human');
    clickRowIcon('Human', 'DeleteIcon');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Deleted')).toBeInTheDocument();

    // The confirmation is fading out and its Delete button still takes a press.
    fireEvent.click(screen.getByText('Delete', { selector: 'button' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(deletes).toBe(1);
  });
});

describe('CategoriesPage — the toast', () => {
  it('goes away on Escape', async () => {
    renderWithProviders(<CategoriesPage />, [
      brandingMock(),
      categoriesMock('SUPER', null, [human]),
      {
        request: { query: DELETE_CATEGORY, variables: { category_id: 's1' } },
        result: { data: { deleteCategory: true } },
      },
      categoriesMock('SUPER', null, []),
    ]);

    await screen.findByText('Human');
    clickRowIcon('Human', 'DeleteIcon');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await screen.findByText('Deleted');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    fireEvent.keyDown(document.body, { key: 'Escape' });

    await waitFor(() => expect(screen.queryByText('Deleted')).not.toBeInTheDocument());
  });
});

describe('CategoriesPage — deleting the selected sub-category', () => {
  it('drops the sub-category selection, leaving the category it sits in selected', async () => {
    const cricket = catNode({ id: 'c1', name: 'Cricket', level: 'CATEGORY', parent_id: 's1' });
    const t20 = catNode({ id: 'b1', name: 'T20', level: 'SUB', parent_id: 'c1' });
    renderWithProviders(<CategoriesPage />, [
      brandingMock(),
      categoriesMock('SUPER', null, [human]),
      categoriesMock('CATEGORY', 's1', [cricket]),
      categoriesMock('SUB', 'c1', [t20]),
      {
        request: { query: DELETE_CATEGORY, variables: { category_id: 'b1' } },
        result: { data: { deleteCategory: true } },
      },
      // The refetch still lists the row, so only the selection state can tell it was dropped.
      categoriesMock('SUPER', null, [human]),
      categoriesMock('CATEGORY', 's1', [cricket]),
      categoriesMock('SUB', 'c1', [t20]),
    ]);

    await screen.findByText('Human');
    fireEvent.click(rowOf('Human'));
    await screen.findByText('Cricket');
    fireEvent.click(rowOf('Cricket'));
    await screen.findByText('T20');
    fireEvent.click(rowOf('T20'));
    expect(rowOf('T20')).toHaveAttribute('aria-current', 'true');

    clickRowIcon('T20', 'DeleteIcon');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Deleted')).toBeInTheDocument();
    await waitFor(() => expect(rowOf('T20')).toHaveAttribute('aria-current', 'false'));
    expect(rowOf('Cricket')).toHaveAttribute('aria-current', 'true');
    expect(rowOf('Human')).toHaveAttribute('aria-current', 'true');
  });
});
