import { Text, XStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import { AddressRowAction } from './AddressRowAction';

interface Address {
  id: string;
  label: string;
  name: string;
  phone: string;
  line1: string;
  line2: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  is_default: boolean;
}

const oneLine = (a: Address) =>
  [a.line1, a.line2, a.landmark, a.city, a.state, a.pincode].filter(Boolean).join(', ');

interface Props {
  address: Address;
  onEdit: () => void;
  onDelete: () => void;
}

/** One saved address: its label and actions, who receives there, and where.
 * mWeb twin: pages/account-page/AddressBookSection/AddressCard. */
export function AddressCard({ address, onEdit, onDelete }: Readonly<Props>) {
  const { t } = useTranslation();
  const receiver = [address.name, address.phone].filter(Boolean).join(' · ');

  return (
    <SurfaceCard testID={`address-book-row-${address.id}`} gap={spacing.xs}>
      <XStack gap={spacing.sm} alignItems="center">
        <XStack flex={1} minWidth={0} gap={6} alignItems="center">
          <Text
            role="heading"
            fontSize={15}
            fontWeight="600"
            color="$color"
            numberOfLines={1}
            flexShrink={1}
          >
            {address.label}
          </Text>
          {address.is_default ? (
            <XStack
              height={22}
              paddingHorizontal={8}
              alignItems="center"
              borderRadius={999}
              backgroundColor="$primarySoft"
            >
              <Text fontSize={11} fontWeight="600" color="$accent">
                {t('mweb.account.default')}
              </Text>
            </XStack>
          ) : null}
        </XStack>
        <AddressRowAction
          testID={`address-edit-${address.id}`}
          label={t('mweb.addressBook.editNamed', { vars: { label: address.label } })}
          icon="edit"
          onPress={onEdit}
        />
        <AddressRowAction
          testID={`address-delete-${address.id}`}
          label={t('mweb.addressBook.deleteNamed', { vars: { label: address.label } })}
          icon="delete-outline"
          onPress={onDelete}
        />
      </XStack>
      {receiver ? (
        <Text testID={`address-receiver-${address.id}`} fontSize={13} color="$color">
          {receiver}
        </Text>
      ) : null}
      <Text fontSize={13} color="$muted">
        {oneLine(address)}
      </Text>
    </SurfaceCard>
  );
}
