import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Box, Stack, Step, StepLabel, Stepper, Typography } from '@mui/material';
import { useUserData } from '@duncit/user-context';
import { ConfirmDialog, notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { BackHeader } from '@duncit/ui';
import AudiencePicker from './AudiencePicker';
import WizardActions from './WizardActions';
import {
  AudienceListForm,
  ownerNameFor,
  type AudienceListFormValues,
  type OwnerOption,
} from './audience-list-form';
import {
  activeFilterCount,
  buildFilters,
  EMPTY_FILTERS,
  type AudienceFilterState,
} from './audience-filters';
import { AUDIENCE_PATHS } from '../audiences-page/paths';
import { AUDIENCE_LIST_OWNERS, CREATE_AUDIENCE_LIST } from './queries';
import { useTranslation } from '@duncit/app-settings';

const STEPS = ['Choose the audience', 'Name the list'];

/** Two steps: define who is in the list, then say what the list is. */
export default function CreateAudienceListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useUserData();
  const [step, setStep] = useState(0);
  const [filters, setFilters] = useState<AudienceFilterState>(EMPTY_FILTERS);
  const [matched, setMatched] = useState<number | null>(null);
  // The list holds who the table shows, so what it is searched for is saved with the filters.
  const [searched, setSearched] = useState('');
  const search = searched.trim();
  const [error, setError] = useState<string | null>(null);
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const [createList, { loading: saving }] = useMutation<any>(CREATE_AUDIENCE_LIST);
  const { data, loading: loadingOwners } = useQuery<{ audienceListOwners: OwnerOption[] }>(
    AUDIENCE_LIST_OWNERS,
    { fetchPolicy: 'cache-and-network' },
  );

  const owners = data?.audienceListOwners ?? [];
  const defaultOwnerId = user?.user_id ?? '';
  const filterCount = activeFilterCount(filters) + (search ? 1 : 0);

  const backToLists = () => navigate(AUDIENCE_PATHS.inApp);

  /** Leaving throws away the filters, so say so before it happens. */
  const requestLeave = () => {
    if (filterCount > 0) setConfirmingLeave(true);
    else backToLists();
  };

  const save = async (values: AudienceListFormValues) => {
    setError(null);
    try {
      await createList({
        variables: {
          input: {
            name: values.name,
            description: values.description,
            // Resolved from the picked account, never typed, so the id and
            // the name it saves under cannot disagree.
            owner: ownerNameFor(values.owner_user_id, owners),
            owner_user_id: values.owner_user_id,
            filters: buildFilters(filters),
            search,
            mode: values.mode,
          },
        },
      });
    } catch (error_) {
      setError(parseApiError(error_, 'Could not save the list'));
      return;
    }
    notifySuccess(`“${values.name}” saved`);
    backToLists();
  };

  return (
    <Box>
      <Stack
        direction="row"
        spacing={2}
        sx={{
          alignItems: "flex-start",
          mb: 1
        }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <BackHeader
            onBack={requestLeave}
            backAriaLabel="Back to audience lists"
            eyebrow={t('marketing.audiences.inAppTitle')}
            title={t('marketing.targetAudience.createList')}
          />
        </Box>
        <WizardActions step={step} matched={matched} search={search} saving={saving} onStep={setStep} />
      </Stack>

      <Stepper activeStep={step} sx={{ my: 3, maxWidth: 520 }}>
        {STEPS.map((label) => (
          <Step key={label}>
            <StepLabel>{label}</StepLabel>
          </Step>
        ))}
      </Stepper>

      {/* Step 1 stays mounted so its filter state, table page and scroll survive
          a trip to step 2 and back. */}
      <Box sx={{ display: step === 0 ? 'block' : 'none' }}>
        <Stack spacing={2}>
          <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>
            Filter down to the people you want. On the next step you choose whether the list keeps
            matching new signups or stays as it is now.
          </Typography>
          <AudiencePicker
            filters={filters}
            onFiltersChange={setFilters}
            onCountChange={setMatched}
            onSearchChange={setSearched}
          />
        </Stack>
      </Box>

      {step === 1 && (
        <AudienceListForm
          owners={owners}
          loadingOwners={loadingOwners}
          defaultOwnerId={defaultOwnerId}
          error={error}
          onSubmit={save}
        />
      )}

      {confirmingLeave && (
        <ConfirmDialog
          open
          title={t('marketing.targetAudience.leaveWithoutSaving')}
          message={`You have ${filterCount} filter${filterCount === 1 ? '' : 's'} applied. Leaving now discards them and no list is created.`}
          confirmLabel={t('marketing.targetAudience.discardFilters')}
          confirmColor="error"
          onClose={() => setConfirmingLeave(false)}
          onConfirm={backToLists}
        />
      )}
    </Box>
  );
}
