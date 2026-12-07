import { WhatsAppProof, type WhatsAppProofViews, type WhatsAppStepProps } from '@duncit/earn-meeting/react';
import { LoadState } from '../LoadState';
import { CodeEntry } from './CodeEntry';

const VIEWS: WhatsAppProofViews = { Loading: LoadState, Code: CodeEntry };

/**
 * The WhatsApp proof, asked only when the visitor also creates their account:
 * the same signup code the apps' signup sends, drawn with this surface's
 * loading line and code boxes.
 */
export function WhatsAppStep(props: Readonly<WhatsAppStepProps>) {
  return <WhatsAppProof {...props} views={VIEWS} />;
}
