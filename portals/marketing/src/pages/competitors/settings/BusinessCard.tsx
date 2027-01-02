import { useId, useState, type ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, FormControlLabel, FormHelperText, Skeleton, Stack, Switch, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { SectionCard, StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import BusinessForm, { toBusinessValues, type BusinessFormValues } from '../business-form';
import { STATUS_COLORS } from '../copy';
import SourcesPanel from '../detail/SourcesPanel';
import { COMPETITOR_OWN_SOURCES } from '../queries';
import { WeightsForm } from '../settings-form';
import type { Business, Source, WeightRow } from '../types';

interface SectionProps {
  businessId: string;
}

/** Our own accounts in the business: what Duncit's score there is made from. Read when the section is opened. */
function OwnSources({ businessId }: Readonly<SectionProps>) {
  const { data, error, refetch } = useQuery<{ competitorOwnSources: Source[] }>(COMPETITOR_OWN_SOURCES, { variables: { business_id: businessId }, fetchPolicy: 'cache-and-network' });
  if (error) return <Alert severity="error">{parseApiError(error)}</Alert>;
  if (!data) return <Skeleton variant="rectangular" height={120} sx={{ borderRadius: 2 }} data-testid="own-sources-loading" />;
  return <SourcesPanel owner="OWN" ownerId={businessId} sources={data.competitorOwnSources} onChanged={() => fireAndForget(refetch(), logs.portal.marketing, 'competitors', 'ownSources')} />;
}

interface WeightsProps {
  business: Business;
  readOnly: boolean;
  busy: boolean;
  defaults: readonly WeightRow[];
  onSave: (weights: readonly WeightRow[] | null) => Promise<boolean>;
}

/** The business's own weights, or those of Settings while the switch is off. */
function BusinessWeights({ business, readOnly, busy, defaults, onSave }: Readonly<WeightsProps>) {
  const { t } = useTranslation();
  const [own, setOwn] = useState(business.weights !== null);
  const hintId = useId();
  const toggle = (next: boolean) => {
    setOwn(next);
    if (next || !business.weights) return;
    const follow = async () => {
      // Refused: the business keeps its own weights, so the switch says so again.
      if (!(await onSave(null))) setOwn(true);
    };
    fireAndForget(follow(), logs.portal.marketing, 'competitors', 'weights');
  };
  return (
    <Stack spacing={1.5}>
      <Box>
        <FormControlLabel
          control={<Switch checked={own} disabled={readOnly || busy} onChange={(event) => toggle(event.target.checked)} slotProps={{ input: { 'aria-describedby': hintId } }} />}
          label={t('marketing.competitors.settings.ownWeights')}
        />
        <FormHelperText id={hintId} sx={{ mt: 0, ml: 0 }}>
          {t('marketing.competitors.settings.ownWeightsHint')}
        </FormHelperText>
      </Box>
      {own ? (
        <WeightsForm weights={business.weights ?? defaults} readOnly={readOnly} busy={busy} onSubmit={onSave} />
      ) : (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('marketing.competitors.settings.followsDefaults')}
        </Typography>
      )}
    </Stack>
  );
}

interface FoldProps {
  id: string;
  title: string;
  children: ReactNode;
}

/** A part of the card that is drawn, and read, only once it is opened. */
function Fold({ id, title, children }: Readonly<FoldProps>) {
  return (
    <Accordion variant="outlined" disableGutters slotProps={{ transition: { unmountOnExit: true } }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />} aria-controls={`${id}-panel`} id={`${id}-header`}>
        <Typography variant="subtitle2">{title}</Typography>
      </AccordionSummary>
      <AccordionDetails>{children}</AccordionDetails>
    </Accordion>
  );
}

interface Props {
  business: Business;
  readOnly: boolean;
  busy: boolean;
  defaults: readonly WeightRow[];
  onSave: (values: BusinessFormValues, weights: readonly WeightRow[] | null) => Promise<boolean>;
  onRemove: () => void;
}

/** One business: what it is, our own accounts in it, and what its score is made of. */
export default function BusinessCard({ business, readOnly, busy, defaults, onSave, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const status = business.is_active ? 'ACTIVE' : 'PAUSED';
  return (
    <SectionCard
      title={business.name}
      subtitle={business.description}
      action={<StatusChip status={status} colorMap={STATUS_COLORS} label={t(business.is_active ? 'marketing.competitors.status.active' : 'marketing.competitors.status.paused')} />}
    >
      <Stack spacing={1.5} data-testid={`business-card-${business.id}`}>
        <Fold id={`business-${business.id}`} title={t('marketing.competitors.settings.businessDetails')}>
          <BusinessForm business={business} readOnly={readOnly} busy={busy} onSubmit={(values) => onSave(values, business.weights)} />
        </Fold>
        <Fold id={`own-${business.id}`} title={t('marketing.competitors.settings.ownAccounts')}>
          <OwnSources businessId={business.id} />
        </Fold>
        <Fold id={`weights-${business.id}`} title={t('marketing.competitors.settings.weightsTitle')}>
          <BusinessWeights business={business} readOnly={readOnly} busy={busy} defaults={defaults} onSave={(weights) => onSave(toBusinessValues(business), weights)} />
        </Fold>
        {!readOnly && (
          <DuncitButton size="small" color="error" startIcon={<DeleteOutlineIcon />} disabled={busy} onClick={onRemove} sx={{ alignSelf: 'flex-start' }}>
            {t('marketing.competitors.settings.deleteBusiness')}
          </DuncitButton>
        )}
      </Stack>
    </SectionCard>
  );
}
