import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { heldMcpConnectors, MCP_SAFETY_KEYS } from '@duncit/utils';

import { EmptyState } from '@/components/EmptyState';
import { McpBulletList } from '@/components/mcp/McpBulletList';
import { McpConnectorCard } from '@/components/mcp/McpConnectorCard';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { DetailSkeleton } from '@/components/Skeleton';
import { StackScreen } from '@/components/StackScreen';
import { PAGE_CONTENT } from '@/components/ui-standard';
import { SurfaceCard } from '@/components/SurfaceCard';
import { usePartnerMcpConnectors } from '@/hooks/usePartnerMcpConnectors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';

/** The connectors of the studios the partner runs, or why there is none to show. */
function Connectors() {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { connectors, failed, isLoading, retry } = usePartnerMcpConnectors();
  if (isLoading) return <DetailSkeleton testID="mcp-loading" />;
  if (failed) {
    return (
      <EmptyState
        testID="mcp-error"
        icon="cloud-off"
        title={t('partners.mcp.loadFailed')}
        actionLabel={t('partners.mcp.retry')}
        onAction={() => fireAndForget(retry())}
        actionTestID="mcp-retry"
      />
    );
  }
  const held = heldMcpConnectors(connectors);
  if (held.length === 0) {
    return (
      <Text testID="mcp-empty" fontSize={14} color="$muted">
        {t('partners.mcp.empty')}
      </Text>
    );
  }
  return (
    <>
      {held.map((connector) => (
        <McpConnectorCard
          key={connector.key}
          connector={connector}
          onSeePlans={() => navigation.navigate('VenuePlans')}
        />
      ))}
    </>
  );
}

/**
 * MCP: connect Claude or ChatGPT to the studios the partner runs — in the
 * member app and every studio app, from the Studio menu. The server decides
 * what each card allows. mWeb twin: pages/mcp-page (rule 27).
 */
export function McpScreen() {
  const { t } = useTranslation();
  return (
    <StackScreen header title={t('partners.mcp.title')} testID="mcp-screen">
      <RefreshScrollView showsVerticalScrollIndicator={false}>
        <YStack {...PAGE_CONTENT} gap={spacing.lg}>
          <SurfaceCard gap={12}>
            <Text role="heading" fontSize={17} fontWeight="700" color="$color">
              {t('partners.mcp.introTitle')}
            </Text>
            <Text fontSize={14} color="$muted">
              {t('partners.mcp.intro')}
            </Text>
            <McpBulletList titleKey="partners.mcp.safetyTitle" keys={MCP_SAFETY_KEYS} />
          </SurfaceCard>
          <Connectors />
        </YStack>
      </RefreshScrollView>
    </StackScreen>
  );
}
