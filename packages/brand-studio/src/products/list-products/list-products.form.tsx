import { gql } from '@apollo/client';
import { useMutation } from '@apollo/client/react';
import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { useForm, type Path, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Card, CardContent, Stack, Step, StepContent, StepLabel, Stepper } from '@mui/material';
import MediaPickerDialog from '@duncit/media-picker';
import { parseApiError } from '@duncit/utils';
import { ModerationBlockedDialog } from '@duncit/ui';
import type { ProductListingValues } from './list-products.types';
import { PRODUCT_LISTING_STEP_FIELDS, listingStepLabels } from '@duncit/forms/schemas';
import { makeProductListingSchema } from './list-products.schema';
import { productToValues, toSubmitInput } from './list-products.map';
import { StepBody } from './list-products.form-ui';
import StepActions from './StepActions';
import PhoneStepHeader from './PhoneStepHeader';
import { useAutoVariants } from './useAutoVariants';
import { useProductModeration } from './useProductModeration';
import { useTranslation } from '@duncit/app-settings';

export { productListingSchema } from './list-products.schema';

const PRODUCT_FIELDS = `
  id
  product_name
  listing_review_status
  images
  image_url
  inventory_count
  unit_cost
  brand_id
  super_category_id
  category_id
  sub_category_id
`;

const SUBMIT_PRODUCT_LISTING = gql`
  mutation SubmitProductListing($input: ProductListingInput!) {
    submitProductListing(input: $input) { ${PRODUCT_FIELDS} }
  }
`;

const UPDATE_PRODUCT_LISTING = gql`
  mutation UpdateMyProductListing($product_doc_id: ID!, $input: ProductListingInput!) {
    updateMyProductListing(product_doc_id: $product_doc_id, input: $input) { ${PRODUCT_FIELDS} }
  }
`;

interface Props {
  brandId: string;
  product?: any;
  onSaved?: () => void;
  ActionsFrame?: ComponentType<{ children: ReactNode }>;
}

export default function ListProductsForm({ brandId, product = null, onSaved, ActionsFrame }: Readonly<Props>) {
  const { t } = useTranslation();
  const [submitProduct, submitState] = useMutation<any>(SUBMIT_PRODUCT_LISTING);
  const [updateProduct, updateState] = useMutation<any>(UPDATE_PRODUCT_LISTING);
  const [activeStep, setActiveStep] = useState(0);
  const [pickerIndex, setPickerIndex] = useState<number | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const steps = useMemo(() => listingStepLabels(t), [t]);
  const moderation = useProductModeration(steps);
  const loading = submitState.loading || updateState.loading || moderation.moderating;
  const editing = Boolean(product?.id);

  const schema = useMemo(() => makeProductListingSchema(t), [t]);
  const { control, handleSubmit, reset, trigger, watch, getValues, setValue, setError } = useForm<ProductListingValues, any, ProductListingValues>({
    resolver: zodResolver(schema) as unknown as Resolver<ProductListingValues, any, ProductListingValues>,
    defaultValues: productToValues(product),
    mode: 'onBlur',
  });
  useAutoVariants(control, getValues, setValue);

  useEffect(() => {
    reset(productToValues(product));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  const onSubmit = handleSubmit(async (values) => {
    setApiError(null);
    try {
      const clean = await moderation.check({ values, setError, onJumpToStep: setActiveStep });
      if (!clean) return;
      const input = toSubmitInput(values, brandId);
      const variables = editing ? { product_doc_id: product.id, input } : { input };
      await (editing ? updateProduct : submitProduct)({ variables });
      setSubmitted(true);
      setActiveStep(steps.length - 1);
      if (!editing) reset(productToValues(null));
      onSaved?.();
    } catch (error) {
      setApiError(parseApiError(error));
    }
  });

  const next = async () => {
    const valid = await trigger([...PRODUCT_LISTING_STEP_FIELDS[activeStep]]);
    if (valid) setActiveStep((step) => Math.min(step + 1, steps.length - 1));
  };

  const addVariantImage = (url: string) => {
    if (pickerIndex === null) return;
    const path = `variants.${pickerIndex}.image_urls` as Path<ProductListingValues>;
    const current = watch(path) as string[];
    setValue(path, Array.from(new Set([...current, url])) as never, { shouldValidate: true });
    setPickerIndex(null);
  };

  const saveLabel = editing ? t('partners.listProductsPage.updateListing') : t('partners.listProductsPage.submitForApproval');
  const submitLabel = loading ? t('partners.listProductsPage.saving') : saveLabel;

  const phone = Boolean(ActionsFrame);
  const stepContent = (index: number) => (
    <Stack spacing={2.25}>
      <StepBody
        step={index}
        brandId={brandId}
        control={control}
        watch={watch}
        setValue={setValue}
        onPickImage={setPickerIndex}
        phone={phone}
      />
      <StepActions
        isFirst={index === 0}
        isLast={index === steps.length - 1}
        loading={loading}
        moderating={moderation.moderating}
        submitLabel={submitLabel}
        onBack={() => setActiveStep((step) => step - 1)}
        onNext={next}
        Frame={ActionsFrame}
      />
    </Stack>
  );
  // An app draws one step under a progress bar; the portal keeps its vertical stepper in a card.
  const wizard = phone ? (
    <>
      <PhoneStepHeader steps={steps} active={activeStep} />
      {stepContent(activeStep)}
    </>
  ) : (
    <Stepper activeStep={activeStep} orientation="vertical">
      {steps.map((label, index) => (
        <Step key={label}>
          <StepLabel>{label}</StepLabel>
          <StepContent>{activeStep === index && stepContent(index)}</StepContent>
        </Step>
      ))}
    </Stepper>
  );
  const formBody = (
    <Stack spacing={2.25} component="form" onSubmit={onSubmit}>
      {submitted && (
        <Alert severity="success">
          {editing ? t('partners.listProductsPage.updatedNotice') : t('partners.listProductsPage.submittedNotice')}
        </Alert>
      )}
      {apiError && <Alert severity="error">{apiError}</Alert>}
      {wizard}
    </Stack>
  );

  return (
    <>
      {phone ? (
        formBody
      ) : (
        <Card variant="outlined" sx={{ borderRadius: 2 }}>
          <CardContent>{formBody}</CardContent>
        </Card>
      )}
      <MediaPickerDialog
        open={pickerIndex !== null}
        onClose={() => setPickerIndex(null)}
        onPicked={addVariantImage}
        folder="/partner-products"
        title={t('partners.listProductsPage.uploadVariantImage')}
        accept="image/*"
      />
      <ModerationBlockedDialog
        violations={moderation.blocked}
        onJump={(step) => {
          setActiveStep(step);
          moderation.closeBlocked();
        }}
        onClose={moderation.closeBlocked}
        description={t('partners.listProductsPage.ourAiCheckFoundContentThat')}
      />
    </>
  );
}
