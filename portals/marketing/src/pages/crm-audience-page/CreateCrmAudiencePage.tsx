import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, Stack, Step, StepLabel, Stepper, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { ConfirmDialog, notifySuccess } from '@duncit/dialogs';
import { BackHeader, QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { AUDIENCE_PATHS } from '../audiences-page/paths';
import { AUDIENCE_LIST_FORM_ID, AudienceListForm, ownerNameFor, type AudienceListFormValues, type OwnerOption } from '../target-audience-page/audience-list-form';
import { AUDIENCE_LIST_OWNERS } from '../target-audience-page/queries';
import AudiencePreview from './AudiencePreview';
import { CrmAudienceForm, crmAudienceSchema, emptyCrmAudience, toDefinition, type CrmAudienceValues } from './crm-audience-form';
import { CREATE_CRM_AUDIENCE_LIST, CRM_AUDIENCE_FIELDS } from './queries';
import type { CrmAudienceField } from './types';

/** Two steps: which leads, then what the list is called and how it updates. */
export default function CreateCrmAudiencePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useUserData();
  const [step, setStep] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const { data, loading, error } = useQuery<{ crmAudienceFields: CrmAudienceField[] }>(CRM_AUDIENCE_FIELDS, { fetchPolicy: 'cache-and-network' });
  const owners = useQuery<{ audienceListOwners: OwnerOption[] }>(AUDIENCE_LIST_OWNERS, { fetchPolicy: 'cache-and-network' });
  const [createList, { loading: saving }] = useMutation<{ createCrmAudienceList: { id: string } }>(CREATE_CRM_AUDIENCE_LIST);

  const fields = useMemo(() => data?.crmAudienceFields ?? [], [data]);
  const fieldMap = useMemo(() => new Map(fields.map((field) => [field.key, field])), [fields]);
  const schema = useMemo(() => crmAudienceSchema(t, fieldMap), [t, fieldMap]);
  const form = useForm<CrmAudienceValues>({ resolver: zodResolver(schema), defaultValues: emptyCrmAudience(), mode: 'onTouched' });
  const values = form.watch();
  // Read while rendering: RHF only keeps track of what is read here, not in the click that asks.
  const { isDirty } = form.formState;
  const backToLists = () => navigate(AUDIENCE_PATHS.crm);

  const save = async (list: AudienceListFormValues) => {
    setSaveError(null);
    try {
      await createList({
        variables: {
          input: {
            name: list.name,
            description: list.description,
            owner: ownerNameFor(list.owner_user_id, owners.data?.audienceListOwners ?? []),
            owner_user_id: list.owner_user_id,
            mode: list.mode,
            definition: toDefinition(form.getValues()),
          },
        },
      });
    } catch (e) {
      setSaveError(parseApiError(e, t('marketing.audiences.saveFailed')));
      return;
    }
    notifySuccess(t('marketing.audiences.saved', { vars: { name: list.name } }));
    backToLists();
  };

  const next = form.handleSubmit(() => setStep(1));
  const actions =
    step === 0 ? (
      <DuncitButton variant="contained" onClick={next} disabled={fields.length === 0} data-testid="crm-audience-next">
        {t('marketing.crmAudience.next')}
      </DuncitButton>
    ) : (
      <Stack direction="row" spacing={1}>
        <DuncitButton onClick={() => setStep(0)} disabled={saving}>
          {t('marketing.crmAudience.back')}
        </DuncitButton>
        <DuncitButton type="submit" form={AUDIENCE_LIST_FORM_ID} variant="contained" loading={saving}>
          {saving ? t('marketing.crmAudience.saving') : t('marketing.crmAudience.save')}
        </DuncitButton>
      </Stack>
    );

  return (
    <Box>
      <BackHeader
        onBack={() => (isDirty ? setLeaving(true) : backToLists())}
        backAriaLabel={t('marketing.audiences.backToAudiences')}
        eyebrow={t('marketing.audiences.crmTitle')}
        title={t('marketing.crmAudience.createTitle')}
        actions={actions}
      />
      <Stepper activeStep={step} sx={{ my: 3, maxWidth: 520 }}>
        {[t('marketing.crmAudience.stepChoose'), t('marketing.crmAudience.stepName')].map((label) => (
          <Step key={label}>
            <StepLabel>{label}</StepLabel>
          </Step>
        ))}
      </Stepper>

      {/* Step 1 stays mounted so its filters and preview survive a trip to step 2 and back. */}
      <Box sx={{ display: step === 0 ? 'block' : 'none' }}>
        <QueryGuard loading={loading && !data} error={error} errorText={error && parseApiError(error, t('marketing.audiences.loadFailed'))} spinnerSx={{ p: 6 }}>
          {() => (
            <Stack spacing={2}>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {t('marketing.crmAudience.chooseText')}
              </Typography>
              <CrmAudienceForm form={form} fields={fields} />
              <AudiencePreview values={values} fields={fieldMap} />
            </Stack>
          )}
        </QueryGuard>
      </Box>
      {step === 1 && (
        <AudienceListForm
          owners={owners.data?.audienceListOwners ?? []}
          loadingOwners={owners.loading}
          defaultOwnerId={user?.user_id ?? ''}
          error={saveError}
          onSubmit={save}
        />
      )}

      {leaving && (
        <ConfirmDialog
          open
          title={t('marketing.targetAudience.leaveWithoutSaving')}
          message={t('marketing.crmAudience.leaveMessage')}
          confirmLabel={t('marketing.targetAudience.discardFilters')}
          confirmColor="error"
          onClose={() => setLeaving(false)}
          onConfirm={backToLists}
        />
      )}
    </Box>
  );
}
