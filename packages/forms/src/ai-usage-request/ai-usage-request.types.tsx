import type { AiLimitNotice, AiLimitsTranslate, AiUsageRequestInput, MyAiUsageView } from '@duncit/utils';

export interface AiUsageRequestFormProps {
  t: AiLimitsTranslate;
  /** Sends the request; a rejection is shown in the form. */
  onSubmit: (input: AiUsageRequestInput) => Promise<void>;
  onCancel: () => void;
  onSent: () => void;
  /** The message to show for a failed send. */
  errorText: (error: unknown) => string;
}

export interface AiUsageRequestDialogProps extends Omit<AiUsageRequestFormProps, 'onSent' | 'onCancel'> {
  onClose: () => void;
}

export interface AiLimitDialogProps extends AiUsageRequestDialogProps {
  /** Why AI said no. */
  notice: AiLimitNotice;
  /** The day and time in the surface's own format. */
  formatDateTime: (iso: string) => string;
  /** Opens the person's own AI usage page; left out where there is none to open. */
  onSeeUsage?: () => void;
}

/** The "limit reached" dialog with its opening built in; the surface gives its copy, clock and request. */
export type AiLimitHostProps = Omit<AiLimitDialogProps, 'notice' | 'onClose'>;

/** The whole AI usage section; the surface gives its copy, clock, data and request. */
export interface AiUsageSectionProps extends Omit<AiUsageRequestFormProps, 'onSent' | 'onCancel'> {
  usage: MyAiUsageView | undefined;
  loading: boolean;
  onRetry: () => void;
  formatDateTime: (iso: string) => string;
}

export interface AiUsagePanelProps {
  t: AiLimitsTranslate;
  usage: MyAiUsageView;
  formatDateTime: (iso: string) => string;
  /** Opens the request form. */
  onRequest: () => void;
}
