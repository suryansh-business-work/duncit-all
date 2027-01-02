import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import { Linking } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { MaterialIcons } from '@expo/vector-icons';
import { spacing } from '@duncit/auth-tokens';
import { logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { SurfaceCard } from '@/components/SurfaceCard';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import {
  pickVerificationImage,
  pickVerificationPdf,
  uploadVerificationDoc,
} from '@/hooks/verificationDocs';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { BRAND_MEDIA_FOLDER } from './MediaStep';
import type { BrandWizardFormApi } from './useBrandWizardForm';

const DEFAULT_DOCUMENT_TYPE = 'DOCUMENT';

type Kind = 'photo' | 'pdf';

/** Registration, trademark, GST certificate: at least one for review. Web twin: DocumentsStep. */
export function DocumentsStep({
  form,
  locked,
}: Readonly<{ form: BrandWizardFormApi; locked: boolean }>) {
  const { t } = useTranslation();
  const { color } = useThemeColors();
  const documents = useWatch({ control: form.control, name: 'documents' });
  const [uploading, setUploading] = useState<Kind | null>(null);
  const [error, setError] = useState<string>();
  const save = (next: typeof documents) =>
    form.setValue('documents', next, { shouldDirty: true, shouldValidate: true });

  const add = async (kind: Kind) => {
    setError(undefined);
    try {
      const doc = await (kind === 'pdf'
        ? pickVerificationPdf()
        : pickVerificationImage(t('verification.photoPermission')));
      if (!doc) return;
      setUploading(kind);
      const url = await uploadVerificationDoc(doc, BRAND_MEDIA_FOLDER);
      save([...form.getValues('documents'), { type: DEFAULT_DOCUMENT_TYPE, url }]);
    } catch (e) {
      logs.mobileApp.warn('brandWizard', 'document', { error: e });
      setError(toErrorMessage(e, t('mweb.brandOrders.actionFailed')));
    } finally {
      setUploading(null);
    }
  };
  const addButton = (kind: Kind, label: string) => (
    <YStack flex={1}>
      <DuncitButton
        testID={`brand-wizard-document-add-${kind}`}
        label={label}
        variant="soft"
        fullWidth
        icon={
          <MaterialIcons
            name={kind === 'pdf' ? 'picture-as-pdf' : 'photo-camera'}
            size={18}
            color={color}
          />
        }
        loading={uploading === kind}
        disabled={uploading !== null}
        onPress={() => fireAndForget(add(kind))}
      />
    </YStack>
  );

  return (
    <>
      <Text fontSize={13} color="$muted">
        {t('partners.brandWizard.documents.intro')}
      </Text>
      {documents.length === 0 ? (
        <Text fontSize={13} color="$muted" testID="brand-wizard-documents-empty">
          {t('partners.brandWizard.documents.empty')}
        </Text>
      ) : null}
      {documents.map((doc, index) => (
        <SurfaceCard key={doc.url} gap={spacing.sm} testID={`brand-wizard-document-${index}`}>
          <FormTextField
            control={form.control}
            name={`documents.${index}.type`}
            label={t('partners.brandWizard.documents.typeLabel')}
            hint={t('partners.brandWizard.documents.typeHint')}
            editable={!locked}
          />
          <XStack gap={spacing.sm} flexWrap="wrap" justifyContent="space-between">
            <DuncitButton
              testID={`brand-wizard-document-${index}-open`}
              label={t('partners.common.uploaded')}
              accessibilityLabel={`${t('partners.common.uploaded')}, ${doc.type}`}
              variant="soft"
              size="sm"
              onPress={() => fireAndForget(Linking.openURL(doc.url))}
            />
            {locked ? null : (
              <DuncitButton
                testID={`brand-wizard-document-${index}-remove`}
                label={t('partners.registerVenuePage.removeDocument')}
                accessibilityLabel={`${t('partners.registerVenuePage.removeDocument')}, ${doc.type}`}
                variant="ghost"
                tone="danger"
                size="sm"
                onPress={() => save(documents.filter((_, i) => i !== index))}
              />
            )}
          </XStack>
        </SurfaceCard>
      ))}
      {locked ? null : (
        <XStack gap={spacing.sm}>
          {addButton('photo', t('mweb.verification.uploadPhoto'))}
          {addButton('pdf', t('mweb.verification.uploadPdf'))}
        </XStack>
      )}
      <FieldError message={error} testID="brand-wizard-document-error" />
    </>
  );
}
