import { gql, type TypedDocumentNode } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { FOOD_CURRENCY_QUERY } from '@duncit/utils';

const CURRENCY: TypedDocumentNode<{ publicFinanceSettings: { currency_symbol: string } | null }, Record<string, never>> = gql(FOOD_CURRENCY_QUERY);

/** Finance's currency symbol, the one the guest's menu prints; '' until it is in. */
export const useCurrencySymbol = (): string => useQuery(CURRENCY).data?.publicFinanceSettings?.currency_symbol ?? '';
