import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { useSearchParams } from 'react-router';
import { Alert, Card, CardContent, CircularProgress, Stack, Typography } from '@mui/material';
import { notifyError } from '@duncit/dialogs';
import { BackHeader } from '@duncit/ui';
import { BRAND_WIZARD_STEPS, parseApiError, type BrandWizardStepKey } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import MediaPickerDialog from '@duncit/media-picker';
import { MY_ACCOUNT, MY_BRAND, type EcommBrand } from '../queries';
import { useBrandWizard } from './useBrandWizard';
import { useBrandWizardActions } from './useBrandWizardActions';
import { BRAND_STEP_FIELDS, brandStepProblems } from '@duncit/forms/schemas';
import BrandWizardAlerts from './BrandWizardAlerts';
import BrandWizardStepper from './BrandWizardStepper';
import BrandStepBody from './BrandStepBody';
import BrandStepActions from './BrandStepActions';
import BrandDangerZone from './BrandDangerZone';
import type { BrandWizardFrameComponent } from './frame.types';

const BRANDS_PATH = '/ecomm-brand';
const LAST_STEP = BRAND_WIZARD_STEPS.length - 1;
const stepIndex = (key: BrandWizardStepKey) => BRAND_WIZARD_STEPS.findIndex((step) => step.key === key);
/** The steps a submission needs — Integration is owed for going live, not for review. */
const REVIEW_STEPS = new Set(BRAND_WIZARD_STEPS.filter((step) => step.gatesReview).map((step) => step.key));

interface Props {
  /** null for `/ecomm-brand/new` — the first save mints the id and moves to the edit route. */
  brandId: string | null;
  /** The app's own drawing; without it the page draws its stepper. */
  Frame?: BrandWizardFrameComponent;
}

/** The brand onboarding wizard: ten steps on one page, a draft saved at any of them, Integration last. */
export default function BrandWizardPage({ brandId, Frame }: Readonly<Props>) {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const account = useQuery<any>(MY_ACCOUNT, { fetchPolicy: 'cache-first' });
  const { data, loading, refetch } = useQuery<any>(MY_BRAND, {
    variables: { brand_doc_id: brandId },
    skip: !brandId,
    fetchPolicy: 'cache-and-network',
  });
  const brand: EcommBrand | null = data?.myEcommBrand ?? null;
  const reload = () => {
    refetch().catch((error) => notifyError(parseApiError(error)));
  };
  const wizard = useBrandWizard(brand, account.data?.me?.email ?? '');
  const actions = useBrandWizardActions({ brandId, form: wizard.form, onChanged: reload });
  const [activeStep, setActiveStep] = useState(0);
  const openedRef = useRef(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerResolve = useRef<((url: string | null) => void) | null>(null);

  // Opens on the brand's next unfinished step, or on the step a link asked for (?step=integration).
  useEffect(() => {
    if (brand && !openedRef.current) {
      openedRef.current = true;
      const requested = stepIndex(searchParams.get('step') as BrandWizardStepKey);
      setActiveStep(requested >= 0 ? requested : (brand.completion?.next_step ?? 0));
    }
  }, [brand, searchParams]);

  const pickImage = () =>
    new Promise<string | null>((resolve) => {
      pickerResolve.current = resolve;
      setPickerOpen(true);
    });
  const settlePicker = (url: string | null) => {
    pickerResolve.current?.(url);
    pickerResolve.current = null;
    setPickerOpen(false);
  };

  const locked = brand?.status === 'SUBMITTED' || brand?.status === 'APPROVED';
  // Read here, on every render, so a message raised on a step that has since closed still reaches its heading.
  const problems = brandStepProblems(wizard.form.formState.errors, wizard.states, activeStep, t('partners.brandWizard.stepMissing'));
  const canSubmit = wizard.states.every((state) => !REVIEW_STEPS.has(state.key) || state.complete);
  const submit = async () => {
    if (await actions.submit()) setActiveStep(LAST_STEP);
  };
  const goNext = async (key: BrandWizardStepKey) => {
    const ok = locked || (await actions.next(BRAND_STEP_FIELDS[key]));
    if (ok) setActiveStep((step) => Math.min(step + 1, LAST_STEP));
  };

  let title = t('partners.brandWizard.newTitle');
  if (brand) title = brand.brand_name || t(locked ? 'partners.brandWizard.viewTitle' : 'partners.brandWizard.editTitle');

  if (brandId && loading && !data) {
    return (
      <Stack sx={{ alignItems: 'center', py: 5 }}>
        <CircularProgress size={24} aria-label={t('shell.a11y.loading')} />
      </Stack>
    );
  }
  if (brandId && !brand) {
    return (
      <Stack spacing={2}>
        <BackHeader backTo={BRANDS_PATH} title={t('partners.brandWizard.editTitle')} />
        <Alert severity="warning">{t('partners.brandWizard.notFound')}</Alert>
      </Stack>
    );
  }

  const stepBody = (key: BrandWizardStepKey) => (
    <BrandStepBody
      stepKey={key}
      form={wizard.form}
      brand={brand}
      brandId={brandId}
      states={wizard.states}
      locked={locked}
      onPickImage={pickImage}
      onJump={(target) => setActiveStep(stepIndex(target))}
      ensureBrandId={actions.ensureBrandId}
      onChanged={reload}
      appLayout={Boolean(Frame)}
    />
  );
  const stepActions = (key: BrandWizardStepKey, index: number) => ({
    index,
    total: BRAND_WIZARD_STEPS.length,
    stepKey: key,
    locked,
    busy: actions.busy,
    canSubmit,
    onBack: () => setActiveStep((step) => Math.max(step - 1, 0)),
    onSaveDraft: actions.saveDraft,
    onNext: () => goNext(key),
    onSubmit: submit,
    onFinish: actions.finish,
  });
  const alertProps = { brand, percent: wizard.percent, busy: actions.busy, onWithdraw: actions.withdraw };
  const dangerZone = brand && <BrandDangerZone brand={brand} onChanged={reload} />;
  const picker = (
    <MediaPickerDialog
      open={pickerOpen}
      onClose={() => settlePicker(null)}
      onPicked={(url) => settlePicker(url)}
      folder="/brands/media"
      title={t('partners.ecommBrandPage.uploadBrandMedia')}
      accept="image/*,application/pdf"
    />
  );

  if (Frame) {
    const { key } = BRAND_WIZARD_STEPS[activeStep]!;
    return (
      <>
        <Frame
          title={title}
          status={<BrandWizardAlerts {...alertProps} hideProgress />}
          percent={wizard.percent}
          activeStep={activeStep}
          states={wizard.states}
          problems={problems}
          locked={locked}
          onJump={setActiveStep}
          body={stepBody(key)}
          actions={stepActions(key, activeStep)}
          dangerZone={dangerZone}
        />
        {picker}
      </>
    );
  }

  return (
    <Stack spacing={2.25} sx={{ width: '100%' }} data-testid="brand-wizard-page">
      <BackHeader backTo={BRANDS_PATH} backAriaLabel={t('partners.brandWizard.backToBrands')} title={title} eyebrow={t('partners.common.partnerTools')} />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('partners.brandWizard.intro')}
      </Typography>
      <BrandWizardAlerts {...alertProps} />
      <Card variant="outlined" sx={{ borderRadius: 2 }}>
        <CardContent>
          <BrandWizardStepper
            activeStep={activeStep}
            states={wizard.states}
            problems={problems}
            locked={locked}
            onJump={setActiveStep}
            renderBody={(key, index) => (
              <Stack spacing={2.25}>
                {stepBody(key)}
                <BrandStepActions {...stepActions(key, index)} />
              </Stack>
            )}
          />
        </CardContent>
      </Card>
      {dangerZone}
      {picker}
    </Stack>
  );
}
