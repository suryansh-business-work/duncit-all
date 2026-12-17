import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import FramePointsForm from './frame-points.form';
import { framePointsDefaults, toFramePoints } from './frame-points.types';

const LABELS = ['Left (%)', 'Top (%)', 'Right (%)', 'Bottom (%)'] as const;

const mount = (from: { x: number; y: number } | null = null, to: { x: number; y: number } | null = null) => {
  const onApply = vi.fn();
  render(<FramePointsForm labels={LABELS} from={from} to={to} onApply={onApply} testId="points" />);
  return onApply;
};

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('FramePointsForm', () => {
  it('opens on two drawn points as whole percents', () => {
    mount({ x: 0.104, y: 0.25 }, { x: 0.5, y: 0.996 });
    expect(screen.getByLabelText('Left (%)')).toHaveValue('10');
    expect(screen.getByLabelText('Top (%)')).toHaveValue('25');
    expect(screen.getByLabelText('Right (%)')).toHaveValue('50');
    expect(screen.getByLabelText('Bottom (%)')).toHaveValue('100');
  });

  it('opens blank with nothing drawn, and applies typed percents as fractions of the picture', async () => {
    const onApply = mount();
    expect(screen.getByLabelText('Left (%)')).toHaveValue('');
    type('Left (%)', '0');
    type('Top (%)', ' 20 ');
    type('Right (%)', '100');
    type('Bottom (%)', '75');
    fireEvent.click(screen.getByTestId('points-apply'));
    await waitFor(() => expect(onApply).toHaveBeenCalledTimes(1));
    expect(onApply).toHaveBeenCalledWith({ x: 0, y: 0.2 }, { x: 1, y: 0.75 });
  });

  it('refuses a blank, a word and a number past 100, and applies nothing', async () => {
    const onApply = mount();
    type('Left (%)', 'abc');
    type('Top (%)', '101');
    type('Right (%)', '-1');
    fireEvent.click(screen.getByTestId('points-apply'));
    expect(await screen.findAllByText('Enter a number from 0 to 100.')).toHaveLength(4);
    expect(onApply).not.toHaveBeenCalled();
  });
});

describe('frame points helpers', () => {
  it('gives blank fields until both points are drawn', () => {
    const blank = { x1: '', y1: '', x2: '', y2: '' };
    expect(framePointsDefaults({ x: 0.1, y: 0.1 }, null)).toEqual(blank);
    expect(framePointsDefaults(null, { x: 0.1, y: 0.1 })).toEqual(blank);
  });

  it('turns typed percents back into fractions', () => {
    expect(toFramePoints({ x1: '10', y1: '50', x2: '90', y2: '5' })).toEqual([
      { x: 0.1, y: 0.5 },
      { x: 0.9, y: 0.05 },
    ]);
  });
});
