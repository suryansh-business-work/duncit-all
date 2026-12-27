import { FormHelperText, MenuItem, Stack, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import FormDialog from '../../../components/FormDialog';
import type { ListFormProps } from '../../../components/ListEditorPage';
import RhfFieldList from '../../../components/form/FieldList';
import { IdentityFields } from '../../../components/form/IdentityFields';
import RhfMultiSelect from '../../../components/form/RhfMultiSelect';
import RhfSwitch from '../../../components/form/RhfSwitch';
import { useSchemaForm } from '../../../components/form/useSchemaForm';
import type { StoreFacet } from '../../../queries/taxonomy';
import { useTaxonomyOptions } from '../../../queries/useTaxonomyOptions';
import { BLANK_FACET_OPTION, FACET_SOURCES, makeFacetSchema, toFacetInput, toFacetValues, type FacetValues } from './facet.types';

const SOURCE_KEYS = {
  OPTIONS: 'ecommPortal.filters.sourceOptions',
  BREEDS: 'ecommPortal.filters.sourceBreeds',
  VARIANTS: 'ecommPortal.filters.sourceVariants',
} as const;

/** Create or edit one shopper filter (Life stage, Flavour…) and the options it offers. */
export default function FacetForm({ initial, busy, onClose, onSubmit }: Readonly<ListFormProps<StoreFacet>>) {
  const { t, form } = useSchemaForm<FacetValues>(makeFacetSchema, toFacetValues(initial));
  const { petTypeOptions } = useTaxonomyOptions();
  const { control, handleSubmit, formState, watch } = form;
  const typed = watch('source') === 'OPTIONS';
  const optionsError = formState.errors.options?.root?.message ?? formState.errors.options?.message;
  return (
    <FormDialog
      formId="facet-form"
      title={initial ? t('ecommPortal.filters.editTitle') : t('ecommPortal.filters.newTitle')}
      busy={busy}
      onClose={onClose}
      onSubmit={handleSubmit((values) => onSubmit(toFacetInput(values)))}
      maxWidth="md"
    >
      <Stack spacing={1}>
        <IdentityFields control={control} withDescription={false} />
        <RhfSwitch control={control} name="is_active" label={t('shell.common.active')} hint={t('ecommPortal.form.activeHint')} />
        <RhfMultiSelect control={control} name="pet_type_ids" label={t('ecommPortal.nav.petTypes')} options={petTypeOptions} hint={t('ecommPortal.filters.petsHint')} testId="facet-pets" />
        <RhfSwitch control={control} name="blank_suits_all" label={t('ecommPortal.filters.blankSuitsAll')} hint={t('ecommPortal.filters.blankSuitsAllHint')} />
        <RhfTextField control={control} name="source" label={t('ecommPortal.filters.source')} hint={t('ecommPortal.filters.sourceHint')} select data-testid="facet-source">
          {FACET_SOURCES.map((source) => (
            <MenuItem key={source} value={source}>
              {t(SOURCE_KEYS[source])}
            </MenuItem>
          ))}
        </RhfTextField>
        {typed ? (
          <>
        <Typography component="h3" variant="subtitle2">
          {t('ecommPortal.filters.options')}
        </Typography>
        <RhfFieldList
          control={control}
          name="options"
          blank={BLANK_FACET_OPTION}
          columns={[
            { key: 'label', label: t('ecommPortal.filters.optionLabel'), required: true },
            { key: 'slug', label: t('ecommPortal.form.slug') },
          ]}
          addLabel={t('ecommPortal.filters.addOption')}
          itemLabel={(position) => t('ecommPortal.filters.optionN', { vars: { n: position } })}
        />
        {optionsError && <FormHelperText error>{optionsError}</FormHelperText>}
          </>
        ) : null}
      </Stack>
    </FormDialog>
  );
}
