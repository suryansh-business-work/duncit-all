import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Spinner, Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { BrandWizardForm } from '@/components/brand-wizard/BrandWizardForm';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { ScreenFooterProvider } from '@/components/ScreenFooter';
import { StackScreen } from '@/components/StackScreen';
import { EcommBrandStatus } from '@/generated/graphql/graphql';
import { useBrandWizard } from '@/hooks/useBrandWizard';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

function WizardPage({ id, step }: Readonly<{ id: string | null; step: string | undefined }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { record, error, reload, onSaved } = useBrandWizard(id);
  const brand = record?.brand ?? null;
  const missing = record !== null && id !== null && brand === null;
  const editing =
    brand?.status === EcommBrandStatus.Submitted || brand?.status === EcommBrandStatus.Approved
      ? 'partners.brandWizard.viewTitle'
      : 'partners.brandWizard.editTitle';
  const title = brand?.brand_name || t(id || brand ? editing : 'partners.brandWizard.newTitle');

  return (
    <StackScreen title={title} testID="brand-wizard-screen">
      <ScreenFooterProvider>
        <RefreshScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <YStack
            gap={16}
            paddingVertical={16}
            paddingHorizontal={spacing.screen}
            paddingBottom={48}
          >
            {error ? (
              <LoadErrorNotice testID="brand-wizard-load-error" message={error} onRetry={reload} />
            ) : null}
            {!record && !error ? (
              <Spinner
                role="progressbar"
                aria-label={t('mweb.a11y.loading')}
                testID="brand-wizard-loading"
                color="$primary"
              />
            ) : null}
            {missing ? (
              <Text role="alert" testID="brand-wizard-not-found" fontSize={14} color="$danger">
                {t('partners.brandWizard.notFound')}
              </Text>
            ) : null}
            {record && !missing ? (
              <BrandWizardForm
                title={title}
                brand={brand}
                accountEmail={record.accountEmail}
                openOn={step}
                onSaved={onSaved}
                onChanged={reload}
                onDeleted={() => navigation.replace('BrandList')}
                onFinish={(brandId) =>
                  brandId
                    ? navigation.replace('BrandDetails', { id: brandId })
                    : navigation.replace('BrandList')
                }
              />
            ) : null}
          </YStack>
        </RefreshScrollView>
      </ScreenFooterProvider>
    </StackScreen>
  );
}

/**
 * Brand Studio → set a brand up (/ecomm-brand/new, /ecomm-brand/:id/edit): the
 * Partner app's brand wizard, in the app. A link to another brand starts
 * afresh. mWeb twin: brand-wizard-page.
 */
export function BrandWizardScreen() {
  const { params } = useRoute<RouteProp<RootStackParamList, 'BrandWizard'>>();
  return <WizardPage key={params?.id ?? 'new'} id={params?.id ?? null} step={params?.step} />;
}
