/**
 * The package documentation's OpenAI model demo: it runs with its own mock, shows
 * the price and the warnings, and its effort can be changed.
 */
import { describe, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { MODEL_NOTICE_MOCK, modelNoticeDemo } from '../../../../packages/docs-demos/src/demos/shell/ModelNoticeDemo';
import { renderWithProviders } from '../testkit';

const draw = (mock = MODEL_NOTICE_MOCK) => renderWithProviders(<>{modelNoticeDemo.render?.(mock)}</>);

describe('the OpenAI model demo', () => {
  it('shows the model with its price and every warning it has', () => {
    draw();
    expect(screen.getByText('gpt-6.2-astra')).toBeInTheDocument();
    expect(screen.getAllByText(/40/)[0]).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(MODEL_NOTICE_MOCK.warnings.length);
  });

  it('offers the efforts of the model and changes to the one picked', () => {
    draw();
    const effort = screen.getByRole('combobox');
    const before = effort.textContent;
    fireEvent.mouseDown(effort);
    const options = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(options).toHaveLength(MODEL_NOTICE_MOCK.efforts.length + 1);
    fireEvent.click(options[1]);
    expect(screen.getByRole('combobox')).not.toHaveTextContent(before ?? '');
  });

  it('has no effort to pick for a model that takes none', () => {
    draw({ ...MODEL_NOTICE_MOCK, id: 'gpt-4o', efforts: [], effort: '', warnings: [] });
    expect(screen.getByText('gpt-4o')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });
});
