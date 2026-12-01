/**
 * The rate card says where each rate came from: read live from OpenAI, or typed
 * here, which live prices never replace.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import RateCardList from '../../src/pages/openai-dashboard/RateCardList';
import { renderWithProviders } from '../testkit';

const price = (model: string, source?: string) => ({ id: model, model, input_per_1m: 2, output_per_1m: 10, source, updated_at: '2026-11-30T00:00:00.000Z' });

describe('RateCardList', () => {
  it('marks live and typed rates, and leaves a seeded one plain', () => {
    const onEdit = vi.fn();
    renderWithProviders(<RateCardList prices={[price('gpt-live', 'LIVE'), price('gpt-typed', 'MANUAL'), price('gpt-seed', 'SEED'), price('gpt-old')]} onEdit={onEdit} />);
    expect(screen.getAllByText('Live price')).toHaveLength(1);
    expect(screen.getAllByText('Typed here')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Edit rate for gpt-live' }));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ model: 'gpt-live' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add a model' }));
    expect(onEdit).toHaveBeenLastCalledWith(null);
  });
});
