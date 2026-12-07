/**
 * One input per question type. Each renderer draws its control, reports every
 * change through `onChange`, and says which keys it answers to (a letter
 * picks an option, a digit a score), so the page can offer shortcuts without
 * knowing the types.
 */
import { SURVEY_TEXT_LIMITS, numberBounds } from '../../lib/survey/answers';
import { optionIndexForKey, say, shortcutLetter, type SurveyCopy } from '../../lib/survey/copy';
import type { SurveyAnswer, SurveyQuestion } from '../../lib/survey/api';
import { el, icon, pop } from './dom';

export interface QuestionContext {
  question: SurveyQuestion;
  answer: SurveyAnswer | undefined;
  copy: SurveyCopy;
  /** The ids the control is labelled and described by. */
  titleId: string;
  errorId: string;
  onChange: (answer: SurveyAnswer) => void;
  /** A single pick moves on by itself, the way a person expects of a tap. */
  onPicked: () => void;
}

export interface QuestionControl {
  root: HTMLElement;
  /** Where the keyboard lands when the screen opens. */
  focus: () => void;
  /** Answers a shortcut key; true when it did. */
  key: (key: string) => boolean;
}

interface TextSpec {
  type: string;
  inputmode?: string;
  autocomplete?: string;
  placeholder: 'question.textPlaceholder' | 'question.emailPlaceholder' | 'question.phonePlaceholder';
}

/** Plain text: short answers, and the long ones (a textarea) that borrow its words. */
const PLAIN_TEXT: TextSpec = { type: 'text', placeholder: 'question.textPlaceholder' };

const TEXT_INPUT: Partial<Record<SurveyQuestion['type'], TextSpec>> = {
  EMAIL: { type: 'email', inputmode: 'email', autocomplete: 'email', placeholder: 'question.emailPlaceholder' },
  PHONE: { type: 'tel', inputmode: 'tel', autocomplete: 'tel', placeholder: 'question.phonePlaceholder' },
  NUMBER: { type: 'number', inputmode: 'decimal', placeholder: 'question.textPlaceholder' },
  DATE: { type: 'date', placeholder: 'question.textPlaceholder' },
};

function numberHint(question: SurveyQuestion, copy: SurveyCopy): string {
  const { min, max } = numberBounds(question);
  const hasMin = Number.isFinite(min);
  const hasMax = Number.isFinite(max);
  if (hasMin && hasMax) return say(copy, 'question.numberRange', { min, max });
  if (hasMin) return say(copy, 'question.numberMin', { min });
  return hasMax ? say(copy, 'question.numberMax', { max }) : '';
}

function textControl(ctx: QuestionContext): QuestionControl {
  const { question, copy } = ctx;
  const long = question.type === 'LONG_TEXT';
  const spec = TEXT_INPUT[question.type] ?? PLAIN_TEXT;
  const max = long ? SURVEY_TEXT_LIMITS.longText : SURVEY_TEXT_LIMITS.shortText;
  const hintText = question.type === 'NUMBER' ? numberHint(question, copy) : '';
  const hintId = `${ctx.titleId}-hint`;
  const described = [hintText ? hintId : '', ctx.errorId].filter(Boolean).join(' ');
  const common = { 'aria-labelledby': ctx.titleId, 'aria-describedby': described, 'aria-required': question.required ? 'true' : null, maxlength: max };
  const placeholder = question.placeholder || say(copy, spec.placeholder);
  const field = long
    ? el('textarea', { class: 'form-field', attrs: { ...common, rows: 5, placeholder } })
    : el('input', {
        class: 'form-field',
        attrs: {
          ...common,
          type: spec.type,
          inputmode: spec.inputmode,
          autocomplete: spec.autocomplete ?? 'off',
          placeholder: question.type === 'DATE' ? null : placeholder,
          min: question.type === 'NUMBER' && question.min_value !== null ? question.min_value : null,
          max: question.type === 'NUMBER' && question.max_value !== null ? question.max_value : null,
          step: question.type === 'NUMBER' ? 'any' : null,
        },
      });
  field.value = ctx.answer?.value ?? '';
  const counter = long ? el('p', { class: 'sv-counter', attrs: { 'aria-live': 'polite' } }) : null;
  const count = (): void => {
    if (counter) counter.textContent = say(copy, 'question.charactersLeft', { left: max - field.value.length });
  };
  count();
  field.addEventListener('input', () => {
    count();
    ctx.onChange({ value: field.value });
  });
  const hint = hintText ? el('p', { class: 'form-hint mt-2', text: hintText, attrs: { id: hintId } }) : null;
  return { root: el('div', {}, [field, hint, counter]), focus: () => field.focus(), key: () => false };
}

interface Choice {
  id: string;
  label: string;
  image: string | null;
}

function choicesOf(question: SurveyQuestion, copy: SurveyCopy): Choice[] {
  if (question.type === 'YES_NO') {
    return [
      { id: 'YES', label: say(copy, 'question.yes'), image: null },
      { id: 'NO', label: say(copy, 'question.no'), image: null },
    ];
  }
  return question.options.map((option) => ({ id: option.oid, label: option.label, image: option.image_url }));
}

function choiceControl(ctx: QuestionContext): QuestionControl {
  const { question, copy } = ctx;
  const multi = question.type === 'MULTI_CHOICE';
  const images = question.type === 'IMAGE_CHOICE';
  const picked = new Set(multi ? (ctx.answer?.values ?? []) : [ctx.answer?.value ?? ''].filter(Boolean));
  const choices = choicesOf(question, copy);
  const inputs: HTMLInputElement[] = [];
  const cards = choices.map((choice, index) => {
    const input = el('input', { attrs: { type: multi ? 'checkbox' : 'radio', name: `q-${question.qid}`, value: choice.id } });
    input.checked = picked.has(choice.id);
    inputs.push(input);
    const label = el('span', { class: 'sv-choice-label' }, [el('span', { class: 'sv-key', text: shortcutLetter(index), attrs: { 'aria-hidden': 'true' } }), el('span', { text: choice.label })]);
    const picture = images && choice.image ? el('img', { attrs: { src: choice.image, alt: '', loading: 'lazy' } }) : null;
    const card = el('label', { class: images ? 'sv-choice sv-choice--image' : 'sv-choice', attrs: { 'data-enter': true } }, [input, picture, label, images ? null : icon('fa-check sv-tick')]);
    input.addEventListener('change', () => {
      if (multi) {
        if (input.checked) picked.add(choice.id);
        else picked.delete(choice.id);
        ctx.onChange({ values: choices.map((c) => c.id).filter((id) => picked.has(id)) });
      } else {
        ctx.onChange({ value: choice.id });
      }
      pop(card);
      if (!multi && input.checked) ctx.onPicked();
    });
    return card;
  });
  const legend = el('legend', { class: 'sv-sr', text: `${question.title}. ${say(copy, multi ? 'question.pickMany' : 'question.pickOne')}` });
  const hint = el('p', { class: 'form-hint mb-3', text: `${say(copy, multi ? 'question.pickMany' : 'question.pickOne')}. ${say(copy, 'question.shortcutHint')}`, attrs: { 'aria-hidden': 'true' } });
  const fieldset = el('fieldset', { class: 'sv-fieldset', attrs: { 'aria-describedby': ctx.errorId } }, [legend, hint, el('div', { class: images ? 'sv-choices sv-choices--images' : 'sv-choices' }, cards)]);
  return {
    root: fieldset,
    focus: () => (inputs.find((input) => input.checked) ?? inputs[0])?.focus(),
    key: (key) => {
      const index = optionIndexForKey(key, inputs.length);
      if (index < 0) return false;
      const input = inputs[index];
      input.checked = multi ? !input.checked : true;
      input.dispatchEvent(new Event('change'));
      input.focus();
      return true;
    },
  };
}

function dropdownControl(ctx: QuestionContext): QuestionControl {
  const { question, copy } = ctx;
  const select = el('select', { class: 'form-field', attrs: { 'aria-labelledby': ctx.titleId, 'aria-describedby': ctx.errorId, 'aria-required': question.required ? 'true' : null } }, [
    el('option', { text: say(copy, 'question.dropdown'), attrs: { value: '' } }),
    ...question.options.map((option) => el('option', { text: option.label, attrs: { value: option.oid } })),
  ]);
  select.value = ctx.answer?.value ?? '';
  select.addEventListener('change', () => ctx.onChange({ value: select.value }));
  return { root: select, focus: () => select.focus(), key: () => false };
}

/** A row of radios (stars, or 0 to 10): picking one answers and moves on. */
function scaleControl(ctx: QuestionContext): QuestionControl {
  const { question, copy } = ctx;
  const nps = question.type === 'NPS';
  const { min, max } = numberBounds(question);
  const inputs: HTMLInputElement[] = [];
  const cells: HTMLElement[] = [];
  const light = (value: number): void => {
    if (!nps) cells.forEach((cell, index) => cell.classList.toggle('is-lit', index + min <= value));
  };
  for (let value = min; value <= max; value += 1) {
    const input = el('input', { attrs: { type: 'radio', name: `q-${question.qid}`, value: String(value) } });
    input.checked = ctx.answer?.value === String(value);
    const label = nps ? String(value) : say(copy, 'question.rating', { value, max });
    const cell = nps
      ? el('label', { class: 'sv-nps-cell', attrs: { 'data-enter': true } }, [input, el('span', { text: label })])
      : el('label', { class: 'sv-star', attrs: { title: label, 'data-enter': true } }, [input, icon('fa-star'), el('span', { class: 'sv-sr', text: label })]);
    input.addEventListener('change', () => {
      ctx.onChange({ value: String(value) });
      light(value);
      pop(cell);
      ctx.onPicked();
    });
    inputs.push(input);
    cells.push(cell);
  }
  light(Number(ctx.answer?.value ?? Number.NaN));
  const legend = el('legend', { class: 'sv-sr', text: question.title });
  const row = el('div', { class: nps ? 'sv-nps' : 'sv-scale' }, cells);
  const ends = nps ? el('div', { class: 'sv-nps-ends', attrs: { 'aria-hidden': 'true' } }, [el('span', { text: say(copy, 'question.npsLow') }), el('span', { text: say(copy, 'question.npsHigh') })]) : null;
  return {
    root: el('fieldset', { class: 'sv-fieldset', attrs: { 'aria-describedby': ctx.errorId } }, [legend, row, ends]),
    focus: () => (inputs.find((input) => input.checked) ?? inputs[0])?.focus(),
    key: (key) => {
      const index = /^\d$/.test(key) ? Number(key) - min : -1;
      const input = inputs[index];
      if (!input) return false;
      input.checked = true;
      input.dispatchEvent(new Event('change'));
      input.focus();
      return true;
    },
  };
}

export function questionControl(ctx: QuestionContext): QuestionControl {
  switch (ctx.question.type) {
    case 'SINGLE_CHOICE':
    case 'MULTI_CHOICE':
    case 'IMAGE_CHOICE':
    case 'YES_NO':
      return choiceControl(ctx);
    case 'DROPDOWN':
      return dropdownControl(ctx);
    case 'RATING':
    case 'NPS':
      return scaleControl(ctx);
    default:
      return textControl(ctx);
  }
}
