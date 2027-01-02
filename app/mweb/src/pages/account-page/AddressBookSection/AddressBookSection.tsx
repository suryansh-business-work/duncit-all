import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { AddressForm, type AddressFormValues, type UserAddress } from '../address-book-form';
import { useTranslation } from '../../../i18n/useTranslation';
import PinnedBottomBar from '../../../components/PinnedBottomBar';
import { DELETE_MY_ADDRESS, MY_ADDRESSES, SAVE_MY_ADDRESS } from './queries';
import SwipeToDelete from '../../../components/motion/SwipeToDelete';
import AddressCard from './AddressCard';
import { RISE_CHILDREN_SX } from '../../../components/motion/riseChildren';

/** Address Book — the user's saved delivery addresses, selectable at checkout.
 * A card each, with Add pinned to the foot. Add/edit via the RHF+Zod dialog. */
export default function AddressBookSection() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<any>(MY_ADDRESSES, {
    fetchPolicy: 'cache-and-network',
  });
  const [saveAddress, { loading: saving }] = useMutation<any>(SAVE_MY_ADDRESS);
  const [deleteAddress] = useMutation<any>(DELETE_MY_ADDRESS);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<UserAddress | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const addresses: UserAddress[] = data?.myAddresses ?? [];

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (address: UserAddress) => {
    setEditing(address);
    setFormOpen(true);
  };

  const submit = async (values: AddressFormValues) => {
    setNotice(null);
    try {
      await saveAddress({ variables: { id: editing?.id ?? null, input: values } });
      setFormOpen(false);
      await refetch();
    } catch (e: any) {
      setNotice(e.message ?? 'Could not save the address');
    }
  };

  const remove = async (address: UserAddress) => {
    setNotice(null);
    try {
      await deleteAddress({ variables: { id: address.id } });
      await refetch();
    } catch (e: any) {
      setNotice(e.message ?? 'Could not delete the address');
    }
  };

  return (
    <Stack data-testid="address-book-section" spacing={1.5} sx={RISE_CHILDREN_SX}>
      {error && <Alert data-testid="address-error" severity="error">{error.message}</Alert>}
      {notice && <Alert data-testid="address-book-notice" severity="error" onClose={() => setNotice(null)}>{notice}</Alert>}
      {!loading && addresses.length === 0 && (
        <Card sx={{ p: 2.5 }}>
          <Typography data-testid="address-book-empty" variant="body2" sx={{ color: 'text.secondary', textAlign: 'center' }}>
            {t('mweb.addressBook.saveHint')}
          </Typography>
        </Card>
      )}
      {addresses.map((address) => (
        <SwipeToDelete key={address.id} testId={`address-swipe-${address.id}`} onDelete={() => remove(address)}>
          <AddressCard address={address} onEdit={() => openEdit(address)} onDelete={() => remove(address)} />
        </SwipeToDelete>
      ))}
      <AddressForm
        open={formOpen}
        title={editing ? t('mweb.addressBook.editAddress') : t('mweb.account.addAddress')}
        initial={editing}
        saving={saving}
        onCancel={() => setFormOpen(false)}
        onSubmit={submit}
      />
      <PinnedBottomBar testId="address-book-bar">
        <DuncitButton data-testid="address-add" size="large" fullWidth variant="contained" startIcon={<AddIcon />} onClick={openAdd}>
          {t('mweb.account.addAddress')}
        </DuncitButton>
      </PinnedBottomBar>
    </Stack>
  );
}
