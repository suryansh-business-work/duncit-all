import { Navigate, useParams } from 'react-router';
import { AutomationBuilder } from '@duncit/automation-builder';
import { providerOfSlug, sectionPathOf } from './providers';

/** `/whatsapp/:provider/bots/:flowId` — one bot's builder; Back returns to the provider's section. */
export default function WhatsappBotBuilderPage() {
  const { provider: slug, flowId = '' } = useParams<{ provider: string; flowId: string }>();
  const provider = providerOfSlug(slug);
  if (!provider) return <Navigate to="/" replace />;
  return <AutomationBuilder key={flowId} channel="WHATSAPP" provider={provider} flowId={flowId} basePath={sectionPathOf(provider)} />;
}
