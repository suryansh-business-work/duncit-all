import type { ComponentType } from 'react';
import type { BookingCopy } from '../copy';
import type { ProofTimer } from './useProofTimer';
import type { WhatsAppStepProps } from './renderBookingStep';
import { useWhatsAppProof } from './useWhatsAppProof';

export interface LoadStateProps {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  loadingLabel: string;
  retryLabel: string;
}

export interface CodeEntryProps {
  copy: BookingCopy;
  /** Where the code went: the address or the number. */
  destination: string;
  /** The code itself, only where the server runs in test mode. */
  testCode: string | null;
  /** How long the code still works, and how long until another may be asked for. */
  timer: ProofTimer;
  onVerify: (code: string) => Promise<void>;
  onResend: () => void;
}

/** The surface's own loading line and code boxes, drawn by `WhatsAppProof`. */
export interface WhatsAppProofViews {
  Loading: ComponentType<LoadStateProps>;
  Code: ComponentType<CodeEntryProps>;
}

/**
 * The WhatsApp step, drawn with the surface's views: "sending" (or the refusal,
 * with a retry) while the code goes out, then the code boxes. A number or email
 * already registered is refused here, before any code is typed.
 */
export function WhatsAppProof({ views, graphqlUrl, phoneExtension, phoneNumber, email, copy, onVerified }: Readonly<WhatsAppStepProps & { views: WhatsAppProofViews }>) {
  const { Loading, Code } = views;
  const { sending, error, testCode, timer, send, verify, destination } = useWhatsAppProof(graphqlUrl, phoneExtension, phoneNumber, email, copy, onVerified);

  if (sending || error) {
    return <Loading loading={sending} error={error} onRetry={send} loadingLabel={copy.sending} retryLabel={copy.retry} />;
  }
  return <Code copy={copy} destination={destination} testCode={testCode} timer={timer} onVerify={verify} onResend={send} />;
}
