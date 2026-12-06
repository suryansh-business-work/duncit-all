import { crmSurveyAnswer, crmToggleSurveyOption, type CrmSurveyAnswers, type CrmSurveyFieldAnswer } from '@duncit/utils';
import type { BookingCopy } from './copy';
import type { SurveyQuestion } from './operations';
import { FIELD, LABEL } from './ui';

interface Props {
  question: SurveyQuestion;
  answers: CrmSurveyAnswers;
  onChange: (qid: string, answer: CrmSurveyFieldAnswer) => void;
  copy: BookingCopy;
  invalid: boolean;
}

const OPTION =
  'flex cursor-pointer items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-sm font-semibold text-ink transition hover:border-primary has-checked:border-primary-fill has-checked:bg-primary-light has-focus-visible:outline-3 has-focus-visible:outline-primary';

/** One survey question, as the apps' stepper asks it: options as cards, free text as a field. */
export function SurveyField({ question, answers, onChange, copy, invalid }: Readonly<Props>) {
  const answer = crmSurveyAnswer(answers, question.qid);
  const id = `q-${question.qid}`;
  const label = `${question.label}${question.required ? ' *' : ''}`;
  const help = question.help ? (
    <p id={`${id}-help`} className="mb-2 text-sm text-ink-soft">
      {question.help}
    </p>
  ) : null;
  const describedBy = question.help ? `${id}-help` : undefined;

  if (question.type === 'MCQ') {
    const type = question.multi ? 'checkbox' : 'radio';
    return (
      <fieldset aria-invalid={invalid} aria-describedby={describedBy}>
        <legend className={LABEL}>{label}</legend>
        {help}
        <p className="mb-2 text-xs text-ink-soft">{question.multi ? copy.chooseMany : copy.chooseOne}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {question.options.map((option) => (
            <label key={option} className={OPTION}>
              <input
                type={type}
                name={id}
                value={option}
                className="accent-primary-fill"
                checked={question.multi ? answer.values.includes(option) : answer.value === option}
                onChange={() => onChange(question.qid, question.multi ? crmToggleSurveyOption(answer, option) : { value: option, values: [] })}
              />
              {option}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  const common = {
    id,
    className: FIELD,
    value: answer.value,
    placeholder: copy.answerPlaceholder,
    required: question.required,
    'aria-invalid': invalid,
    'aria-describedby': describedBy,
    onChange: (event: { target: { value: string } }) => onChange(question.qid, { value: event.target.value, values: [] }),
  };
  return (
    <div>
      <label className={LABEL} htmlFor={id}>
        {label}
      </label>
      {help}
      {question.type === 'TEXTAREA' ? <textarea rows={4} maxLength={2000} {...common} /> : <input type="text" maxLength={500} {...common} />}
    </div>
  );
}
