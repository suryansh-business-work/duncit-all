import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { WHATSAPP_BOT_NUMBERS } from '../queries';
import type { BotNumber, WhatsappBotProvider } from '../types';

interface BotNumbersData {
  whatsappBotNumbers: { provider: WhatsappBotProvider; numbers: BotNumber[] };
}

const NO_KEYS: readonly string[] = [];

/** A saved number the provider no longer lists (unlinked since): still shown, so it can be switched off. */
const missingNumber = (key: string): BotNumber => ({ key, label: key, phone: '', status: '', ready: false });

/**
 * The numbers a provider's bots can run on. With no provider (an email flow)
 * nothing is asked. `saved` keys the provider no longer lists are added at the
 * end, so a bot's settings never hide a number it is still switched on for.
 */
export function useBotNumbers(provider: WhatsappBotProvider | null, saved: readonly string[] = NO_KEYS) {
  const query = useQuery<BotNumbersData>(WHATSAPP_BOT_NUMBERS, {
    variables: { provider },
    skip: !provider,
    fetchPolicy: 'cache-and-network',
  });
  const listed = query.data?.whatsappBotNumbers.numbers;
  const numbers = useMemo(() => {
    const own = listed ?? [];
    const known = new Set(own.map((number) => number.key));
    return [...own, ...saved.filter((key) => !known.has(key)).map(missingNumber)];
  }, [listed, saved]);
  return { numbers, loading: query.loading && !listed, error: query.error };
}

/** The numbers one bot is switched on for, in the order it saved them — what a test or a run may send from. */
export function useFlowNumbers(provider: WhatsappBotProvider | null, keys: readonly string[]): BotNumber[] {
  const { numbers } = useBotNumbers(provider, keys);
  return useMemo(() => keys.flatMap((key) => numbers.filter((number) => number.key === key)), [keys, numbers]);
}
