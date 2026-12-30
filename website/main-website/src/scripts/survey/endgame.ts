/**
 * The end of a survey: the finish form (the human check, and the email of an
 * email-verified survey), the code that proves the email, and the thanks.
 *
 * The answers are saved the moment the finish form goes through. The code
 * only proves the email, so a person who never types it still leaves their
 * answers behind, and the code screen says so.
 */
import { captchaFieldsFrom, reloadCaptcha, showCaptchaFailure } from '@duncit/captcha';
import { OTP_6 } from '@duncit/regex';
import { createOtpTimer, otpCopyT, otpExpiryText, otpResendText, type OtpTimerCopy } from '@duncit/utils';
import { SURVEY_TEXT_LIMITS, isEmailAddress, surveyProblems, toAnswerInputs } from '../../lib/survey/answers';
import { SurveyApiError, type SurveyOtp } from '../../lib/survey/api';
import { problemText, say } from '../../lib/survey/copy';
import { firstStepOf, safeCta } from '../../lib/survey/flow';
import { clearResume } from '../../lib/survey/session';
import { celebrate } from './celebrate';
import { el, enter, icon, nudge, report } from './dom';
import type { SurveyState } from './state';

export interface EndgameHooks {
  /** Back to a question screen (the API or the check found a problem there). */
  goTo: (step: number) => void;
  /** Every card hidden but the one given. */
  showOnly: (card: HTMLElement) => void;
  /** The survey stopped taking answers while the visitor was on it. */
  closed: () => void;
  progress: (percent: number | null) => void;
}

const q = <T extends Element>(root: ParentNode, selector: string): T => {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`survey page is missing ${selector}`);
  return found;
};

/** A button busy with its step (or done with it), its words saying which. */
function busy(buttonEl: HTMLButtonElement, on: boolean, label: string): void {
  buttonEl.disabled = on;
  buttonEl.setAttribute('aria-busy', on ? 'true' : 'false');
  q<HTMLElement>(buttonEl, '[data-label]').textContent = label;
}

export class Endgame {
  private readonly finish = q<HTMLFormElement>(document, '#surveyFinish');
  private readonly code = q<HTMLFormElement>(document, '#surveyCode');
  private readonly thanks = q<HTMLElement>(document, '#surveyThanks');
  private readonly expiry = q<HTMLElement>(this.code, '[data-survey-code-expiry]');
  private readonly timer = createOtpTimer();
  private readonly timerT = otpCopyT(JSON.parse(String(this.expiry.dataset.copy)) as OtpTimerCopy);

  constructor(
    private readonly state: SurveyState,
    private readonly hooks: EndgameHooks
  ) {
    this.timer.subscribe(() => this.drawClocks());
    this.finish.addEventListener('submit', (event) => {
      event.preventDefault();
      this.submit().catch(report('survey submit'));
    });
    q<HTMLButtonElement>(this.finish, '[data-survey-finish-back]').addEventListener('click', () => hooks.goTo(state.steps.length - 2));
    this.code.addEventListener('submit', (event) => {
      event.preventDefault();
      this.verify().catch(report('survey verify'));
    });
    q<HTMLButtonElement>(this.code, '[data-survey-code-resend]').addEventListener('click', () => {
      this.resend().catch(report('survey resend'));
    });
    q<HTMLButtonElement>(this.code, '[data-survey-code-later]').addEventListener('click', () => this.showThanks(false));
  }

  private text(selector: string, root: ParentNode, value: string): void {
    q<HTMLElement>(root, selector).textContent = value;
  }

  showFinish(): void {
    const auth = this.state.survey.mode === 'AUTH';
    q<HTMLElement>(this.finish, '[data-survey-auth-fields]').hidden = !auth;
    this.text('[data-survey-finish-text]', this.finish, say(this.state.copy, auth ? 'finish.auth' : 'finish.unauth'));
    this.text('[data-survey-finish-error]', this.finish, '');
    this.hooks.showOnly(this.finish);
    // A code picture from when the page opened may have expired by now.
    reloadCaptcha(this.finish);
    enter(this.finish);
    const first = auth ? q<HTMLInputElement>(this.finish, 'input[name="email"]') : q<HTMLElement>(this.finish, '[data-survey-finish-title]');
    first.focus();
  }

  /** The first question the check or the API refused, with every refusal kept to show there. */
  private backToProblems(problems: Record<string, string>): boolean {
    const step = firstStepOf(this.state.steps, Object.keys(problems));
    if (step < 0) return false;
    this.state.serverErrors = problems;
    this.hooks.goTo(step);
    return true;
  }

  private detailsProblem(email: string, name: string): string | null {
    const copy = this.state.copy;
    if (name.length > SURVEY_TEXT_LIMITS.name) return say(copy, 'errors.nameTooLong', { max: SURVEY_TEXT_LIMITS.name });
    return this.state.survey.mode === 'AUTH' && !isEmailAddress(email) ? say(copy, 'errors.email') : null;
  }

  private async submit(): Promise<void> {
    const { state } = this;
    const errorLine = q<HTMLElement>(this.finish, '[data-survey-finish-error]');
    const emailError = q<HTMLElement>(this.finish, '[data-survey-email-error]');
    errorLine.textContent = '';
    emailError.textContent = '';
    const problems = surveyProblems(state.survey.questions, state.answers);
    const texts: Record<string, string> = {};
    for (const question of state.survey.questions) {
      const problem = problems[question.qid];
      if (problem) texts[question.qid] = problemText(state.copy, problem, question);
    }
    if (this.backToProblems(texts)) return;
    const email = q<HTMLInputElement>(this.finish, 'input[name="email"]').value.trim().toLowerCase();
    const name = q<HTMLInputElement>(this.finish, 'input[name="name"]').value.trim();
    const detail = this.detailsProblem(email, name);
    if (detail) {
      (name.length > SURVEY_TEXT_LIMITS.name ? errorLine : emailError).textContent = detail;
      nudge(this.finish);
      return;
    }
    const submitButton = q<HTMLButtonElement>(this.finish, '[data-survey-finish-submit]');
    busy(submitButton, true, say(state.copy, 'finish.submitting'));
    try {
      const session = await state.ensureSession();
      const auth = state.survey.mode === 'AUTH';
      const result = await state.api.submit({
        ...session,
        answers: toAnswerInputs(state.survey.questions, state.answers),
        ...(auth ? { email, ...(name ? { name } : {}) } : {}),
        ...captchaFieldsFrom(this.finish),
      });
      if (result.needs_verification) {
        const sentTo = result.email ?? email;
        state.submitted = { email: sentTo, needsCode: true };
        state.remember();
        this.showCode(sentTo, result.otp);
      } else {
        this.showThanks(false);
      }
    } catch (error) {
      this.submitFailed(error, errorLine, emailError);
    } finally {
      // A code is spent whether the answer was right or wrong.
      reloadCaptcha(this.finish);
      busy(submitButton, false, say(state.copy, 'finish.submit'));
    }
  }

  private submitFailed(error: unknown, errorLine: HTMLElement, emailError: HTMLElement): void {
    const generic = say(this.state.copy, 'errors.generic');
    if (!(error instanceof SurveyApiError)) {
      console.error('survey submit failed', error);
      errorLine.textContent = generic;
      return;
    }
    if (showCaptchaFailure(this.finish, error.errors)) return;
    if (error.fields.email) {
      emailError.textContent = say(this.state.copy, 'errors.email');
      return;
    }
    if (this.backToProblems(error.fields)) return;
    if (error.code === 'FORBIDDEN') {
      this.hooks.closed();
      return;
    }
    if (error.code === 'NOT_FOUND') this.state.dropSession();
    errorLine.textContent = error.code === 'NOT_FOUND' ? generic : error.message;
    nudge(this.finish);
  }

  showCode(email: string, otp: SurveyOtp | null): void {
    const { copy } = this.state;
    this.text('[data-survey-code-text]', this.code, say(copy, 'code.text', { email }));
    this.text('[data-survey-code-error]', this.code, '');
    this.codeNote(otp);
    // No answer to read: the page was reloaded on this screen, so nothing is known to count.
    if (otp) this.timer.sent(otp);
    this.drawClocks();
    this.hooks.progress(100);
    this.hooks.showOnly(this.code);
    enter(this.code);
    q<HTMLInputElement>(this.code, 'input[name="code"]').focus();
  }

  private codeNote(otp: SurveyOtp | null, lead = ''): void {
    const copy = this.state.copy;
    const parts = [lead];
    if (otp && !otp.sent && !otp.test_code) parts.push(say(copy, 'code.notSent'));
    if (otp?.expires_in_minutes) parts.push(say(copy, 'code.expires', { minutes: otp.expires_in_minutes }));
    if (otp?.test_code) parts.push(say(copy, 'code.testCode', { code: otp.test_code }));
    this.text('[data-survey-code-note]', this.code, parts.filter(Boolean).join(' '));
  }

  /** The expiry line and the resend button, redrawn on every tick. */
  private drawClocks(): void {
    const clock = this.timer.getSnapshot();
    const resend = q<HTMLButtonElement>(this.code, '[data-survey-code-resend]');
    this.expiry.textContent = otpExpiryText(clock, this.timerT);
    resend.disabled = clock.resendIn > 0;
    resend.textContent = otpResendText(clock, say(this.state.copy, 'code.resend'), this.timerT);
  }

  private async resend(): Promise<void> {
    const { state } = this;
    const errorLine = q<HTMLElement>(this.code, '[data-survey-code-error]');
    errorLine.textContent = '';
    try {
      const otp = await state.api.resend(await state.ensureSession());
      this.codeNote(otp, otp.sent || otp.test_code ? say(state.copy, 'code.resent') : '');
      this.timer.sent(otp);
    } catch (error) {
      this.timer.refused(error);
      errorLine.textContent = error instanceof SurveyApiError ? error.message : say(state.copy, 'errors.generic');
    }
  }

  private async verify(): Promise<void> {
    const { state } = this;
    const input = q<HTMLInputElement>(this.code, 'input[name="code"]');
    const errorLine = q<HTMLElement>(this.code, '[data-survey-code-error]');
    const value = input.value.trim();
    errorLine.textContent = '';
    if (!OTP_6.test(value)) {
      errorLine.textContent = say(state.copy, 'code.invalid');
      nudge(input);
      return;
    }
    const verifyButton = q<HTMLButtonElement>(this.code, '[data-survey-code-verify]');
    busy(verifyButton, true, say(state.copy, 'code.verifying'));
    try {
      const verified = await state.api.verify(await state.ensureSession(), value);
      if (verified) this.showThanks(true);
      else errorLine.textContent = say(state.copy, 'code.invalid');
    } catch (error) {
      errorLine.textContent = error instanceof SurveyApiError ? error.message : say(state.copy, 'errors.generic');
      nudge(input);
    } finally {
      busy(verifyButton, false, say(state.copy, 'code.verify'));
    }
  }

  showThanks(verified: boolean): void {
    const { survey, copy } = this.state;
    this.timer.clear();
    // Finished: a reload starts on the welcome again. Unverified, the code screen stays one reload away.
    if (verified || survey.mode !== 'AUTH') clearResume(this.state.store, survey.code);
    this.text('[data-survey-thanks-title]', this.thanks, survey.thank_you_title || say(copy, 'thanks.title'));
    this.text('[data-survey-thanks-text]', this.thanks, survey.thank_you_message || say(copy, 'thanks.text'));
    const note = q<HTMLElement>(this.thanks, '[data-survey-thanks-note]');
    note.hidden = survey.mode !== 'AUTH';
    q<HTMLElement>(note, 'span').textContent = say(copy, verified ? 'thanks.emailed' : 'thanks.unverified');
    const cta = safeCta(survey);
    q<HTMLElement>(this.thanks, '[data-survey-thanks-actions]').replaceChildren(
      ...(cta ? [el('a', { class: 'form-submit', text: `${cta.label} `, attrs: { href: cta.url, rel: 'noopener' } }, [icon('fa-arrow-right')])] : [])
    );
    this.hooks.progress(null);
    this.hooks.showOnly(this.thanks);
    enter(this.thanks);
    this.thanks.focus();
    celebrate(q<SVGElement>(this.thanks, '[data-survey-check]'), q<SVGPathElement>(this.thanks, '[data-survey-check-path]'), q<HTMLElement>(this.thanks, '[data-survey-confetti]'));
  }
}
