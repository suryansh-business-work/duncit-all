import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Skeleton, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { EmptyState, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import BusinessForm, { toBusinessInput, type BusinessFormValues } from '../business-form';
import { COMPETITOR_BUSINESSES, DELETE_COMPETITOR_BUSINESS, SAVE_COMPETITOR_BUSINESS } from '../queries';
import { useAction } from '../useAction';
import type { BusinessesState } from '../useBusinesses';
import type { Business, WeightRow } from '../types';
import BusinessCard from './BusinessCard';

interface Props {
  state: BusinessesState;
  readOnly: boolean;
  /** The weights of Settings, which a business without its own follows. */
  defaults: readonly WeightRow[];
}

/** Duncit's businesses: what each is, its own accounts and its weights. Each is scored and compared on its own. */
export default function BusinessesTab({ state, readOnly, defaults }: Readonly<Props>) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const { busy, run } = useAction();
  const refetch = { refetchQueries: [COMPETITOR_BUSINESSES], awaitRefetchQueries: true };
  const [saveBusiness] = useMutation(SAVE_COMPETITOR_BUSINESS, refetch);
  const [deleteBusiness] = useMutation(DELETE_COMPETITOR_BUSINESS, refetch);

  const save = (business: Business | null, values: BusinessFormValues, weights: readonly WeightRow[] | null) =>
    run('saveBusiness', () => saveBusiness({ variables: { id: business?.id ?? null, input: toBusinessInput(values, weights) } }), t('marketing.competitors.saved'));

  const add = async (values: BusinessFormValues) => {
    const done = await save(null, values, null);
    if (done) setAdding(false);
    return done;
  };

  const remove = (business: Business) => {
    const ask = async () => {
      const yes = await confirm({
        title: t('marketing.competitors.settings.deleteBusinessTitle', { vars: { name: business.name } }),
        message: t('marketing.competitors.settings.deleteBusinessBody'),
        confirmLabel: t('marketing.competitors.delete'),
        destructive: true,
      });
      if (yes) await run('deleteBusiness', () => deleteBusiness({ variables: { id: business.id } }), t('marketing.competitors.deleted'));
    };
    fireAndForget(ask(), logs.portal.marketing, 'competitors', 'deleteBusiness');
  };

  if (state.loading) return <Skeleton variant="rectangular" height={240} sx={{ borderRadius: 2 }} data-testid="businesses-loading" />;
  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('marketing.competitors.settings.businessesIntro')}
        </Typography>
        {!readOnly && !adding && (
          <DuncitButton size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)} sx={{ flexShrink: 0 }} data-testid="add-business">
            {t('marketing.competitors.addBusiness')}
          </DuncitButton>
        )}
      </Stack>
      {adding && (
        <SectionCard title={t('marketing.competitors.addBusiness')}>
          <BusinessForm business={null} readOnly={false} busy={busy} onSubmit={add} onCancel={() => setAdding(false)} />
        </SectionCard>
      )}
      {state.businesses.length === 0 && !adding && !state.error && <EmptyState title={t('marketing.competitors.noBusinessTitle')} body={t('marketing.competitors.noBusinessBody')} data-testid="businesses-empty" />}
      {state.businesses.map((business) => (
        <BusinessCard key={business.id} business={business} readOnly={readOnly} busy={busy} defaults={defaults} onSave={(values, weights) => save(business, values, weights)} onRemove={() => remove(business)} />
      ))}
    </Stack>
  );
}
