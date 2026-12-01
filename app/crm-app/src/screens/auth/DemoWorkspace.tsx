import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { RADII } from '@/constants/design';
import { demoServer } from '@/constants/config';
import { CrmAppDemoServerDocument } from '@/graphql/auth';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { useAuthStore } from '@/stores/auth.store';

const NO_VARS = {};
const SCOPE = 'crm-app/DemoWorkspace';

/** Says, above the form, that this sign-in is for the sample data. */
export function DemoNotice() {
  const { t } = useTranslation();
  const theme = useTheme();
  const leaveDemo = useAuthStore((s) => s.leaveDemo);
  return (
    <YStack gap="$2" testID="demo-notice">
      <XStack
        role="status"
        gap="$2"
        alignItems="flex-start"
        backgroundColor="$infoSoft"
        borderRadius={RADII.sm}
        padding="$3"
      >
        <MaterialIcons
          name="science"
          size={20}
          color={theme.color?.val}
          accessibilityElementsHidden
        />
        <Text flex={1} fontWeight="600">
          {t('crmApp.demo.notice')}
        </Text>
      </XStack>
      <DuncitButton
        label={t('crmApp.demo.leave')}
        onPress={() => fireAndForget(leaveDemo(), logs.crmApp, SCOPE, 'leaveDemo')}
        variant="outline"
        fullWidth
        testID="demo-leave"
      />
    </YStack>
  );
}

/** The way in, shown only while the server names a demo workspace. */
export function DemoLink() {
  const { t } = useTranslation();
  const enterDemo = useAuthStore((s) => s.enterDemo);
  const { data } = useGqlQuery(CrmAppDemoServerDocument, NO_VARS);
  const url = demoServer(data?.publicClientConfig?.crm_demo_server_url);
  if (!url) return null;
  return (
    <Text
      role="button"
      color="$muted"
      fontSize="$3"
      fontWeight="600"
      alignSelf="center"
      onPress={() => fireAndForget(enterDemo(url), logs.crmApp, SCOPE, 'enterDemo')}
      testID="demo-enter"
    >
      {t('crmApp.demo.open')}
    </Text>
  );
}
