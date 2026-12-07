import type { ReactNode } from 'react';
import { CategoryStep } from './CategoryStep';
import type { Step } from '@duncit/earn-meeting';
import { DetailsForm } from './details';
import { SlotStep } from './SlotStep';
import { StepFrame } from './StepFrame';
import { SurveyStep } from './SurveyStep';
import { renderBookingStep, type BookingStepViews, type StepContext } from '@duncit/earn-meeting/react';
import { EmailStep } from './verify/EmailStep';
import { WhatsAppStep } from './verify/WhatsAppStep';

/** The island's Tailwind drawing of each step; which step shows, and with what, is the shared booking's call. */
const VIEWS: BookingStepViews = { Frame: StepFrame, Category: CategoryStep, Survey: SurveyStep, Slot: SlotStep, Details: DetailsForm, Email: EmailStep, WhatsApp: WhatsAppStep };

export const renderStep = (step: Step, ctx: StepContext): ReactNode => renderBookingStep(step, ctx, VIEWS);
