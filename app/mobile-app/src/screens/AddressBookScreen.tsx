import { spacing } from '@duncit/auth-tokens';

import { AddressBookSection } from '@/components/account';
import { StackScreen } from '@/components/StackScreen';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';

/** Address Book — the user's saved delivery addresses, now a standalone screen
 * reachable from the sidebar Shop section (previously embedded in Profile
 * Settings). RN twin of mWeb's /address-book page. */
export function AddressBookScreen() {
  const { t } = useTranslation();
  return (
    <StackScreen title={t('mweb.addressBook.addressBook')} testID="address-book-screen">
      <RefreshScrollView
        flex={1}
        contentContainerStyle={{ paddingTop: spacing.sm, paddingBottom: spacing.xxl }}
        showsVerticalScrollIndicator={false}
      >
        <AddressBookSection />
      </RefreshScrollView>
    </StackScreen>
  );
}
