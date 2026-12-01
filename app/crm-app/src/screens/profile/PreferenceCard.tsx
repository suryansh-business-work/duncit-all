import type { ReactNode } from 'react';
import { Text } from 'tamagui';

import { Card } from '@/components/Card';
import { StateView } from '@/components/StateView';
import type { SwitchSave } from '@/features/profile/useSwitchSave';
import { TabAlert } from '@/screens/lead/tabs/TabAlert';

interface Props {
  title: string;
  description?: string;
  /** The sheet has arrived, so its switches are drawn. */
  loaded: boolean;
  loading: boolean;
  failed: boolean;
  loadFailedText: string;
  onRetry: () => void;
  save: SwitchSave;
  savedText: string;
  saveFailedText: string;
  children: ReactNode;
  testID: string;
}

/** A preference card of the Notifications tab, with its loading, failed, "saved" and "not saved" states. */
export function PreferenceCard({
  title,
  description,
  loaded,
  loading,
  failed,
  loadFailedText,
  onRetry,
  save,
  savedText,
  saveFailedText,
  children,
  testID,
}: Readonly<Props>) {
  return (
    <Card title={title} testID={testID}>
      {description ? (
        <Text color="$muted" fontSize="$2">
          {description}
        </Text>
      ) : null}
      {loaded ? null : (
        <StateView
          inline
          loading={loading}
          error={failed ? loadFailedText : null}
          onRetry={onRetry}
        />
      )}
      {save.saveFailed ? (
        <TabAlert tone="danger" testID={`${testID}-save-failed`}>
          {saveFailedText}
        </TabAlert>
      ) : null}
      {children}
      {save.saved ? (
        <Text role="status" aria-live="polite" color="$success" fontWeight="600">
          {savedText}
        </Text>
      ) : null}
    </Card>
  );
}
