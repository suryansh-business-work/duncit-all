import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { COIN_TRANSACTION, type CoinTxnDetail } from '../../src/pages/duncit-coin/queries';
import { makeCoinTxn } from './coin.mock';

/** Loyalty > Duncit Coin > one ledger row, as the detail page reads it. */

export const makeCoinTxnDetail = (over: Partial<CoinTxnDetail> = {}): CoinTxnDetail => ({
  ...makeCoinTxn(),
  referral_id: null,
  gift_card_id: null,
  backout_id: null,
  feedback_id: null,
  expires_at: '2027-08-01T10:00:00.000Z',
  remaining: 25,
  ...over,
});

export const coinTxnDetailMock = (id: string, txn: CoinTxnDetail | null = makeCoinTxnDetail()): MockedResponse => ({
  request: { query: COIN_TRANSACTION, variables: { id } },
  result: {
    data: {
      coinTransaction: txn
        ? {
            __typename: 'CoinTransactionDetail',
            ...txn,
            pods: txn.pods.map((pod) => ({ __typename: 'CoinTxnPod', ...pod })),
          }
        : null,
    },
  },
});

export const coinTxnDetailErrorMock = (id: string, code?: string): MockedResponse => ({
  request: { query: COIN_TRANSACTION, variables: { id } },
  result: { errors: [new GraphQLError('ledger read failed', { extensions: code ? { code } : {} })] },
});
