/**
 * The screens drawn into the survey card: the welcome, a section card, a
 * question, and the ones that end a visit early (closed, not found, failed).
 */
import { answerableQuestions, estimatedMinutes } from '../../lib/survey/answers';
import { say, type SurveyCopy, type SurveyCopyKey } from '../../lib/survey/copy';
import type { ClosedReason, PublicSurvey, SurveyAnswer, SurveyQuestion } from '../../lib/survey/api';
import { el, icon } from './dom';
import { questionControl } from './questions';

/** A screen that ends the visit: nothing to answer, one way on. */
export interface EndView {
  root: HTMLElement;
  focus: () => void;
}

/** A screen of the survey itself, which answers the keyboard. */
export interface Screen extends EndView {
  key: (key: string) => boolean;
}

/** A button and the text node holding its words, so they can change. */
function button(label: string, kind: 'form-submit' | 'form-secondary', glyph: string, leading = false): { node: HTMLButtonElement; words: Text } {
  const words = document.createTextNode(label);
  const node = el('button', { class: kind, attrs: { type: 'button' } }, leading ? [icon(glyph), words] : [words, icon(glyph)]);
  return { node, words };
}

/** A key handler that answers Enter by calling `act`. */
function onEnter(act: () => void): (key: string) => boolean {
  return (key) => {
    if (key !== 'Enter') return false;
    act();
    return true;
  };
}

/** A picture the author added; never announced, the words around it say what matters. */
const picture = (src: string | null, className: string): HTMLImageElement | null => (src ? el('img', { class: className, attrs: { src, alt: '', 'data-enter': true } }) : null);

const paragraph = (text: string | null, className = 'sv-text'): HTMLParagraphElement | null => (text ? el('p', { class: className, text, attrs: { 'data-enter': true } }) : null);

export function welcomeScreen(survey: PublicSurvey, copy: SurveyCopy, resuming: boolean, onStart: () => void): Screen {
  const total = answerableQuestions(survey.questions).length;
  const start = button(say(copy, resuming ? 'welcome.resume' : 'welcome.start'), 'form-submit', 'fa-arrow-right').node;
  start.addEventListener('click', onStart);
  const root = el('div', {}, [
    picture(survey.cover_image_url, 'sv-cover'),
    el('span', { class: 'sv-kicker', attrs: { 'data-enter': true } }, [icon('fa-wand-magic-sparkles'), document.createTextNode(say(copy, 'welcome.kicker'))]),
    el('h1', { class: 'sv-title', text: survey.title, attrs: { 'data-enter': true, tabindex: -1 } }),
    paragraph(survey.description),
    el('div', { class: 'sv-meta', attrs: { 'data-enter': true } }, [
      el('span', {}, [icon('fa-clock'), document.createTextNode(` ${say(copy, 'welcome.minutes', { minutes: estimatedMinutes(survey.questions) })}`)]),
      el('span', {}, [icon('fa-list-check'), document.createTextNode(` ${say(copy, 'welcome.questions', { total })}`)]),
    ]),
    paragraph(say(copy, survey.mode === 'AUTH' ? 'welcome.auth' : 'welcome.unauth'), 'sv-text text-sm'),
    el('div', { class: 'sv-actions', attrs: { 'data-enter': true } }, [start, el('span', { class: 'sv-hint', text: say(copy, 'nav.enterHint') })]),
  ]);
  return { root, focus: () => start.focus(), key: onEnter(onStart) };
}

export interface Navigation {
  onBack: () => void;
  onNext: () => void;
}

function navRow(copy: SurveyCopy, nav: Navigation): { row: HTMLElement; next: HTMLButtonElement; nextWords: Text } {
  const { node: next, words: nextWords } = button(say(copy, 'nav.next'), 'form-submit', 'fa-arrow-right');
  next.addEventListener('click', nav.onNext);
  const back = button(say(copy, 'nav.back'), 'form-secondary', 'fa-arrow-left', true).node;
  back.addEventListener('click', nav.onBack);
  return { row: el('div', { class: 'sv-actions' }, [back, next, el('span', { class: 'sv-hint', text: say(copy, 'nav.enterHint') })]), next, nextWords };
}

export function sectionScreen(question: SurveyQuestion, copy: SurveyCopy, nav: Navigation): Screen {
  const { row, next } = navRow(copy, nav);
  const root = el('div', {}, [
    el('span', { class: 'sv-kicker', attrs: { 'data-enter': true } }, [icon('fa-layer-group'), document.createTextNode(say(copy, 'question.section'))]),
    el('h2', { class: 'sv-title', text: question.title, attrs: { 'data-enter': true } }),
    paragraph(question.description),
    picture(question.image_url, 'sv-q-image'),
    row,
  ]);
  return { root, focus: () => next.focus(), key: onEnter(nav.onNext) };
}

export interface QuestionScreen extends Screen {
  question: SurveyQuestion;
  showError: (text: string) => void;
  /** Swaps Next for Skip while an optional question is still blank. */
  setBlank: (blank: boolean) => void;
}

/** How long a single pick rests before the survey moves on by itself. */
const PICKED_ADVANCE_MS = 420;

export function questionScreen(
  step: { question: SurveyQuestion; number: number; total: number },
  answer: SurveyAnswer | undefined,
  copy: SurveyCopy,
  nav: Navigation & { onChange: (answer: SurveyAnswer) => void }
): QuestionScreen {
  const { question } = step;
  const titleId = `q-${question.qid}-title`;
  const errorId = `q-${question.qid}-error`;
  const error = el('p', { class: 'sv-error', attrs: { id: errorId, role: 'alert' } });
  let pickedTimer: ReturnType<typeof setTimeout> | undefined;
  const control = questionControl({
    question,
    answer,
    copy,
    titleId,
    errorId,
    onChange: (next) => {
      error.textContent = '';
      nav.onChange(next);
    },
    onPicked: () => {
      globalThis.clearTimeout(pickedTimer);
      pickedTimer = globalThis.setTimeout(nav.onNext, PICKED_ADVANCE_MS);
    },
  });
  const { row, nextWords } = navRow(copy, nav);
  const badge = el('span', { class: 'sv-badge', text: say(copy, question.required ? 'question.required' : 'question.optional') });
  const root = el('div', {}, [
    el('p', { class: 'sv-count', attrs: { 'data-enter': true } }, [document.createTextNode(say(copy, 'progress.question', { number: step.number, total: step.total })), badge]),
    el('h2', { class: 'sv-q-title', text: question.title, attrs: { id: titleId, 'data-enter': true } }),
    paragraph(question.description),
    picture(question.image_url, 'sv-q-image'),
    el('div', { class: 'sv-input', attrs: { 'data-enter': true } }, [control.root]),
    error,
    row,
  ]);
  return {
    question,
    root,
    focus: control.focus,
    key: control.key,
    showError: (text) => {
      error.textContent = text;
    },
    setBlank: (blank) => {
      nextWords.textContent = say(copy, !question.required && blank ? 'nav.skip' : 'nav.next');
    },
  };
}

/** A screen that ends the visit: closed, not found or failed, with one way on (a link, or a button). */
export function endScreen(copy: SurveyCopy, keys: { title: SurveyCopyKey; text: SurveyCopyKey }, glyph: string, action: { label: string; href: string } | { label: string; onClick: () => void }): EndView {
  let way: HTMLElement;
  if ('href' in action) {
    way = el('a', { class: 'form-submit', text: action.label, attrs: { href: action.href } });
  } else {
    way = button(action.label, 'form-submit', 'fa-rotate-right').node;
    way.addEventListener('click', action.onClick);
  }
  const root = el('div', { class: 'text-center' }, [
    el('span', { class: 'mx-auto inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-light text-2xl text-primary-ink', attrs: { 'data-enter': true } }, [icon(glyph)]),
    el('h1', { class: 'sv-title', text: say(copy, keys.title), attrs: { 'data-enter': true } }),
    el('p', { class: 'sv-text', text: say(copy, keys.text), attrs: { 'data-enter': true } }),
    el('div', { class: 'sv-actions justify-center', attrs: { 'data-enter': true } }, [way]),
  ]);
  return { root, focus: () => way.focus() };
}

export const closedKeys = (reason: ClosedReason): { title: SurveyCopyKey; text: SurveyCopyKey } => ({
  title: `closed.${reason}.title`,
  text: `closed.${reason}.text`,
});
