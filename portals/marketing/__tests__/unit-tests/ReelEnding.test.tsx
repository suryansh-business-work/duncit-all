import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { endingToForm, formToEnding, newEndCard } from '../../src/forms/reel-ending';
import { formToStrip, stripToForm } from '../../src/forms/reel-strip';
import { LOGO_ANIMATION_LABEL, SIDE_LABEL } from '../../src/pages/reels/editor/labels';
import { REEL_EDIT_LIMITS } from '../../src/pages/reels/editor/limits';
import { addStrip, removeStrip, setEndCard, updateStrip } from '../../src/pages/reels/editor/specEdits';
import EndingSection from '../../src/pages/reels/studio/inspector/EndingSection';
import type { ReelSpec } from '../../src/pages/reels/types';
import { renderWithProviders } from '../testkit';
import { reelSpec } from '../mocks/reel-apollo-mock';

const PICTURES = [{ value: 'logo', label: 'Logo' }];
const seen = vi.fn();

/** The section on a spec that really changes, as the studio's editor makes it. */
function Harness({ initial }: Readonly<{ initial: ReelSpec }>) {
  const [spec, setSpec] = useState(initial);
  const apply = (change: (current: ReelSpec) => ReelSpec) =>
    setSpec((current) => {
      const next = change(current);
      seen(next);
      return next;
    });
  return <EndingSection spec={spec} pictures={PICTURES} apply={apply} />;
}
const last = (): ReelSpec => seen.mock.lastCall?.[0];
const pick = (container: HTMLElement, name: string, value: string) => {
  const input = container.querySelector(`input[name="${name}"]`);
  if (!input) throw new Error(`no select named ${name}`);
  fireEvent.change(input, { target: { value } });
};

describe('the edits', () => {
  it('add, change and remove a strip, and never past the limit', () => {
    let spec = addStrip(reelSpec(), 'Name');
    const [strip] = spec.lower_thirds;
    expect(strip).toMatchObject({ title: 'Name', side: 'LEFT', start_ms: 0, duration_ms: 3000 });
    spec = updateStrip(addStrip(spec, 'Two'), { ...strip, title: 'Changed' });
    expect(spec.lower_thirds.map((item) => item.title)).toEqual(['Changed', 'Two']);
    expect(removeStrip(spec, strip.id).lower_thirds.map((item) => item.title)).toEqual(['Two']);
    const full = Array.from({ length: 9 }).reduce<ReelSpec>((current) => addStrip(current, 'x'), reelSpec());
    expect(full.lower_thirds).toHaveLength(REEL_EDIT_LIMITS.maxLowerThirds);
  });

  it('set the closing card, and take it away', () => {
    const spec = setEndCard(reelSpec(), newEndCard('Join'));
    expect(spec.end_card?.headline).toBe('Join');
    expect(setEndCard(spec, null).end_card).toBeNull();
  });

  it('go to the forms and back unchanged', () => {
    const card = { ...newEndCard('Join'), duration_ms: 2500, background: '#112233' };
    expect(formToEnding(endingToForm(card))).toEqual(card);
    const strip = { id: 'l1', title: 'A', subtitle: 'B', side: 'RIGHT' as const, start_ms: 1500, duration_ms: 2000 };
    expect(formToStrip('l1', stripToForm(strip))).toEqual(strip);
  });

  it('have words for every choice', () => {
    expect(Object.keys(LOGO_ANIMATION_LABEL)).toEqual(['NONE', 'FADE', 'POP', 'SLIDE']);
    expect(Object.keys(SIDE_LABEL)).toEqual(['LEFT', 'RIGHT']);
  });
});

describe('EndingSection', () => {
  it('adds a strip, edits it as it is typed, and removes it', async () => {
    const { container } = renderWithProviders(<Harness initial={reelSpec()} />);
    fireEvent.click(screen.getByTestId('reel-strip-add'));
    const id = last().lower_thirds[0].id;
    expect(screen.getByText('The second of the video at which the strip appears.')).toBeInTheDocument();
    expect(screen.getByText('How long the strip stays on screen.')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId(`reel-strip-title-${id}`), { target: { value: 'Asha, host' } });
    await waitFor(() => expect(last().lower_thirds[0].title).toBe('Asha, host'));
    pick(container, 'side', 'RIGHT');
    await waitFor(() => expect(last().lower_thirds[0].side).toBe('RIGHT'));
    fireEvent.change(screen.getByTestId(`reel-strip-title-${id}`), { target: { value: ' ' } });
    expect(await screen.findByText('Write something to show')).toBeInTheDocument();
    expect(last().lower_thirds[0].title).toBe('Asha, host');
    fireEvent.submit(screen.getByTestId(`reel-strip-form-${id}`));
    fireEvent.click(screen.getByRole('button', { name: 'Remove name strip 1' }));
    expect(last().lower_thirds).toEqual([]);
  });

  it('stops offering strips at the limit', () => {
    const full = Array.from({ length: 6 }).reduce<ReelSpec>((current) => addStrip(current, 'x'), reelSpec());
    renderWithProviders(<Harness initial={full} />);
    expect(screen.getByTestId('reel-strip-add')).toBeDisabled();
  });

  it('switches the closing card on, edits it, refuses an empty one, and switches it off', async () => {
    const { container } = renderWithProviders(<Harness initial={reelSpec()} />);
    expect(screen.queryByTestId('reel-ending-form')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: 'Show a closing card' }));
    expect(last().end_card).toMatchObject({ headline: 'Headline', logo_asset_id: '' });
    expect(screen.getByText('How long the closing card stays on screen.')).toBeInTheDocument();
    expect(screen.getByText('Drawn on the card as a button. A video cannot be clicked.')).toBeInTheDocument();
    expect(screen.getByText('Card colour as a hex code.')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('reel-ending-headline'), { target: { value: 'Join a pod' } });
    await waitFor(() => expect(last().end_card?.headline).toBe('Join a pod'));
    pick(container, 'logo_asset_id', 'logo');
    pick(container, 'logo_animation', 'SLIDE');
    await waitFor(() => expect(last().end_card).toMatchObject({ logo_asset_id: 'logo', logo_animation: 'SLIDE' }));
    fireEvent.change(screen.getByTestId('reel-ending-seconds'), { target: { value: '30' } });
    await waitFor(() => expect(screen.getByTestId('reel-ending-seconds')).toHaveAttribute('aria-invalid', 'true'));
    expect(last().end_card?.duration_ms).toBe(3000);
    fireEvent.change(screen.getByTestId('reel-ending-seconds'), { target: { value: '4' } });
    await waitFor(() => expect(last().end_card?.duration_ms).toBe(4000));
    pick(container, 'logo_asset_id', '');
    fireEvent.change(screen.getByTestId('reel-ending-headline'), { target: { value: '' } });
    expect(await within(screen.getByTestId('reel-ending-form')).findByText('Write something to show')).toBeInTheDocument();
    fireEvent.submit(screen.getByTestId('reel-ending-form'));
    fireEvent.click(screen.getByRole('switch', { name: 'Show a closing card' }));
    expect(last().end_card).toBeNull();
  });
});
