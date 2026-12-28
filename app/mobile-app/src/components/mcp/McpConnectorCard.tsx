import { Text, XStack } from 'tamagui';
import { mcpConnectorCopy, mcpSnippets, type PartnerMcpConnectorView } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import { McpBulletList } from './McpBulletList';
import { McpSnippetBlock } from './McpSnippetBlock';

interface Props {
  connector: PartnerMcpConnectorView;
  onSeePlans: () => void;
}

/**
 * One studio connector: how to add it to an AI app, or why it is locked, what
 * it manages and what to ask it. MUI twin: McpConnectorCard in @duncit/ui.
 */
export function McpConnectorCard({ connector, onSeePlans }: Readonly<Props>) {
  const { t } = useTranslation();
  const copy = mcpConnectorCopy(connector.key);
  const byPlan = connector.locked_reason === 'PLAN';
  const testID = `mcp-connector-${connector.key}`;
  return (
    <SurfaceCard gap={16} testID={testID}>
      <XStack alignItems="center" justifyContent="space-between" gap={12}>
        <Text role="heading" flex={1} fontSize={17} fontWeight="700" color="$color">
          {copy ? t(copy.titleKey) : connector.label}
        </Text>
        <Text fontSize={13} color="$muted">
          {t('partners.mcp.toolCount', { vars: { count: connector.tool_count } })}
        </Text>
      </XStack>
      {connector.accessible ? (
        mcpSnippets(connector.key, connector.url).map((snippet) => (
          <McpSnippetBlock key={snippet.id} snippet={snippet} testID={`${testID}-${snippet.id}`} />
        ))
      ) : (
        <Text testID={`${testID}-locked`} fontSize={14} color="$color">
          {t(byPlan ? 'partners.mcp.lockedPlan' : 'partners.mcp.lockedFlag')}
        </Text>
      )}
      {byPlan ? (
        <DuncitButton
          testID={`${testID}-plans`}
          label={t('partners.mcp.seePlans')}
          onPress={onSeePlans}
        />
      ) : null}
      {copy ? (
        <>
          <McpBulletList titleKey="partners.mcp.manageTitle" keys={copy.manageKeys} />
          <McpBulletList titleKey="partners.mcp.promptsTitle" keys={copy.promptKeys} />
        </>
      ) : null}
    </SurfaceCard>
  );
}
