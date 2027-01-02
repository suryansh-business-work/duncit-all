import type { ComponentType, ReactNode } from 'react';
import type { BrandStepState } from '@duncit/utils';
import type { BrandStepProblems } from '@duncit/forms/schemas';
import type { BrandStepActionsProps } from './BrandStepActions';

/** What an app's own drawing of the wizard is handed. The wizard keeps the data, the saves and the rules. */
export interface BrandWizardFrameProps {
  title: string;
  /** The alert the brand's status earns (no progress line: the frame draws its own). */
  status: ReactNode;
  percent: number;
  activeStep: number;
  states: BrandStepState[];
  /** What is wrong on each step. */
  problems: BrandStepProblems;
  /** A locked brand is read-only, so every step may be opened. */
  locked: boolean;
  onJump: (index: number) => void;
  /** The open step's fields. */
  body: ReactNode;
  /** What the open step's buttons do and when they are off. */
  actions: BrandStepActionsProps;
  /** Deactivate and delete, once the brand exists. */
  dangerZone: ReactNode;
}

export type BrandWizardFrameComponent = ComponentType<BrandWizardFrameProps>;
