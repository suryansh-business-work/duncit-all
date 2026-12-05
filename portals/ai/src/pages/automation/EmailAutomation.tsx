import { useParams } from 'react-router';
import { AutomationBuilder, AutomationFlowsList } from '@duncit/automation-builder';

/** Where the email flows live in this portal. */
export const EMAIL_FLOWS_PATH = '/automation/email';

/** Automation > Email — the email flows. Route: /automation/email */
export function EmailFlowsPage() {
  return <AutomationFlowsList channel="EMAIL" basePath={EMAIL_FLOWS_PATH} />;
}

/** One email flow in the builder. Route: /automation/email/:flowId */
export function EmailBuilderPage() {
  const { flowId } = useParams<{ flowId: string }>();
  return <AutomationBuilder key={flowId} channel="EMAIL" flowId={flowId ?? ''} basePath={EMAIL_FLOWS_PATH} />;
}
