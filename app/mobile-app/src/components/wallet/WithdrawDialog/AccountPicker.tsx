import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, XStack, YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { PayoutAccount } from '@/hooks/useMyPayoutAccounts';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { TEXT_TARGET } from '@/utils/hit-slop';

interface Props {
  accounts: PayoutAccount[];
  loading: boolean;
  loadError: string | null;
  picked: string;
  fieldError?: string;
  onPick: (id: string) => void;
  onChangeAccount: () => void;
}

const accountText = (a: PayoutAccount) =>
  `${a.label || a.account_holder_name} · ${a.destination_masked}`;

/**
 * The ₹1-verified accounts the money may go to, one radio row each, and the way
 * to the Verification screen to add or change one. Same choices as mWeb.
 */
export function AccountPicker({
  accounts,
  loading,
  loadError,
  picked,
  fieldError,
  onPick,
  onChangeAccount,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary, success } = useThemeColors();
  const none = !loading && !loadError && accounts.length === 0;
  return (
    <YStack gap={8}>
      <Text fontSize={13} fontWeight="600" color="$color">
        {t('withdraw.account.label')}
      </Text>
      {loading ? (
        <Spinner
          testID="withdraw-accounts-loading"
          color="$primary"
          aria-label={t('mweb.a11y.loading')}
        />
      ) : null}
      {loadError ? (
        <Text testID="withdraw-accounts-error" role="alert" fontSize={12.5} color="$danger">
          {loadError}
        </Text>
      ) : null}
      {none ? (
        <Text testID="withdraw-no-account" fontSize={12.5} color="$muted">
          {t('withdraw.account.none')}
        </Text>
      ) : null}
      {accounts.length > 0 || fieldError ? (
        <Text
          fontSize={12}
          color={fieldError ? '$danger' : '$muted'}
          testID={fieldError ? 'account_id-error' : undefined}
        >
          {fieldError ?? t('withdraw.account.hint')}
        </Text>
      ) : null}
      {accounts.length > 0 ? (
        <YStack gap={8} role="radiogroup" aria-label={t('withdraw.account.label')}>
          {accounts.map((a) => (
            <XStack
              key={a.id}
              testID={`withdraw-account-${a.id}`}
              role="radio"
              aria-label={accountText(a)}
              aria-checked={picked === a.id}
              tabIndex={0}
              onPress={() => onPick(a.id)}
              minHeight={44}
              alignItems="center"
              paddingHorizontal={12}
              gap={8}
              borderRadius={14}
              borderWidth={1}
              borderColor={picked === a.id ? '$primary' : '$borderColor'}
              backgroundColor={picked === a.id ? '$soft' : 'transparent'}
              pressStyle={PRESS_STYLE.control}
            >
              <MaterialIcons name="account-balance" size={20} color={primary} aria-hidden />
              <Text flex={1} fontSize={13.5} color="$color">
                {accountText(a)}
              </Text>
              {picked === a.id ? (
                <MaterialIcons name="check-circle" size={20} color={success} aria-hidden />
              ) : null}
            </XStack>
          ))}
        </YStack>
      ) : null}
      <Text
        testID="withdraw-change-account"
        role="link"
        tabIndex={0}
        onPress={onChangeAccount}
        fontSize={13}
        fontWeight="600"
        color="$primary"
        {...TEXT_TARGET}
      >
        {none ? t('withdraw.account.verify') : t('withdraw.account.change')}
      </Text>
    </YStack>
  );
}
