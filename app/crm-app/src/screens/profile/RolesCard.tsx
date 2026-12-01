import { Linking } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import { portalsByRole, roleTitle } from '@duncit/utils';

import { Card } from '@/components/Card';
import { DuncitButton } from '@/components/DuncitButton';
import { StateView } from '@/components/StateView';
import { CrmAppMyPortalAccessDocument } from '@/graphql/profile';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';

const NO_VARS = {};
const SCOPE = 'crm-app/RolesCard';

/**
 * The access roles the account holds and the consoles each one opens (in the
 * browser), as the portal's header role info lists them. Roles are granted by
 * an admin, so nothing here changes them.
 */
export function RolesCard({ roles }: Readonly<{ roles: readonly string[] }>) {
  const { t } = useTranslation();
  const access = useGqlQuery(CrmAppMyPortalAccessDocument, NO_VARS);
  const portals = access.data?.myPortalAccess;
  const rows = portalsByRole(roles, portals ?? []);

  return (
    <Card title={t('shell.profile.accessRolesTitle')} testID="profile-roles">
      <Text color="$muted" fontSize="$2">
        {roles.length > 0 ? t('shell.userRoles.subtitle') : t('shell.profile.noRoles')}
      </Text>
      {rows.map((row) => (
        <YStack key={row.role} gap="$2" testID={`profile-role-${row.role}`}>
          <Text fontWeight="700">{roleTitle(row.role)}</Text>
          <XStack flexWrap="wrap" gap="$2">
            {row.portals.map((portal) => (
              <DuncitButton
                key={portal.key}
                label={portal.name}
                onPress={() =>
                  fireAndForget(Linking.openURL(portal.url), logs.crmApp, SCOPE, 'openURL')
                }
                variant="outline"
                size="sm"
                testID={`profile-role-${row.role}-${portal.key}`}
              />
            ))}
            {portals && row.portals.length === 0 ? (
              <Text color="$muted" fontSize="$2">
                {t('shell.userRoles.noPortals')}
              </Text>
            ) : null}
          </XStack>
        </YStack>
      ))}
      {portals ? null : (
        <StateView
          inline
          loading={access.loading}
          error={access.error ? t('shell.jumpToPortal.loadError') : null}
          onRetry={() => fireAndForget(access.refetch(), logs.crmApp, SCOPE, 'refetch')}
        />
      )}
    </Card>
  );
}
