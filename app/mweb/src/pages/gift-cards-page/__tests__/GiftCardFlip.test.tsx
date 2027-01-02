import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

import { SCRATCH_CELLS, SCRATCH_COLUMNS, SCRATCH_ROWS } from '@duncit/utils';
import GiftCardVisual from '../GiftCardVisual';
import { fallbackT } from '../../../i18n/fallback';

const CODE = 'DUNC-4K7P-92QX';
const t = (key: string) => fallbackT(`mweb.giftCards.${key}`);

const card = (props: object = {}) =>
  render(
    <GiftCardVisual
      scopeType="SHOP"
      scopeCategoryId={null}
      scopeName=""
      scopeImageUrl=""
      amount={500}
      currencySymbol="₹"
      {...props}
    />,
  );

const front = () => screen.getByTestId('gift-card-front-side');
const back = () => screen.getByTestId('gift-card-back-side');

/** A 240×48 panel, so every tile is 20×16. */
const sizedPanel = () => {
  const panel = screen.getByTestId('gift-card-scratch');
  panel.getBoundingClientRect = () => ({ left: 10, top: 20, width: 240, height: 48 }) as DOMRect;
  return panel;
};
const at = (cell: number) => ({
  clientX: 10 + (cell % SCRATCH_COLUMNS) * 20 + 5,
  clientY: 20 + Math.floor(cell / SCRATCH_COLUMNS) * (48 / SCRATCH_ROWS) + 5,
  buttons: 1,
  pointerId: 1,
});
const hiddenTiles = () =>
  Array.from(screen.getByTestId('gift-card-foil').children).filter(
    (tile) => getComputedStyle(tile).visibility === 'hidden',
  ).length;

describe('the two sides of a gift card', () => {
  it('turns over from the button or a tap on the card, and back again', () => {
    card();
    expect(front()).toBeVisible();
    expect(back()).not.toBeVisible();
    const flip = screen.getByTestId('gift-card-flip');
    expect(flip).toHaveTextContent(t('seeBack'));
    fireEvent.click(flip);
    expect(flip).toHaveTextContent(t('seeFront'));
    fireEvent.click(screen.getByTestId('gift-card-turner'));
    expect(flip).toHaveTextContent(t('seeBack'));
  });

  it('says on the back what a pod is, and shows no code before a purchase', () => {
    card();
    expect(back()).toHaveTextContent(t('podQuestion'));
    expect(back()).toHaveTextContent(t('podDefinition'));
    expect(back()).toHaveTextContent(t('scratchAfterBuy'));
    expect(back()).toHaveTextContent('₹500');
    expect(screen.queryByTestId('gift-card-scratch-code')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('gift-card-flip'));
    expect(screen.queryByTestId('gift-card-reveal')).not.toBeInTheDocument();
    // Nothing to scratch for: a drag takes no tile off, and a tap does not turn the card.
    const panel = sizedPanel();
    fireEvent.pointerDown(panel, at(0));
    expect(hiddenTiles()).toBe(0);
    fireEvent.click(panel);
    expect(screen.getByTestId('gift-card-flip')).toHaveTextContent(t('seeFront'));
  });

  it('words the foil as the screen asks', () => {
    card({ sealedLabel: 'Waiting for the courier' });
    expect(back()).toHaveTextContent('Waiting for the courier');
  });

  it('keeps the code off the front and unspoken until it is revealed by the button', () => {
    card({ code: CODE });
    expect(front()).not.toHaveTextContent(CODE);
    expect(screen.queryByTestId('gift-card-reveal')).not.toBeInTheDocument();
    expect(screen.getByTestId('gift-card-scratch-code')).toHaveAttribute('aria-hidden', 'true');
    expect(back()).toHaveTextContent(t('scratchHere'));
    fireEvent.click(screen.getByTestId('gift-card-flip'));
    fireEvent.click(screen.getByTestId('gift-card-reveal'));
    expect(screen.getByTestId('gift-card-scratch-code')).toHaveAttribute('aria-hidden', 'false');
    expect(screen.queryByTestId('gift-card-foil')).not.toBeInTheDocument();
    expect(screen.queryByTestId('gift-card-reveal')).not.toBeInTheDocument();
    // Dragging over a revealed code does nothing more.
    fireEvent.pointerDown(sizedPanel(), at(0));
    expect(screen.getByTestId('gift-card-scratch-code')).toHaveTextContent(CODE);
  });

  it('takes the foil off tile by tile under the pointer, then all of it', () => {
    card({ code: CODE });
    const panel = sizedPanel();
    // A finger that slides off the panel keeps scratching it.
    const capture = vi.fn();
    panel.setPointerCapture = capture;
    fireEvent.pointerMove(panel, { ...at(1), buttons: 0 });
    expect(hiddenTiles()).toBe(0);
    fireEvent.pointerDown(panel, at(0));
    expect(capture).toHaveBeenCalledTimes(1);
    expect(hiddenTiles()).toBe(1);
    expect(back()).not.toHaveTextContent(t('scratchHere'));
    // The same tile again, and a point off the panel, change nothing.
    fireEvent.pointerMove(panel, at(0));
    fireEvent.pointerMove(panel, { clientX: 0, clientY: 0, buttons: 1 });
    expect(hiddenTiles()).toBe(1);
    const needed = Math.ceil(SCRATCH_CELLS * 0.45);
    for (let cell = 1; cell < needed; cell += 1) fireEvent.pointerMove(panel, at(cell));
    expect(screen.queryByTestId('gift-card-foil')).not.toBeInTheDocument();
    expect(screen.getByTestId('gift-card-scratch-code')).toHaveAttribute('aria-hidden', 'false');
  });

  it('puts the uploaded art behind the back, and does without it when it fails', () => {
    card({ artworkFrontUrl: 'https://img/f.png', artworkBackUrl: 'https://img/b.png' });
    const art = screen.getByAltText(t('cardBack'));
    expect(art).toHaveAttribute('src', 'https://img/b.png');
    fireEvent.error(art);
    expect(screen.queryByAltText(t('cardBack'))).not.toBeInTheDocument();
  });

  it('borrows the front art for a back nobody uploaded', () => {
    card({ artworkFrontUrl: 'https://img/f.png', scopeName: 'Fitness', scopeType: 'CATEGORY' });
    expect(screen.getByAltText(t('cardBack'))).toHaveAttribute('src', 'https://img/f.png');
  });
});

describe('the words on a gift card', () => {
  it('names how long the card lasts when the screen knows it', () => {
    card({ validityMonths: 12 });
    const dated = fallbackT('mweb.giftCards.coinsNoteValid', { vars: { months: 12 } });
    expect(within(back()).getByText(dated)).toBeInTheDocument();
    // The dated line opens with the plain note's words, so the plain line is matched whole.
    expect(within(back()).queryByText(t('coinsNote'))).not.toBeInTheDocument();
  });

  it('keeps the plain coins note when it does not', () => {
    card();
    expect(back()).toHaveTextContent(t('coinsNote'));
  });

  it('says what a catalogue design buys, under its name, in place of the overline', () => {
    card({ designName: 'Diwali Lights' });
    expect(front()).toHaveTextContent('Diwali Lights');
    expect(front()).toHaveTextContent(t('forAnyPod'));
    expect(front()).not.toHaveTextContent(t('title'));
  });

  it('keeps the overline on a card with no design name, and inside a picker tile', () => {
    card({ designName: 'Diwali Lights', compact: true });
    expect(screen.queryByText(t('forAnyPod'))).not.toBeInTheDocument();
    expect(screen.getAllByText(t('title')).length).toBeGreaterThan(0);
  });
});
