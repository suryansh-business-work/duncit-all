/**
 * The survey page (pages/survey/respond.astro): loads the survey the address
 * names, walks the visitor through it one screen at a time with live
 * progress, saves as they go, and hands over to the ending (endgame.ts).
 */
import { isBlank, progressOf, toAnswerInputs } from '../../lib/survey/answers';
import { SurveyApiError, createSurveyApi, type SurveyAnswer, type SurveyQuestion } from '../../lib/survey/api';
import { parseCopy, problemText, say, type SurveyCopy } from '../../lib/survey/copy';
import { clampStep, closedState, stepProblem, surveySteps, type SurveyStep } from '../../lib/survey/flow';
import { firstView, loadResume, type SurveyStore } from '../../lib/survey/session';
import { surveyAddressFrom } from '../../lib/survey-path';
import { enter, introLogo, leave, nudge, report } from './dom';
import { Endgame } from './endgame';
import { closedKeys, endScreen, questionScreen, sectionScreen, welcomeScreen, type QuestionScreen, type Screen } from './screens';
import { SurveyState } from './state';

/** How long typing rests before the answers so far are saved. */
const SAVE_AFTER_MS = 800;

/** A part of the page's markup the script cannot work without. */
const part = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`survey page is missing ${selector}`);
  return found;
};

/** Typing in a field: letter keys belong to the field then, not to the shortcuts. */
const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || (target instanceof HTMLInputElement && !['radio', 'checkbox'].includes(target.type));

class SurveyPage {
  private readonly screenCard = part('#surveyScreen');
  private readonly cards = [this.screenCard, part('#surveyFinish'), part('#surveyCode'), part('#surveyThanks')];
  private readonly progress = part('[data-survey-progress]');
  private readonly progressBar = part('[data-survey-progress-bar]');
  private readonly progressTrack = part('[data-survey-progress-track]');
  private readonly progressWords = part('[data-survey-progress-label]');
  private readonly endgame: Endgame;
  private current: Screen | null = null;
  /** The question on screen, when the screen is one. */
  private asking: QuestionScreen | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly state: SurveyState) {
    this.endgame = new Endgame(state, {
      goTo: (step) => this.go(step, -1),
      showOnly: (shown) => this.showOnly(shown),
      closed: () => this.end(closedKeys('CLOSED'), 'fa-lock'),
      progress: (percent) => this.showProgress(percent),
    });
    document.addEventListener('keydown', (event) => this.onKey(event));
  }

  private showOnly(shown: HTMLElement): void {
    for (const each of this.cards) each.hidden = each !== shown;
  }

  /** The bar and its words; null hides it (the welcome, the thanks, or a survey that hides it). */
  private showProgress(percent: number | null): void {
    this.progress.hidden = percent === null || !this.state.survey.show_progress;
    if (percent === null) return;
    const label = say(this.state.copy, 'progress.label', { percent });
    this.progressBar.style.width = `${percent}%`;
    this.progressTrack.setAttribute('aria-valuenow', String(percent));
    this.progressTrack.setAttribute('aria-label', label);
    this.progressWords.textContent = label;
  }

  private livePercent(): number {
    return progressOf(this.state.survey.questions, this.state.answers);
  }

  private draw(screen: Screen, direction: 1 | -1): void {
    this.current = screen;
    this.screenCard.replaceChildren(screen.root);
    this.showOnly(this.screenCard);
    enter(this.screenCard, direction);
    screen.focus();
  }

  start(resuming: boolean, resumeStep: number): void {
    const screen = welcomeScreen(this.state.survey, this.state.copy, resuming, () => this.go(resuming ? Math.max(1, resumeStep) : 1, 1));
    this.showProgress(null);
    this.draw(screen, 1);
    introLogo(part('[data-survey-logo]'));
  }

  /** To a screen by its place in the survey; the finish is its own card. */
  go(index: number, direction: 1 | -1): void {
    const { state } = this;
    const target = clampStep(state.steps, index);
    const step = state.steps[target];
    leave(this.screenCard, direction)
      .then(() => {
        state.step = target;
        state.remember();
        if (step.kind === 'welcome') return this.start(Object.keys(state.answers).length > 0, 1);
        this.showProgress(this.livePercent());
        if (step.kind === 'finish') {
          this.current = null;
          return this.endgame.showFinish();
        }
        return this.draw(this.screenFor(step, target), direction);
      })
      .catch(report('survey step'));
  }

  private screenFor(step: Exclude<SurveyStep, { kind: 'welcome' | 'finish' }>, index: number): Screen {
    const nav = { onBack: () => this.go(index - 1, -1), onNext: () => this.next() };
    this.asking = null;
    if (step.kind === 'section') return sectionScreen(step.question, this.state.copy, nav);
    const { question } = step;
    const screen: QuestionScreen = questionScreen(step, this.state.answers[question.qid], this.state.copy, {
      ...nav,
      onChange: (answer) => this.answer(question, answer, screen),
    });
    screen.setBlank(isBlank(question, this.state.answers[question.qid]));
    const refused = this.state.serverErrors[question.qid];
    if (refused) screen.showError(refused);
    this.asking = screen;
    return screen;
  }

  private answer(question: SurveyQuestion, answer: SurveyAnswer, screen: QuestionScreen): void {
    const { state } = this;
    state.answers[question.qid] = answer;
    delete state.serverErrors[question.qid];
    screen.setBlank(isBlank(question, answer));
    state.remember();
    this.showProgress(this.livePercent());
    globalThis.clearTimeout(this.saveTimer);
    this.saveTimer = globalThis.setTimeout(() => this.save(), SAVE_AFTER_MS);
  }

  /** Autosave: the answers so far, against the response (started on the first answer). */
  private save(): void {
    const { state } = this;
    state
      .ensureSession()
      .then((session) => state.api.save(session, toAnswerInputs(state.survey.questions, state.answers)))
      .catch((error: unknown) => {
        if (error instanceof SurveyApiError && error.code === 'FORBIDDEN') return this.end(closedKeys('CLOSED'), 'fa-lock');
        if (error instanceof SurveyApiError && ['NOT_FOUND', 'CONFLICT'].includes(error.code)) state.dropSession();
        // Submit sends every answer again, so a missed save costs nothing but the resume.
        console.warn('survey answers not saved yet', error);
      });
  }

  private next(): void {
    const { state } = this;
    const step = state.steps[state.step];
    const problem = stepProblem(step, state.answers);
    if (problem && this.asking) {
      this.asking.showError(problemText(state.copy, problem, this.asking.question));
      nudge(this.screenCard);
      this.asking.focus();
      return;
    }
    this.go(state.step + 1, 1);
  }

  private onKey(event: KeyboardEvent): void {
    if (!this.current || event.altKey) return;
    const target = event.target;
    if (event.key === 'Enter') {
      if (target instanceof HTMLButtonElement || target instanceof HTMLAnchorElement) return;
      if (target instanceof HTMLTextAreaElement && !(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      if (this.current.key('Enter')) return;
      this.next();
      return;
    }
    if (event.ctrlKey || event.metaKey || isTyping(target)) return;
    if (this.current.key(event.key)) event.preventDefault();
  }

  /** A screen that ends the visit (the survey closed): the keyboard has nothing left to answer. */
  end(keys: Parameters<typeof endScreen>[1], glyph: string): void {
    const view = endScreen(this.state.copy, keys, glyph, { label: say(this.state.copy, 'notFound.cta'), href: '/' });
    this.showProgress(null);
    this.current = null;
    this.asking = null;
    this.screenCard.replaceChildren(view.root);
    this.showOnly(this.screenCard);
    enter(this.screenCard);
    view.focus();
  }

  resumeCode(email: string): void {
    this.endgame.showCode(email, null);
  }
}

function sessionStore(): SurveyStore {
  try {
    return globalThis.sessionStorage;
  } catch {
    const memory = new Map<string, string>();
    return {
      getItem: (name) => memory.get(name) ?? null,
      setItem: (name, value) => {
        memory.set(name, value);
      },
      removeItem: (name) => {
        memory.delete(name);
      },
    };
  }
}

function fatal(copy: SurveyCopy, retry: () => void): void {
  const screen = part('#surveyScreen');
  const view = endScreen(copy, { title: 'error.title', text: 'error.text' }, 'fa-plug-circle-exclamation', { label: say(copy, 'error.retry'), onClick: retry });
  screen.replaceChildren(view.root);
  enter(screen);
  view.focus();
}

export async function startSurveyPage(): Promise<void> {
  const app = document.getElementById('surveyApp');
  if (!app) return;
  const copy = parseCopy(app.dataset.copy);
  const api = createSurveyApi(app.dataset.graphql ?? '', (url, init) => globalThis.fetch(url, init));
  const store = sessionStore();
  const address = surveyAddressFrom(globalThis.location.pathname);
  try {
    const survey = address ? await api.survey(address.code) : null;
    if (!survey) {
      const view = endScreen(copy, { title: 'notFound.title', text: 'notFound.text' }, 'fa-compass', { label: say(copy, 'notFound.cta'), href: '/' });
      part('#surveyScreen').replaceChildren(view.root);
      view.focus();
      return;
    }
    document.title = `${survey.title} | ${say(copy, 'pageTitle')}`;
    const steps = surveySteps(survey);
    const resume = loadResume(store, survey.code);
    const state = new SurveyState(survey, steps, copy, api, store);
    Object.assign(state, { answers: resume.answers, session: resume.session, submitted: resume.submitted });
    const page = new SurveyPage(state);
    if (resume.submitted?.needsCode && resume.session) return page.resumeCode(resume.submitted.email ?? '');
    const closed = closedState(survey);
    if (closed) return page.end(closedKeys(closed), 'fa-lock');
    if (firstView(store, survey.code)) api.view(survey.code).catch((error: unknown) => console.warn('survey view not counted', error));
    const step = clampStep(steps, resume.step);
    page.start(Object.keys(resume.answers).length > 0 && step > 0, step);
  } catch (error) {
    console.error('survey page', error);
    fatal(copy, () => globalThis.location.reload());
  }
}
