import type { ComponentType, ReactNode } from 'react';
import type { CaptchaCopy } from '@duncit/captcha';
import type { CrmSurveyAnswers } from '@duncit/utils';
import { fill, type BookingCopy } from '../copy';
import type { CategoryScope, ContactDetails, Step } from '../flow';
import type { ActiveSurvey, Booking, EmailProof, MeetingKind, SignupPolicy } from '../operations';
import type { BookingFlowApi } from './useBookingFlow';

/**
 * The props every booking view takes, declared once: the Tailwind island and
 * the MUI page each draw these screens in their own toolkit, from the same
 * contract.
 */

export interface StepFrameProps {
  heading: string;
  text?: string;
  /** Shown as a Back button when the step has one before it. */
  onBack?: (() => void) | null;
  backLabel: string;
  children: ReactNode;
}

export interface ProgressProps {
  steps: readonly Step[];
  current: number;
  copy: BookingCopy;
}

export interface DoneStepProps {
  booking: Booking;
  slot: string;
  email: string;
  copy: BookingCopy;
  /** The Duncit web app, where an account that exists now can sign in. */
  appUrl: string;
  homeUrl: string;
}

export interface CategoryStepProps {
  graphqlUrl: string;
  copy: BookingCopy;
  initial: CategoryScope;
  submitting: boolean;
  onContinue: (scope: CategoryScope) => void;
}

export interface SurveyStepProps {
  survey: ActiveSurvey;
  answers: CrmSurveyAnswers;
  onAnswers: (answers: CrmSurveyAnswers) => void;
  onContinue: () => void;
  /** Leaves the survey from its first section. */
  onBack: (() => void) | null;
  copy: BookingCopy;
}

export interface SlotStepProps {
  graphqlUrl: string;
  kind: MeetingKind;
  value: string;
  /** Shown above the grid when the last pick was taken by someone else meanwhile. */
  notice: string | null;
  onPick: (startAt: string) => void;
  copy: BookingCopy;
}

export interface DetailsStepProps {
  graphqlUrl: string;
  kind: MeetingKind;
  copy: BookingCopy;
  initial: ContactDetails | null;
  notice?: string | null;
  onSubmit: (details: ContactDetails) => void;
}

export interface EmailStepProps {
  graphqlUrl: string;
  name: string;
  email: string;
  copy: BookingCopy;
  captchaCopy: CaptchaCopy;
  onVerified: (proof: EmailProof) => void;
}

export interface WhatsAppStepProps {
  graphqlUrl: string;
  phoneExtension: string;
  phoneNumber: string;
  email: string;
  copy: BookingCopy;
  onVerified: (whatsappToken: string) => void;
}

export interface PolicyConsentProps {
  policies: readonly SignupPolicy[];
  /** The accepted policy ids (the form's `accepted_policy_ids`). */
  value: readonly string[];
  onChange: (ids: string[]) => void;
  copy: BookingCopy;
}

/** What a step's body needs from the booking around it. */
export interface StepContext {
  kind: MeetingKind;
  graphqlUrl: string;
  copy: BookingCopy;
  captchaCopy: CaptchaCopy;
  flowApi: BookingFlowApi;
  /** The way back from a step, or null where there is none. */
  back: (from: Step) => (() => void) | null;
}

/** The surface's own drawing of each step, handed to `renderBookingStep`. */
export interface BookingStepViews {
  Frame: ComponentType<StepFrameProps>;
  Category: ComponentType<CategoryStepProps>;
  Survey: ComponentType<SurveyStepProps>;
  Slot: ComponentType<SlotStepProps>;
  Details: ComponentType<DetailsStepProps>;
  Email: ComponentType<EmailStepProps>;
  WhatsApp: ComponentType<WhatsAppStepProps>;
}

/**
 * The body of one booking step, framed with its heading and back button, drawn
 * with the surface's own views. A step whose data has not arrived yet (no
 * survey, no details) renders nothing, and so does `done`, which the booking
 * renders on its own.
 */
export function renderBookingStep(step: Step, ctx: StepContext, views: BookingStepViews): ReactNode {
  const { kind, graphqlUrl, copy, captchaCopy, flowApi, back } = ctx;
  const { Frame, Category, Survey, Slot, Details, Email, WhatsApp } = views;
  const { flow, busy, notice } = flowApi;
  const details = flow.details;
  const frame = (heading: string, text: string | undefined, body: ReactNode) => (
    <Frame key={step} heading={heading} text={text} onBack={back(step)} backLabel={copy.back}>
      {body}
    </Frame>
  );

  switch (step) {
    case 'category':
      return frame(copy.categoryHeading, copy.categoryText, <Category graphqlUrl={graphqlUrl} copy={copy} initial={flow.scope} submitting={busy} onContinue={flowApi.onCategory} />);
    case 'survey':
      return flow.survey ? (
        <Survey key="survey" survey={flow.survey} answers={flow.answers} onAnswers={flowApi.onAnswers} onContinue={flowApi.onSurveyDone} onBack={back('survey')} copy={copy} />
      ) : null;
    case 'slot':
      return frame(copy.slotHeading, copy.slotText, <Slot graphqlUrl={graphqlUrl} kind={kind} value={flow.slot} notice={notice} onPick={flowApi.onSlot} copy={copy} />);
    case 'details':
      return frame(copy.detailsHeading, undefined, <Details graphqlUrl={graphqlUrl} kind={kind} copy={copy} initial={details} notice={notice} onSubmit={flowApi.onDetails} />);
    case 'email':
      return details
        ? frame(copy.emailHeading, undefined, <Email graphqlUrl={graphqlUrl} name={details.name} email={details.email} copy={copy} captchaCopy={captchaCopy} onVerified={flowApi.onEmailVerified} />)
        : null;
    case 'whatsapp':
      return details
        ? frame(
            copy.whatsappHeading,
            fill(copy.whatsappText, { phone: `${details.phone_extension} ${details.phone_number}` }),
            <WhatsApp graphqlUrl={graphqlUrl} phoneExtension={details.phone_extension} phoneNumber={details.phone_number} email={details.email} copy={copy} onVerified={flowApi.onWhatsAppVerified} />,
          )
        : null;
    default:
      return null;
  }
}
