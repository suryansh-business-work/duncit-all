import { AccountTab } from '@/studio/screens/AccountTab';
import { StudioTabScreen } from '@studio/components/StudioTabScreen';

/** The shared studio Account tab, in this app's frame. */
export function AccountTabScreen() {
  return (
    <StudioTabScreen testID="studio-account-screen">
      <AccountTab />
    </StudioTabScreen>
  );
}
