import { Animated, StyleSheet } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { SCRATCH_CELLS, SCRATCH_COLUMNS } from '@duncit/utils';

import { fallbackT } from '@/i18n/fallback';
import type { GiftCardTheme } from '@/utils/gift-cards';
import { renderWithProviders } from '@/utils/test-utils';

import { GiftCardFace } from '../GiftCardFace';
import { GiftCardVisual } from '../GiftCardVisual';

let mockReduceMotion = false;
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduceMotion }));

const theme = {
  scope_type: 'CATEGORY',
  scope_name: 'Sports',
  scope_category_id: 'spo',
  design_name: '',
} as unknown as GiftCardTheme;

const CODE = 'DUNC-4K7P-92QX';

const show = (over: Partial<React.ComponentProps<typeof GiftCardVisual>> = {}) =>
  renderWithProviders(
    <GiftCardVisual
      theme={theme}
      imageUrl=""
      amountLabel="₹500"
      caption="For any pod"
      testID="card"
      {...over}
    />,
  );

const hidden = { includeHiddenElements: true };
const colour = (text: string) =>
  StyleSheet.flatten(screen.getAllByText(text)[0]!.props.style).color;
const side = (name: 'front' | 'back') => screen.getByTestId(`gift-card-${name}-side`, hidden);
const flip = () => fireEvent.press(screen.getByTestId('gift-card-flip'));

/** A 240×48 panel, so every tile is 20×16. */
const panel = () => {
  const node = screen.getByTestId('gift-card-scratch', hidden);
  fireEvent(node, 'layout', { nativeEvent: { layout: { width: 240, height: 48 } } });
  return node;
};
// PanResponder ignores a move it has already accounted for, so each touch is later.
let moment = 1;
const touch = (cell: number) => ({
  nativeEvent: {
    locationX: (cell % SCRATCH_COLUMNS) * 20 + 5,
    locationY: Math.floor(cell / SCRATCH_COLUMNS) * 16 + 5,
    touches: [],
    changedTouches: [],
    identifier: 1,
    pageX: 0,
    pageY: 0,
    timestamp: 1,
  },
  // No live touch in the history: only where the finger is matters here.
  touchHistory: {
    indexOfSingleActiveTouch: 0,
    mostRecentTimeStamp: (moment += 1),
    numberActiveTouches: 0,
    touchBank: [],
  },
});
const goneTiles = () =>
  Array.from({ length: SCRATCH_CELLS }, (_, cell) =>
    screen.getByTestId(`gift-card-foil-${cell}`, hidden),
  ).filter((tile) => StyleSheet.flatten(tile.props.style).opacity === 0).length;

it('writes the front in full white over artwork, where a softer white would not read', () => {
  show({ artworkFrontUrl: 'https://cdn.duncit.test/front.jpg' });
  expect(screen.getByLabelText('Front of the gift card')).toBeTruthy();
  expect(colour('For any pod')).toBe('#ffffff');
});

it('goes back to its own colours when the artwork cannot load', () => {
  show({ artworkFrontUrl: 'https://cdn.duncit.test/gone.jpg' });
  fireEvent(screen.getByLabelText('Front of the gift card'), 'error');
  expect(screen.queryByLabelText('Front of the gift card')).toBeNull();
  expect(colour('For any pod')).toBe('rgba(255,255,255,0.85)');
});

it('drops the category icon when it cannot load, and keeps the card', () => {
  const { UNSAFE_root } = show({ imageUrl: 'https://cdn.duncit.test/icon.png' });
  const icons = () =>
    UNSAFE_root.findAll(
      (node) => node.props.source?.uri === 'https://cdn.duncit.test/icon.png' && node.props.onError,
    );
  const [icon] = icons();
  fireEvent(icon!, 'error');
  expect(icons()).toHaveLength(0);
  expect(screen.getAllByText('₹500').length).toBeGreaterThan(0);
});

it('turns over from the button or a tap on the card, and back again', () => {
  show();
  const turn = jest.spyOn(Animated, 'timing');
  expect(side('front').props['aria-hidden']).toBe(false);
  expect(side('back').props['aria-hidden']).toBe(true);
  expect(screen.getByText('Tap the card to see the back')).toBeTruthy();
  flip();
  expect(side('back').props.pointerEvents).toBe('auto');
  expect(side('front').props.pointerEvents).toBe('none');
  expect(screen.getByText('Tap to see the front')).toBeTruthy();
  fireEvent.press(screen.getByTestId('gift-card-turner', hidden));
  expect(screen.getByText('Tap the card to see the back')).toBeTruthy();
  expect(turn.mock.calls.map(([, to]) => to.toValue)).toEqual([1, 0]);
  turn.mockRestore();
});

it('stays a plain front inside a picker tile', () => {
  show({ compact: true });
  expect(screen.queryByTestId('gift-card-flip')).toBeNull();
  expect(screen.queryByTestId('gift-card-back', hidden)).toBeNull();
});

it('says what a pod is on the back, with no code to scratch before a purchase', () => {
  show();
  flip();
  expect(screen.getByText('What is a pod?')).toBeTruthy();
  expect(screen.getByText('Buy it, then scratch here')).toBeTruthy();
  expect(screen.queryByTestId('gift-card-scratch-code', hidden)).toBeNull();
  expect(screen.queryByTestId('gift-card-reveal')).toBeNull();
  const node = panel();
  act(() => {
    node.props.onResponderGrant(touch(0));
    node.props.onResponderMove(touch(1));
  });
  expect(goneTiles()).toBe(0);
  expect(node.props.onStartShouldSetResponder(touch(0))).toBe(true);
  expect(node.props.onResponderTerminationRequest(touch(0))).toBe(true);
});

it('words the foil as the screen asks', () => {
  show({ sealedLabel: 'Waiting for the courier' });
  flip();
  expect(screen.getByText('Waiting for the courier')).toBeTruthy();
});

it('keeps the code unspoken until the reveal button is pressed', () => {
  show({ code: CODE });
  const code = () => screen.getByTestId('gift-card-scratch-code', hidden);
  expect(code().props['aria-hidden']).toBe(true);
  expect(screen.queryByTestId('gift-card-reveal')).toBeNull();
  flip();
  expect(screen.getByText('Scratch here for your code')).toBeTruthy();
  fireEvent.press(screen.getByTestId('gift-card-reveal'));
  expect(code().props['aria-hidden']).toBe(false);
  expect(screen.queryByTestId('gift-card-foil', hidden)).toBeNull();
  expect(screen.queryByTestId('gift-card-reveal')).toBeNull();
});

it('takes the foil off tile by tile under the finger, then all of it', () => {
  show({ code: CODE });
  flip();
  const node = panel();
  expect(node.props.onResponderTerminationRequest(touch(0))).toBe(false);
  act(() => {
    node.props.onResponderGrant(touch(0));
  });
  expect(goneTiles()).toBe(1);
  expect(screen.queryByText('Scratch here for your code')).toBeNull();
  act(() => {
    // The same tile again, and a point off the panel, change nothing.
    node.props.onResponderMove(touch(0));
    node.props.onResponderMove({
      ...touch(0),
      nativeEvent: { ...touch(0).nativeEvent, locationX: -5 },
    });
  });
  expect(goneTiles()).toBe(1);
  const needed = Math.ceil(SCRATCH_CELLS * 0.45);
  act(() => {
    for (let cell = 1; cell < needed; cell += 1) node.props.onResponderMove(touch(cell));
  });
  expect(screen.queryByTestId('gift-card-foil', hidden)).toBeNull();
  expect(screen.getByTestId('gift-card-scratch-code').props['aria-hidden']).toBe(false);
});

it('puts the uploaded art behind the back, and does without it when it fails', () => {
  show({ artworkBackUrl: 'https://cdn.duncit.test/back.jpg' });
  const art = () => screen.queryByLabelText('Back of the gift card', hidden);
  expect(art()!.props.source).toEqual({ uri: 'https://cdn.duncit.test/back.jpg' });
  fireEvent(art()!, 'error');
  expect(art()).toBeNull();
});

it('is never shorter than the shape the artwork is drawn for', () => {
  show({ artworkFrontUrl: 'https://cdn.duncit.test/front.jpg' });
  const height = () =>
    StyleSheet.flatten(screen.getByTestId('gift-card-back-content', hidden).props.style).minHeight;
  expect(height()).toBe(216);
  fireEvent(screen.getByTestId('gift-card-turner', hidden), 'layout', {
    nativeEvent: { layout: { width: 400, height: 216 } },
  });
  expect(height()).toBe(250);
});

it('turns at once for somebody who asked for less motion', () => {
  mockReduceMotion = true;
  const turn = jest.spyOn(Animated, 'timing');
  show();
  flip();
  expect(turn.mock.calls.at(-1)![1].duration).toBe(0);
  turn.mockRestore();
  mockReduceMotion = false;
});

it('names how long the card lasts on the back when the screen knows it', () => {
  show({ validityMonths: 12 });
  flip();
  expect(
    screen.getByText(fallbackT('mweb.giftCards.coinsNoteValid', { vars: { months: 12 } })),
  ).toBeTruthy();
  expect(screen.queryByText(fallbackT('mweb.giftCards.coinsNote'))).toBeNull();
});

it('keeps the plain coins note when it does not', () => {
  show();
  flip();
  expect(screen.getByText(fallbackT('mweb.giftCards.coinsNote'))).toBeTruthy();
});

it('says what a catalogue design buys when it was given no line of its own', () => {
  show({ theme: { ...theme, design_name: 'Diwali Lights' }, caption: undefined });
  expect(screen.getByText(fallbackT('mweb.giftCards.forAnyPod'))).toBeTruthy();
});

it('says nothing under the name of a card with no design and no caption', () => {
  show({ caption: undefined });
  expect(screen.queryByText(fallbackT('mweb.giftCards.forAnyPod'))).toBeNull();
});

describe('GiftCardFace without an amount', () => {
  it('shows the theme and caption and no figure', () => {
    renderWithProviders(
      <GiftCardFace theme={theme} imageUrl="" artworkUrl="" caption="Pick an amount" />,
    );
    expect(screen.getByText('Sports')).toBeOnTheScreen();
    expect(screen.getByText('Pick an amount')).toBeOnTheScreen();
    expect(screen.queryByText(/₹/)).toBeNull();
  });
});
