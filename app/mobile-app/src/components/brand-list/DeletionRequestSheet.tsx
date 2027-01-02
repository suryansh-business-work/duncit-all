import { useState, type ReactNode } from 'react';
import { Spinner, Text, XStack, YStack } from 'tamagui';
import { deletionDefaults, type DeletionRequestValues } from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import {
  useCatalogDeletionRequest,
  type BrandDeletionTarget,
} from '@/hooks/useCatalogDeletionRequest';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { DeletionImpact } from './DeletionImpact';
import { DeletionRequestForm } from './DeletionRequestForm';

interface Props {
  /** The approved brand or product to delete. */
  target: BrandDeletionTarget;
  onClose: () => void;
  /** The request was raised — with the words that say so. */
  onDone: (text: string) => void;
}

/**
 * Deleting a LIVE brand or product: warn about what is still running, then raise a
 * request for the Products team. Mounted only while open. RN twin of the Partner app's
 * DeletionRequestDialog.
 */
export function DeletionRequestSheet({ target, onClose, onDone }: Readonly<Props>) {
  const { t } = useTranslation();
  const request = useCatalogDeletionRequest(target);
  const [apiError, setApiError] = useState<string | null>(null);

  const submit = (values: DeletionRequestValues) => {
    setApiError(null);
    fireAndForget(
      request.submit(values).then((refusal) => {
        if (refusal) {
          setApiError(refusal);
          return;
        }
        onDone(t('partners.deletionRequest.submitted', { vars: { name: target.name } }));
        onClose();
      }),
    );
  };

  let body: ReactNode;
  if (request.preview) {
    const { preview } = request;
    body = (
      <YStack gap={16}>
        <DeletionImpact preview={preview} />
        <DeletionRequestForm
          earliest={preview.window.earliest}
          latest={preview.window.latest}
          defaultValues={deletionDefaults(preview.window)}
          busy={request.busy}
          apiError={apiError}
          onSubmit={submit}
          onCancel={onClose}
        />
      </YStack>
    );
  } else if (request.previewError) {
    body = (
      <YStack gap={12} testID="deletion-preview-error">
        <Text role="alert" fontSize={13} color="$danger">
          {request.previewError}
        </Text>
        <XStack gap={12} justifyContent="flex-end">
          <DuncitButton
            label={t('shell.common.cancel')}
            variant="outline"
            size="sm"
            onPress={onClose}
          />
          <DuncitButton
            label={t('shell.common.retry')}
            size="sm"
            testID="deletion-preview-retry"
            onPress={request.retry}
          />
        </XStack>
      </YStack>
    );
  } else {
    // Loading — first time, or again after Retry.
    body = (
      <Spinner
        role="progressbar"
        aria-label={t('mweb.a11y.loading')}
        color="$primary"
        testID="deletion-preview-loading"
      />
    );
  }

  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID="deletion-request-sheet"
      title={t('partners.deletionRequest.title', { vars: { name: target.name } })}
      closeLabel={t('shell.common.close')}
      dismissOnBackdrop={!request.busy}
    >
      {body}
    </DuncitDialog>
  );
}
