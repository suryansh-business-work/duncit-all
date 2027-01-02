import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { deletionDefaults } from '@duncit/forms/schemas';
import { renderBrandPage } from '../../brand-studio-shared/__tests__/renderBrandPage';
import { DeletionRequestForm } from '../deletion-request/deletion-request-form';

const dateWindow = { earliest: '2026-12-01', latest: '2026-12-31' };

describe('DeletionRequestForm modes', () => {
  it('draws each way as its own outlined card and moves the accent to the picked one', () => {
    renderBrandPage(
      <DeletionRequestForm
        earliest={dateWindow.earliest}
        latest={dateWindow.latest}
        defaultValues={deletionDefaults(dateWindow)}
        busy={false}
        apiError={null}
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
      { path: '/x', route: '/x', answers: {} },
    );
    const [wait, cancel] = screen.getAllByRole('radio');
    const edge = (radio: HTMLElement) => {
      const card = radio.closest('label');
      return card ? getComputedStyle(card).borderColor : '';
    };
    const picked = edge(wait);
    const resting = edge(cancel);
    expect(picked).not.toBe(resting);

    fireEvent.click(cancel);
    expect(edge(cancel)).toBe(picked);
    expect(edge(wait)).toBe(resting);
  });
});
