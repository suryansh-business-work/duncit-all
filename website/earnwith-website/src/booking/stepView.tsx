import type { ReactNode } from 'react';
import type { CaptchaCopy } from '@duncit/captcha';
import { CategoryStep } from './CategoryStep';
import { fill, type BookingCopy } from './copy';
import { DetailsForm } from './details';
import type { Step } from './flow';
import type { MeetingKind } from './operations';
import { SlotStep } from './SlotStep';
import { StepFrame } from './StepFrame';
import { SurveyStep } from './SurveyStep';
import type { BookingFlowApi } from './useBookingFlow';
import { EmailStep } from './verify/EmailStep';
import { WhatsAppStep } from './verify/WhatsAppStep';

export interface StepContext {
  kind: MeetingKind;
  graphqlUrl: string;
  mainSiteUrl: string;
  copy: BookingCopy;
  captchaCopy: CaptchaCopy;
  flowApi: BookingFlowApi;
  /** The way back from a step, or null where there is none. */
  back: (from: Step) => (() => void) | null;
}

/**
 * The body of one booking step, framed with its heading and back link. A step
 * whose data has not arrived yet (no survey, no details) renders nothing, and
 * so does `done`, which the booking renders on its own.
 */
export function renderStep(step: Step, ctx: StepContext): ReactNode {
  const { kind, graphqlUrl, mainSiteUrl, copy, captchaCopy, flowApi, back } = ctx;
  const { flow, busy, notice } = flowApi;
  const details = flow.details;
  const frame = (heading: string, text: string | undefined, body: ReactNode) => (
    <StepFrame key={step} heading={heading} text={text} onBack={back(step)} backLabel={copy.back}>
      {body}
    </StepFrame>
  );

  switch (step) {
    case 'category':
      return frame(copy.categoryHeading, copy.categoryText, <CategoryStep graphqlUrl={graphqlUrl} copy={copy} initial={flow.scope} submitting={busy} onContinue={flowApi.onCategory} />);
    case 'survey':
      return flow.survey ? (
        <SurveyStep key="survey" survey={flow.survey} answers={flow.answers} onAnswers={flowApi.onAnswers} onContinue={flowApi.onSurveyDone} onBack={back('survey')} copy={copy} />
      ) : null;
    case 'slot':
      return frame(copy.slotHeading, copy.slotText, <SlotStep graphqlUrl={graphqlUrl} kind={kind} value={flow.slot} notice={notice} onPick={flowApi.onSlot} copy={copy} />);
    case 'details':
      return frame(copy.detailsHeading, undefined, <DetailsForm graphqlUrl={graphqlUrl} mainSiteUrl={mainSiteUrl} copy={copy} initial={details} onSubmit={flowApi.onDetails} />);
    case 'email':
      return details
        ? frame(copy.emailHeading, undefined, <EmailStep graphqlUrl={graphqlUrl} name={details.name} email={details.email} copy={copy} captchaCopy={captchaCopy} onVerified={flowApi.onEmailVerified} />)
        : null;
    case 'whatsapp':
      return details
        ? frame(
            copy.whatsappHeading,
            fill(copy.whatsappText, { phone: `${details.phone_extension} ${details.phone_number}` }),
            <WhatsAppStep graphqlUrl={graphqlUrl} phoneExtension={details.phone_extension} phoneNumber={details.phone_number} email={details.email} copy={copy} onVerified={flowApi.onWhatsAppVerified} />,
          )
        : null;
    default:
      return null;
  }
}
