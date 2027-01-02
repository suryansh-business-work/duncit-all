import { Stack } from '@mui/material';
import { PINNED_BAR_ROOM } from '../components/PinnedBottomBar';
import StudioPageHeader from '../components/StudioPageHeader';
import { useTranslation } from '../i18n/useTranslation';
import AddressBookSection from './account-page/AddressBookSection';

/** Address Book — the user's saved delivery addresses, now a standalone page
 * reachable from the sidebar Shop section (previously embedded in the Account
 * page). mWeb twin of the mobile AddressBookScreen. */
export default function AddressBookPage() {
  const { t } = useTranslation();
  return (
    <Stack spacing={2} sx={{ maxWidth: 720, mx: 'auto', pb: PINNED_BAR_ROOM }} data-testid="address-book-screen">
      <StudioPageHeader title={t('mweb.addressBook.addressBook')} />
      <AddressBookSection />
    </Stack>
  );
}
