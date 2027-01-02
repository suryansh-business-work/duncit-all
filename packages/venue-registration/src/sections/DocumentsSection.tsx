import { Controller, useFieldArray, type UseFormReturn } from 'react-hook-form';
import { Alert, Box, FormHelperText, MenuItem, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { taxDocumentRows, venueDocumentPlan } from '@duncit/forms/schemas';
import { VenueTaxFields } from '@duncit/forms';
import MediaPickerDialog from '@duncit/media-picker';
import TaxIdField from './TaxIdField';
import TaxDocumentField from './TaxDocumentField';
import DocumentFileControl from './DocumentFileControl';
import { useDocumentPicker } from './useDocumentPicker';
import {
  taxDocTypesOf,
  type RegisterVenueMode,
  type RegisterVenueValues,
  type TaxToggle,
  type VenueRegistrationConfig,
} from '../register-venue';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  form: UseFormReturn<RegisterVenueValues>;
  config: VenueRegistrationConfig;
  mode: RegisterVenueMode;
  /** How many documents the venue already had — in edit-approved mode those
   * rows are locked (append-only: new documents can be added, never removed). */
  lockedDocCount?: number;
}

/** Dynamic document list: each row pairs a document type with a PDF upload.
 * GSTIN and PAN follow it; their proof documents are not in the list — each is
 * uploaded beside its switch, and only while the switch is on. */
export default function DocumentsSection({ form, config, mode, lockedDocCount = 0 }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, setValue, watch, formState } = form;
  const { fields, append, remove } = useFieldArray({ control, name: 'documents' });
  const picker = useDocumentPicker(form, append);
  const documents = watch('documents');
  const listError = formState.errors.documents?.root?.message ?? formState.errors.documents?.message;
  const approvedEdit = mode === 'edit-approved';
  const isRowLocked = (index: number) => approvedEdit && index < lockedDocCount;
  const taxDocTypes = taxDocTypesOf(config);
  const plan = venueDocumentPlan({ documents, has_gstin: watch('has_gstin'), has_pan: watch('has_pan') }, config.doc_types, taxDocTypes);
  const { nextType } = plan;
  const taxDocument = (toggle: TaxToggle) =>
    taxDocTypes[toggle] ? (
      <TaxDocumentField
        type={taxDocTypes[toggle]}
        url={documents[plan.taxRows[toggle]]?.url ?? ''}
        locked={isRowLocked(plan.taxRows[toggle])}
        error={formState.errors[toggle]?.message}
        onUpload={() => picker.open({ type: taxDocTypes[toggle], toggle })}
        onRemove={() => remove(plan.taxRows[toggle])}
        testId={`register-venue-${toggle}-document`}
      />
    ) : null;
  // Switching a tax id off drops its (unverified) document with it. The switch is disabled once
  // the venue is approved, which is the only time a document is locked, so none is locked here.
  const dropTaxDocument = (toggle: TaxToggle) => () =>
    remove(taxDocumentRows(documents, taxDocTypes[toggle]));

  return (
    <Stack spacing={2}>
      <Box>
        <Typography variant="subtitle2" sx={{
          fontWeight: 800
        }}>
          {t('partners.registerVenuePage.documents')}{' '}
          <Typography
            component="span"
            variant="caption"
            sx={{
              color: "error.main",
              fontWeight: 800
            }}>
            {t('partners.registerVenuePage.requiredMark')}
          </Typography>
        </Typography>
        <Typography variant="caption" sx={{
          color: "text.secondary"
        }}>
          {approvedEdit
            ? t('partners.registerVenuePage.hints.documentsApproved')
            : t('partners.registerVenuePage.hints.documents')}
        </Typography>
      </Box>
      {typeof listError === 'string' && listError && <FormHelperText error>{listError}</FormHelperText>}
      {picker.duplicateAlert && (
        <Alert severity="error" onClose={picker.dismissDuplicate}>
          {picker.duplicateAlert}
        </Alert>
      )}
      {fields.map((row, index) => plan.isTaxRow(index) ? null : (
        <Stack key={row.id} spacing={0.5}>
          <Stack direction="row" spacing={1} sx={{
            alignItems: "flex-start"
          }}>
            <Controller
              name={`documents.${index}.type`}
              control={control}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  select
                  label={t('partners.registerVenuePage.documentType')}
                  size="small"
                  disabled={isRowLocked(index)}
                  sx={{ minWidth: 180 }}
                  data-testid={`register-venue-document-type-${row.id}`}
                  error={Boolean(fieldState.error)}
                  helperText={fieldState.error?.message ?? (isRowLocked(index) ? t('partners.registerVenuePage.verifiedDocument') : ' ')}
                >
                  {plan.typesFor(field.value).map((type) => (
                    <MenuItem key={type} value={type}>
                      {type}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />
            <DocumentFileControl
              url={documents[index].url}
              locked={isRowLocked(index)}
              onUpload={() => picker.open(index)}
              onClear={() => {
                setValue(`documents.${index}.url`, '', { shouldDirty: true, shouldValidate: true });
                setValue(`documents.${index}.hash`, undefined, { shouldDirty: true });
              }}
              testId={`register-venue-document-${row.id}`}
            />
            {!isRowLocked(index) && (
              <DuncitIconButton size="small" aria-label={t('partners.registerVenuePage.removeDocument')} onClick={() => remove(index)}>
                <DeleteIcon />
              </DuncitIconButton>
            )}
          </Stack>
          {formState.errors.documents?.[index]?.url && (
            <FormHelperText error>{formState.errors.documents[index]?.url?.message}</FormHelperText>
          )}
        </Stack>
      ))}
      {nextType ? (
        <DuncitButton
          startIcon={<AddIcon />}
          onClick={() => append({ type: nextType, url: '' })}
          sx={{ alignSelf: 'flex-start' }}
          data-testid="register-venue-add-document"
        >
          {t('partners.ecommBrandPage.addDocument')}
        </DuncitButton>
      ) : (
        <FormHelperText data-testid="register-venue-all-document-types-added">
          {t('partners.registerVenuePage.allDocumentTypesAdded')}
        </FormHelperText>
      )}
      <TaxIdField
        form={form}
        toggleName="has_gstin"
        name="gstin"
        label="GSTIN"
        toggleLabel={t('partners.registerVenuePage.hasGstin')}
        toggleHint={t('partners.registerVenuePage.hasGstinHint')}
        hint={t('partners.registerVenuePage.hints.gstin')}
        locked={approvedEdit}
        lockedHint={t('partners.registerVenuePage.lockedAfterApproval')}
        onToggleOff={dropTaxDocument('has_gstin')}
      >
        {taxDocument('has_gstin')}
      </TaxIdField>
      <VenueTaxFields control={control} t={t} hasGstin={watch('has_gstin')} rates={config.tax_rates} />
      <TaxIdField
        form={form}
        toggleName="has_pan"
        name="pan"
        label="PAN"
        toggleLabel={t('partners.registerVenuePage.hasPan')}
        toggleHint={t('partners.registerVenuePage.hasPanHint')}
        hint={t('partners.registerVenuePage.hints.pan')}
        locked={approvedEdit}
        lockedHint={t('partners.registerVenuePage.lockedAfterApproval')}
        onToggleOff={dropTaxDocument('has_pan')}
      >
        {taxDocument('has_pan')}
      </TaxIdField>
      <MediaPickerDialog
        open={picker.isOpen}
        onClose={picker.close}
        onPicked={picker.onPicked}
        folder="/venues/docs"
        title={t('partners.registerVenuePage.uploadDocumentPdfMax50Mb')}
        accept="application/pdf"
        detectDuplicates
      />
    </Stack>
  );
}
