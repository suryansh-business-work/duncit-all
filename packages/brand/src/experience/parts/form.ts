import { captchaFieldsFrom, reloadCaptcha, showCaptchaFailure } from '@duncit/captcha';
import { formText } from '../../widgets/dom';
import type { ExperienceWord } from '../copy';
import { el } from '../el';
import type { Stage } from '../stage';
import { text } from '../values';
import { captcha } from './captcha';
import { checkAnswers, clean, fieldsOf, isRequired, type Answers, type FieldDef, type FieldName } from './fields';
import { LeadRefused, sendLead } from './lead';

interface Row<C extends HTMLElement = HTMLInputElement | HTMLTextAreaElement> {
  name: FieldName | 'consent';
  root: HTMLElement;
  control: C;
  error: HTMLElement;
}

const errorLine = (id: string): HTMLElement => el('p', { class: 'wx-error', id, role: 'alert' });

function fieldRow(stage: Stage, field: FieldDef): Row {
  const { copy } = stage.settings;
  const required = isRequired(field.name);
  const id = stage.id(field.name);
  const errorId = `${id}-error`;
  const attributes = { id, name: field.name, class: 'wx-input', autocomplete: field.autocomplete, maxlength: field.max, 'aria-required': String(required), 'aria-describedby': errorId };
  const control = field.type === 'textarea' ? el('textarea', { ...attributes, rows: 3 }) : el('input', { ...attributes, type: field.type });
  const error = errorLine(errorId);
  const label = el('label', { class: 'wx-label', for: id }, copy[field.label], required ? null : ` ${copy.formOptional}`);
  return { name: field.name, root: el('div', { class: 'wx-field' }, label, control, error), control, error };
}

function consentRow(stage: Stage): Row<HTMLInputElement> {
  const id = stage.id('consent');
  const errorId = `${id}-error`;
  const control = el('input', { id, type: 'checkbox', name: 'consent', class: 'wx-check', 'aria-required': 'true', 'aria-describedby': errorId });
  const error = errorLine(errorId);
  const label = el('label', { class: 'wx-consent', for: id }, control, el('span', {}, text(stage.values, 'form_consent')));
  return { name: 'consent', root: el('div', { class: 'wx-field' }, label, error), control, error };
}

/** Shows what is wrong beside each field and moves to the first; true when nothing is. */
function showErrors(stage: Stage, rows: readonly Row[], errors: Partial<Record<Row['name'], ExperienceWord>>): boolean {
  let first: Row | null = null;
  for (const row of rows) {
    const word = errors[row.name];
    row.error.textContent = word ? stage.settings.copy[word] : '';
    row.control.setAttribute('aria-invalid', String(word !== undefined));
    if (word && !first) first = row;
  }
  first?.control.focus();
  return first === null;
}

function success(stage: Stage): HTMLElement {
  const more = text(stage.values, 'form_success_body');
  return el(
    'div',
    { class: 'wx-form-done', role: 'status', tabindex: -1 },
    el('p', { class: 'wx-form-done-heading' }, text(stage.values, 'form_success_heading')),
    more ? el('p', { class: 'wx-body' }, more) : null
  );
}

/**
 * The lead form of a campaign: labelled fields, errors beside them, a consent
 * box that is always asked, the human check, and a thank-you in the form's own
 * place once it was taken.
 */
export function leadForm(stage: Stage): HTMLFormElement {
  const { values, settings } = stage;
  const fields = fieldsOf(values);
  const consent = consentRow(stage);
  const rows: Row[] = [...fields.map((field) => fieldRow(stage, field)), consent];
  const failure = errorLine(stage.id('form-error'));
  const submit = el('button', { type: 'submit', class: 'wx-btn' }, text(values, 'form_submit_label'));
  const form = el('form', { class: 'wx-form', novalidate: true, 'aria-labelledby': stage.id('heading') }, ...rows.map((row) => row.root), captcha(stage), failure, submit);

  const answersNow = (): Answers => {
    const data = new FormData(form);
    return Object.fromEntries(fields.map(({ name }) => [name, clean(name, formText(data, name))]));
  };

  const taken = () => {
    const thanks = success(stage);
    form.replaceChildren(thanks);
    thanks.focus();
    stage.convert();
  };

  const refused = (error: unknown) => {
    // When the human check was the reason it says so itself.
    const captchaSaidWhy = error instanceof LeadRefused && showCaptchaFailure(form, error.errors);
    if (captchaSaidWhy) return;
    reloadCaptcha(form);
    failure.textContent = error instanceof LeadRefused ? error.message : settings.copy.formFailed;
  };

  const busy = (on: boolean) => {
    submit.disabled = on;
    submit.textContent = on ? settings.copy.formSending : text(values, 'form_submit_label');
  };

  const send = async (): Promise<void> => {
    failure.textContent = '';
    const answers = answersNow();
    const problems: Partial<Record<Row['name'], ExperienceWord>> = { ...checkAnswers(values, answers), ...(consent.control.checked ? {} : { consent: 'formConsentRequired' }) };
    if (!showErrors(stage, rows, problems)) return;
    busy(true);
    try {
      // A preview shows what a visitor would see and sends nothing.
      if (!stage.preview) await sendLead(stage, answers, { ...captchaFieldsFrom(form) });
      taken();
    } catch (error) {
      refused(error);
    } finally {
      busy(false);
    }
  };

  stage.bag.on(form, 'focusin', () => stage.interact(), { once: true });
  stage.bag.on(form, 'submit', (event) => {
    event.preventDefault();
    if (!submit.disabled) send();
  });
  return form;
}
