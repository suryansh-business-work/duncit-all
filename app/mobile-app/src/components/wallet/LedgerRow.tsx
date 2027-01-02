import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import type { LedgerRowView, LedgerTone } from '@duncit/utils';

/** Status tone → its pill fill (semantic tokens, readable in both modes). */
const TONE_BG: Record<LedgerTone, string> = {
  success: '$success',
  warning: '$warning',
  error: '$danger',
  default: '$muted',
};

interface Props {
  /** `walletTransactionView` / `walletWithdrawalView` of @duncit/utils. */
  view: LedgerRowView;
  testID: string;
  divided: boolean;
  icon?: ReactNode;
  /** Anything added under the row: payout references, a download. */
  children?: ReactNode;
}

/** One wallet transaction or withdrawal: what it is, when, how much and where it
 * stands, then each recorded figure and its reference id. Twin of mWeb's
 * WalletLedgerRow (rule 27). */
export function LedgerRow({ view, testID, divided, icon, children }: Readonly<Props>) {
  return (
    <YStack
      testID={testID}
      paddingVertical={12}
      borderTopWidth={divided ? 1 : 0}
      borderColor="$borderColor"
    >
      <XStack alignItems="flex-start" gap={12}>
        {icon}
        <YStack flex={1} minWidth={0}>
          <Text fontSize={14} fontWeight="600" color="$color">
            {view.title}
          </Text>
          {view.subtitle ? (
            <Text fontSize={12} color="$color">
              {view.subtitle}
            </Text>
          ) : null}
          <Text fontSize={12} color="$muted">
            {view.when}
          </Text>
        </YStack>
        <YStack alignItems="flex-end" gap={4}>
          <Text
            testID={`${testID}-amount`}
            fontSize={14}
            fontWeight="700"
            color={view.credit ? '$success' : '$color'}
          >
            {view.amount}
          </Text>
          {view.status ? (
            <XStack
              testID={`${testID}-status`}
              height={24}
              paddingHorizontal={10}
              alignItems="center"
              borderRadius={999}
              backgroundColor={TONE_BG[view.status.tone]}
            >
              {/* onSemantic ink: the text colour every semantic fill takes in this mode. */}
              <Text fontSize={11} fontWeight="600" color="$onSuccess">
                {view.status.label}
              </Text>
            </XStack>
          ) : null}
        </YStack>
      </XStack>
      {view.lines.length > 0 ? (
        <YStack testID={`${testID}-lines`} gap={2} marginTop={8}>
          {view.lines.map((line) => (
            <XStack key={line.id} justifyContent="space-between" gap={8}>
              <Text fontSize={12} color="$muted" flexShrink={1}>
                {line.label}
              </Text>
              <Text
                fontSize={12}
                fontWeight={line.id === 'net' ? '700' : '400'}
                color="$color"
                flexShrink={1}
                textAlign="right"
              >
                {line.value}
              </Text>
            </XStack>
          ))}
        </YStack>
      ) : null}
      {view.notes.map((note) => (
        <Text key={note} fontSize={12} color="$warning" marginTop={4}>
          {note}
        </Text>
      ))}
      {view.reference ? (
        <Text
          testID={`${testID}-reference`}
          selectable
          fontSize={12}
          color="$muted"
          marginTop={4}
        >
          {view.reference}
        </Text>
      ) : null}
      {children}
    </YStack>
  );
}
