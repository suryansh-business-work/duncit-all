// @vitest-environment jsdom
/**
 * One control per question type: what it draws, what it reports as the
 * answer, and the shortcut keys it takes.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { animate } from 'animejs';
import type { SurveyAnswer, SurveyQuestion } from '../../../lib/survey/api';
import { options, question } from '../../../lib/survey/__tests__/fixtures';
import { questionControl } from '../questions';
import { COPY } from './harness';

vi.mock('animejs', async () => (await import('./harness')).animeMock());

beforeEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = '';
});

/** Draws the control for a question into the page, with spies for what it reports. */
function draw(q: SurveyQuestion, answer?: SurveyAnswer) {
  const onChange = vi.fn();
  const onPicked = vi.fn();
  const control = questionControl({ question: q, answer, copy: COPY, titleId: 't', errorId: 'e', onChange, onPicked });
  document.body.append(control.root);
  return { control, onChange, onPicked, root: control.root };
}

const field = (root: HTMLElement): HTMLInputElement => root.querySelector('input, textarea') as HTMLInputElement;

describe('text answers', () => {
  it('draws a short text field with the page placeholder, labelled by the title and its error', () => {
    const { control, onChange, root } = draw(question('q', 'SHORT_TEXT'));
    const input = field(root);
    expect(input.type).toBe('text');
    expect(input.placeholder).toBe('Type your answer here');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.getAttribute('aria-labelledby')).toBe('t');
    expect(input.getAttribute('aria-describedby')).toBe('e');
    expect(input.hasAttribute('aria-required')).toBe(false);
    expect(input.maxLength).toBe(500);
    expect(input.hasAttribute('inputmode')).toBe(false);

    input.value = 'Sunny corner';
    input.dispatchEvent(new Event('input'));
    expect(onChange).toHaveBeenCalledWith({ value: 'Sunny corner' });
    expect(control.key('a')).toBe(false);
    control.focus();
    expect(document.activeElement).toBe(input);
  });

  it("uses the author's placeholder and brings back an earlier answer", () => {
    const { root } = draw(question('q', 'SHORT_TEXT', { placeholder: 'e.g. Indiranagar', required: true }), { value: 'Koramangala' });
    const input = field(root);
    expect(input.placeholder).toBe('e.g. Indiranagar');
    expect(input.value).toBe('Koramangala');
    expect(input.getAttribute('aria-required')).toBe('true');
  });

  it.each([
    ['EMAIL', 'email', 'email', 'email', 'name@example.com'],
    ['PHONE', 'tel', 'tel', 'tel', 'Your phone number'],
  ] as const)('gives %s answers the right keyboard and autofill', (type, inputType, inputmode, autocomplete, placeholder) => {
    const input = field(draw(question('q', type)).root);
    expect(input.type).toBe(inputType);
    expect(input.getAttribute('inputmode')).toBe(inputmode);
    expect(input.getAttribute('autocomplete')).toBe(autocomplete);
    expect(input.placeholder).toBe(placeholder);
  });

  it('draws a date picker without a placeholder', () => {
    const input = field(draw(question('q', 'DATE')).root);
    expect(input.type).toBe('date');
    expect(input.hasAttribute('placeholder')).toBe(false);
    expect(input.hasAttribute('step')).toBe(false);
  });

  it.each([
    [{ min_value: 1, max_value: 9 }, 'A number from 1 to 9', '1', '9'],
    [{ min_value: 0, max_value: null }, 'A number of at least 0', '0', null],
    [{ min_value: null, max_value: 50 }, 'A number up to 50', null, '50'],
  ])('tells a number answer its bounds %o, in a hint the field is described by', (bounds, hint, min, max) => {
    const { root } = draw(question('q', 'NUMBER', bounds));
    const input = field(root);
    expect(input.type).toBe('number');
    expect(input.getAttribute('inputmode')).toBe('decimal');
    expect(input.getAttribute('step')).toBe('any');
    expect(input.getAttribute('min')).toBe(min);
    expect(input.getAttribute('max')).toBe(max);
    expect(root.querySelector('#t-hint')?.textContent).toBe(hint);
    expect(input.getAttribute('aria-describedby')).toBe('t-hint e');
  });

  it('gives an unbounded number no hint', () => {
    const { root } = draw(question('q', 'NUMBER'));
    expect(root.querySelector('#t-hint')).toBeNull();
    expect(field(root).getAttribute('aria-describedby')).toBe('e');
  });

  it('draws a long answer as a text box that counts down what is left', () => {
    const { root, onChange } = draw(question('q', 'LONG_TEXT'), { value: 'Hello' });
    const box = root.querySelector('textarea') as HTMLTextAreaElement;
    expect(box.rows).toBe(5);
    expect(box.maxLength).toBe(5000);
    expect(box.placeholder).toBe('Type your answer here');
    expect(root.querySelector('.sv-counter')?.textContent).toBe('4995 characters left');
    box.value = 'Hello there';
    box.dispatchEvent(new Event('input'));
    expect(root.querySelector('.sv-counter')?.textContent).toBe('4989 characters left');
    expect(onChange).toHaveBeenCalledWith({ value: 'Hello there' });
  });
});

describe('choices', () => {
  const single = question('q', 'SINGLE_CHOICE', { title: 'Seating', options: options('a', 'b', 'c') });

  it('draws one radio card per option, each with its letter, inside a described group', () => {
    const { root } = draw(single);
    const radios = [...root.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios.map((radio) => radio.value)).toEqual(['a', 'b', 'c']);
    expect(radios.every((radio) => radio.name === 'q-q')).toBe(true);
    expect([...root.querySelectorAll('.sv-key')].map((key) => key.textContent)).toEqual(['A', 'B', 'C']);
    expect(root.querySelector('legend')?.textContent).toBe('Seating. Choose one');
    expect(root.querySelector('.form-hint')?.textContent).toBe('Choose one. Tip: press a letter key to pick');
    expect(root.getAttribute('aria-describedby')).toBe('e');
    expect(root.querySelectorAll('.sv-tick')).toHaveLength(3);
    expect(root.querySelector('img')).toBeNull();
  });

  it('picks by letter: answers, pops the card and moves on; other keys do nothing', () => {
    const { control, onChange, onPicked, root } = draw(single);
    expect(control.key('b')).toBe(true);
    const picked = root.querySelector<HTMLInputElement>('input[value="b"]');
    expect(picked?.checked).toBe(true);
    expect(document.activeElement).toBe(picked);
    expect(onChange).toHaveBeenCalledWith({ value: 'b' });
    expect(onPicked).toHaveBeenCalledOnce();
    expect(vi.mocked(animate)).toHaveBeenCalledWith(picked?.closest('label'), expect.objectContaining({ duration: 260 }));
    expect(control.key('d')).toBe(false);
    expect(control.key('Enter')).toBe(false);
  });

  it('lands the keyboard on the earlier pick, or on the first option', () => {
    const fresh = draw(single);
    fresh.control.focus();
    expect(document.activeElement).toBe(fresh.root.querySelector('input[value="a"]'));
    document.body.innerHTML = '';
    const earlier = draw(single, { value: 'c' });
    earlier.control.focus();
    expect(document.activeElement).toBe(earlier.root.querySelector('input[value="c"]'));
    expect(earlier.root.querySelector<HTMLInputElement>('input[value="c"]')?.checked).toBe(true);
  });

  it('lets several be picked and unpicked, reporting them in option order without moving on', () => {
    const { control, onChange, onPicked, root } = draw(question('q', 'MULTI_CHOICE', { options: options('a', 'b', 'c') }), { values: ['c'] });
    expect(root.querySelectorAll('input[type="checkbox"]')).toHaveLength(3);
    expect(root.querySelector('legend')?.textContent).toContain('Choose as many as you like');
    control.key('a');
    expect(onChange).toHaveBeenLastCalledWith({ values: ['a', 'c'] });
    control.key('c');
    expect(onChange).toHaveBeenLastCalledWith({ values: ['a'] });
    expect(root.querySelector<HTMLInputElement>('input[value="c"]')?.checked).toBe(false);
    expect(onPicked).not.toHaveBeenCalled();
  });

  it('starts a fresh several-choice with nothing picked', () => {
    const { control, onChange, root } = draw(question('q', 'MULTI_CHOICE', { options: options('a', 'b') }));
    expect(root.querySelectorAll('input:checked')).toHaveLength(0);
    control.key('b');
    expect(onChange).toHaveBeenCalledWith({ values: ['b'] });
  });

  it('shows the pictures of a picture choice, and no picture where an option has none', () => {
    const pictured = [
      { oid: 'a', label: 'Loft', image_url: 'https://cdn.duncit.test/loft.jpg' },
      { oid: 'b', label: 'Garden', image_url: null },
    ];
    const { root } = draw(question('q', 'IMAGE_CHOICE', { options: pictured }));
    const images = root.querySelectorAll('img');
    expect(images).toHaveLength(1);
    expect(images[0].getAttribute('src')).toBe('https://cdn.duncit.test/loft.jpg');
    expect(images[0].getAttribute('alt')).toBe('');
    expect(root.querySelectorAll('.sv-choice--image')).toHaveLength(2);
    expect(root.querySelector('.sv-choices--images')).not.toBeNull();
    expect(root.querySelector('.sv-tick')).toBeNull();
  });

  it('answers yes or no with the page words', () => {
    const { control, onChange, root } = draw(question('q', 'YES_NO'));
    expect([...root.querySelectorAll('.sv-choice-label span:last-child')].map((label) => label.textContent)).toEqual(['Yes', 'No']);
    control.key('b');
    expect(onChange).toHaveBeenCalledWith({ value: 'NO' });
  });

  it('has nowhere to put the keyboard when the author left no options', () => {
    const { control } = draw(question('q', 'SINGLE_CHOICE'));
    control.focus();
    expect(document.activeElement).toBe(document.body);
    expect(control.key('a')).toBe(false);
  });
});

describe('a dropdown', () => {
  it('lists the options under a prompt and reports the pick', () => {
    const { control, onChange, root } = draw(question('q', 'DROPDOWN', { required: true, options: options('x', 'y') }), { value: 'y' });
    const select = root as HTMLSelectElement;
    expect([...select.options].map((option) => option.textContent)).toEqual(['Choose an option', 'Option x', 'Option y']);
    expect(select.value).toBe('y');
    expect(select.getAttribute('aria-required')).toBe('true');
    select.value = 'x';
    select.dispatchEvent(new Event('change'));
    expect(onChange).toHaveBeenCalledWith({ value: 'x' });
    expect(control.key('x')).toBe(false);
    control.focus();
    expect(document.activeElement).toBe(select);
  });

  it('starts on the prompt with no earlier answer', () => {
    const select = draw(question('q', 'DROPDOWN', { options: options('x') })).root as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(select.hasAttribute('aria-required')).toBe(false);
  });
});

describe('scales', () => {
  it('draws the stars, lights them up to the pick and moves on', () => {
    const { control, onChange, onPicked, root } = draw(question('q', 'RATING', { scale_max: 3 }), { value: '2' });
    const stars = [...root.querySelectorAll('.sv-star')];
    expect(stars).toHaveLength(3);
    expect(stars.map((star) => star.getAttribute('title'))).toEqual(['1 of 3', '2 of 3', '3 of 3']);
    expect(root.querySelectorAll('.is-lit')).toHaveLength(2);

    expect(control.key('3')).toBe(true);
    expect(root.querySelectorAll('.is-lit')).toHaveLength(3);
    expect(onChange).toHaveBeenCalledWith({ value: '3' });
    expect(onPicked).toHaveBeenCalledOnce();
    expect(control.key('0')).toBe(false);
    expect(control.key('4')).toBe(false);
    expect(control.key('a')).toBe(false);
  });

  it('starts with no star lit and the keyboard on the first', () => {
    const { control, root } = draw(question('q', 'RATING'));
    expect(root.querySelectorAll('.sv-star')).toHaveLength(5);
    expect(root.querySelectorAll('.is-lit')).toHaveLength(0);
    control.focus();
    expect(document.activeElement).toBe(root.querySelector('input[value="1"]'));
  });

  it('draws 0 to 10 with its two ends named, and lights nothing', () => {
    const { control, onChange, root } = draw(question('q', 'NPS'), { value: '7' });
    expect([...root.querySelectorAll('.sv-nps-cell')].map((cell) => cell.textContent)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    expect(root.querySelector('.sv-nps-ends')?.textContent).toBe('Not likelyVery likely');
    control.focus();
    expect(document.activeElement).toBe(root.querySelector('input[value="7"]'));
    expect(control.key('0')).toBe(true);
    expect(onChange).toHaveBeenCalledWith({ value: '0' });
    expect(root.querySelectorAll('.is-lit')).toHaveLength(0);
  });
});
