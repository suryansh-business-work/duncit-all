import { useFieldArray, useFormState, useWatch, type UseFormReturn } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import {
  TAX_TOGGLES,
  taxDocTypesOf,
  taxDocumentRows,
  venueDocumentPlan,
  type RegisterVenueValues,
  type TaxToggle,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { FieldLabel } from '@/components/Field';
import { SelectSheet } from '@/forms/components/SelectSheet';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import type { RegistrationConfig } from '@/hooks/useVenueRegistration';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';
import { DocumentFileControl } from './DocumentFileControl';
import { TaxIdField } from './TaxIdField';
import { useVenueDocuments } from './useVenueDocuments';
import { VenueTaxFields } from './VenueTaxFields';

interface Props {
  form: UseFormReturn<RegisterVenueValues, unknown, RegisterVenueValues>;
  config: RegistrationConfig;
  approved: boolean;
  /** An approved venue's verified documents: the first ones, never removed. */
  lockedDocs: number;
}

/**
 * GSTIN and PAN, each with the proof its switch asks for, then the venue's
 * other documents: a type and a PDF each. Web twin: DocumentsSection.
 */
export function DocumentsSection({ form, config, approved, lockedDocs }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, setValue } = form;
  const { fields, append, remove } = useFieldArray({ control, name: 'documents' });
  // Watched on its own: read together with the switches, a row added or removed is missed.
  const documents = useWatch({ control, name: 'documents' });
  const [has_gstin, has_pan] = useWatch({ control, name: ['has_gstin', 'has_pan'] });
  const { errors } = useFormState({ control });
  const files = useVenueDocuments(form, append);
  const taxTypes = taxDocTypesOf(config);
  const plan = venueDocumentPlan({ documents, has_gstin, has_pan }, config.doc_types, taxTypes);
  const { nextType } = plan;
  const isLocked = (row: number) => approved && row < lockedDocs;

  const taxDocument = (toggle: TaxToggle) => {
    const type = taxTypes[toggle];
    if (!type) return null;
    const row = plan.taxRows[toggle];
    const error = errors[toggle]?.message;
    return (
      <YStack gap={spacing.labelField}>
        <FieldLabel label={type} required testID={`venue-${toggle}-document`} />
        <DocumentFileControl
          testID={`venue-${toggle}-document`}
          type={type}
          url={documents[row]?.url ?? ''}
          locked={row < 0 || isLocked(row)}
          uploading={files.uploading === toggle}
          onUpload={() => fireAndForget(files.pick({ type, toggle }))}
          onRemove={() => remove(row)}
        />
        <FieldError message={error} testID={`venue-${toggle}-document-error`} />
        {error ? null : (
          <Text fontSize={12} color="$muted">
            {t('partners.registerVenuePage.taxDocumentHint')}
          </Text>
        )}
      </YStack>
    );
  };

  return (
    <YStack gap={spacing.fieldField}>
      {TAX_TOGGLES.map((toggle) => (
        <TaxIdField
          key={toggle}
          control={control}
          toggle={toggle}
          locked={approved}
          onOff={() => remove(taxDocumentRows(documents, taxTypes[toggle]))}
        >
          {taxDocument(toggle)}
        </TaxIdField>
      ))}
      <VenueTaxFields control={control} rates={config.tax_rates} />
      <YStack gap={4}>
        <FieldLabel
          label={t('partners.registerVenuePage.documents')}
          required
          testID="venue-documents"
        />
        <Text fontSize={12} color="$muted">
          {t(
            approved
              ? 'partners.registerVenuePage.hints.documentsApproved'
              : 'partners.registerVenuePage.hints.documents',
          )}
        </Text>
        <FieldError
          message={errors.documents?.root?.message ?? errors.documents?.message}
          testID="venue-documents-error"
        />
        <FieldError message={files.error ?? undefined} testID="venue-documents-file-error" />
      </YStack>
      {fields.map((field, row) =>
        plan.isTaxRow(row) ? null : (
          <YStack key={field.id} gap={8} testID={`venue-document-${row}`}>
            <SelectSheet
              testID={`venue-document-${row}-type`}
              label={t('partners.registerVenuePage.documentType')}
              value={documents[row]?.type ?? ''}
              placeholder={t('partners.registerVenuePage.documentType')}
              options={plan
                .typesFor(documents[row]?.type ?? '')
                .map((type) => ({ value: type, label: type }))}
              disabled={isLocked(row)}
              error={errors.documents?.[row]?.type?.message}
              onPick={(type) =>
                setValue(`documents.${row}.type`, type, { shouldDirty: true, shouldValidate: true })
              }
            />
            {isLocked(row) ? (
              <Text fontSize={12} color="$muted">
                {t('partners.registerVenuePage.verifiedDocument')}
              </Text>
            ) : null}
            <DocumentFileControl
              testID={`venue-document-${row}-file`}
              type={documents[row]?.type ?? ''}
              url={documents[row]?.url ?? ''}
              locked={isLocked(row)}
              uploading={files.uploading === row}
              onUpload={() => fireAndForget(files.pick(row))}
              onRemove={() => remove(row)}
            />
            <FieldError
              message={errors.documents?.[row]?.url?.message}
              testID={`venue-document-${row}-file-error`}
            />
          </YStack>
        ),
      )}
      {nextType ? (
        <XStack>
          <DuncitButton
            testID="venue-document-add"
            label={t('partners.registerVenuePage.addDocument')}
            variant="outline"
            size="sm"
            onPress={() => append({ type: nextType, url: '' })}
          />
        </XStack>
      ) : (
        <Text testID="venue-documents-all-added" fontSize={12} color="$muted">
          {t('partners.registerVenuePage.allDocumentTypesAdded')}
        </Text>
      )}
    </YStack>
  );
}
