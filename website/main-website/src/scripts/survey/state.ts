/**
 * What the survey page knows while a visitor answers, shared by the screens
 * (page.ts) and the ending (endgame.ts): the survey, the answers, the
 * response it started, and how to remember all of it for a reload.
 */
import type { PublicSurvey, SurveyAnswers, SurveyApi, SurveySession } from '../../lib/survey/api';
import type { SurveyCopy } from '../../lib/survey/copy';
import type { SurveyStep } from '../../lib/survey/flow';
import { saveResume, type SurveyResume, type SurveyStore } from '../../lib/survey/session';
import { trackingFrom } from '../../lib/survey/tracking';

export class SurveyState {
  answers: SurveyAnswers = {};
  session: SurveySession | null = null;
  step = 0;
  submitted: SurveyResume['submitted'] = null;
  /** What the API refused on submit, per question, until the answer changes. */
  serverErrors: Record<string, string> = {};
  private starting: Promise<SurveySession> | null = null;

  constructor(
    readonly survey: PublicSurvey,
    readonly steps: SurveyStep[],
    readonly copy: SurveyCopy,
    readonly api: SurveyApi,
    readonly store: SurveyStore
  ) {}

  remember(): void {
    saveResume(this.store, this.survey.code, { session: this.session, answers: this.answers, step: this.step, submitted: this.submitted });
  }

  /** The response, started on first need; one start however many callers ask at once. */
  ensureSession(): Promise<SurveySession> {
    if (this.session) return Promise.resolve(this.session);
    this.starting ??= this.api
      .start(
        this.survey.code,
        trackingFrom({
          search: globalThis.location.search,
          referrer: document.referrer,
          origin: globalThis.location.origin,
          width: globalThis.innerWidth,
          userAgent: navigator.userAgent,
          locale: navigator.language,
        })
      )
      .then((session) => {
        this.session = session;
        this.remember();
        return session;
      })
      .finally(() => {
        this.starting = null;
      });
    return this.starting;
  }

  /** The API no longer knows the response (its token was lost or it was deleted): the next save starts a new one. */
  dropSession(): void {
    this.session = null;
    this.remember();
  }
}
