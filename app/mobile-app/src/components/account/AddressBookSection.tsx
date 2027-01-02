import { useCallback, useEffect, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { spacing } from '@duncit/auth-tokens';

import { SwipeToDelete } from '@/animations/SwipeToDelete';
import {
  AddressFormSheet,
  blankAddressValues,
  type AddressFormValues,
} from '@/components/account/AddressFormSheet';
import {
  DeleteMyAddressDocument,
  MyAddressesDocument,
  SaveMyAddressDocument,
} from '@/graphql/address-book';
import { DuncitButton } from '@/components/DuncitButton';
import { PinnedBottomBar } from '@/components/PinnedBottomBar';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { SurfaceCard } from '@/components/SurfaceCard';
import { PAGE_CONTENT } from '@/components/ui-standard';
import { graphqlRequest } from '@/services/graphql.client';
import { useMeasuredHeight } from '@/hooks/useMeasuredHeight';
import { useThemeColors } from '@/hooks/useThemeColors';
import { toErrorMessage } from '@/utils/errors';
import { useTranslation } from '@/hooks/useTranslation';
import { AddressCard } from './AddressCard';

type UserAddress = ResultOf<typeof MyAddressesDocument>['myAddresses'][number];

/** Address Book — saved delivery addresses, selectable at checkout: a card
 * each, with Add pinned to the foot. RN twin of mWeb's AddressBookSection. */
export function AddressBookSection() {
  const { t } = useTranslation();
  const { onPrimary } = useThemeColors();
  const barRoom = useMeasuredHeight();
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<UserAddress | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await graphqlRequest(MyAddressesDocument, undefined, { auth: true });
      setAddresses(data.myAddresses);
    } catch (e) {
      setError(toErrorMessage(e, 'Could not load your addresses.'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (values: AddressFormValues) => {
    setSaving(true);
    setError('');
    try {
      await graphqlRequest(
        SaveMyAddressDocument,
        { id: editing?.id ?? null, input: values },
        { auth: true },
      );
      setFormOpen(false);
      await load();
    } catch (e) {
      setError(toErrorMessage(e, 'Could not save the address.'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (address: UserAddress) => {
    setError('');
    try {
      await graphqlRequest(DeleteMyAddressDocument, { id: address.id }, { auth: true });
      await load();
    } catch (e) {
      setError(toErrorMessage(e, 'Could not delete the address.'));
    }
  };

  return (
    <>
      <RefreshScrollView
        flex={1}
        contentContainerStyle={{
          ...PAGE_CONTENT,
          paddingBottom: spacing.xxl + barRoom.height,
        }}
        showsVerticalScrollIndicator={false}
      >
        <YStack testID="address-book-section" gap={spacing.cardGap}>
          {error ? (
            <Text testID="address-error" role="alert" fontSize={12} color="$danger">
              {error}
            </Text>
          ) : null}
          {addresses.length === 0 ? (
            <SurfaceCard padding={20}>
              <Text testID="address-book-empty" fontSize={14} color="$muted" textAlign="center">
                {t('mweb.addressBook.saveHint')}
              </Text>
            </SurfaceCard>
          ) : null}
          {addresses.map((address) => (
            <SwipeToDelete
              key={address.id}
              testID={`address-swipe-${address.id}`}
              onDelete={() => remove(address)}
            >
              <AddressCard
                address={address}
                onEdit={() => {
                  setEditing(address);
                  setFormOpen(true);
                }}
                onDelete={() => remove(address)}
              />
            </SwipeToDelete>
          ))}
        </YStack>
      </RefreshScrollView>
      <PinnedBottomBar testID="address-book-bar" onLayout={barRoom.onLayout}>
        <YStack flex={1}>
          <DuncitButton
            testID="address-add"
            label={t('mweb.account.addAddress')}
            size="lg"
            fullWidth
            icon={<MaterialIcons name="add" size={18} color={onPrimary} />}
            onPress={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          />
        </YStack>
      </PinnedBottomBar>
      <AddressFormSheet
        open={formOpen}
        title={editing ? t('mweb.addressBook.editAddress') : t('mweb.account.addAddress')}
        initial={editing ? { ...blankAddressValues, ...editing } : null}
        saving={saving}
        onCancel={() => setFormOpen(false)}
        onSubmit={submit}
      />
    </>
  );
}
