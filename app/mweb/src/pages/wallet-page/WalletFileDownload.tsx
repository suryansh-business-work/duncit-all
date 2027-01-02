import type { OperationVariables, TypedDocumentNode } from '@apollo/client';
import { useLazyQuery } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import { PayoutStatementButton, type PayoutStatementFile } from '@duncit/ui';

interface Props {
  /** A query answering one file, under `field`. */
  query: TypedDocumentNode;
  variables: OperationVariables;
  field: 'myPayoutStatementFile' | 'commissionInvoiceFile';
  testId: string;
  label: string;
  failedLabel: string;
  /** What the warning is logged as when the file cannot be prepared. */
  action: string;
}

/** One download under a wallet entry. */
export default function WalletFileDownload({ query, variables, field, action, ...button }: Readonly<Props>) {
  // Never cached: the file's base64 has no place in the store.
  const [fetchFile] = useLazyQuery<Partial<Record<Props['field'], PayoutStatementFile>>, OperationVariables>(query, {
    fetchPolicy: 'no-cache',
  });
  return (
    <PayoutStatementButton
      {...button}
      fetchFile={async () => {
        // Rejects on an error, which the button then shows.
        const { data } = await fetchFile({ variables });
        return data?.[field];
      }}
      onError={(error) => logs.mWeb.warn('WalletPage', action, { error })}
    />
  );
}
