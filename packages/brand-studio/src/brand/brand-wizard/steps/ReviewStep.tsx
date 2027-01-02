import { Alert, Box, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import { DuncitButton } from '@duncit/buttons';
import { InfoRow, SectionCard } from '@duncit/ui';
import type { BrandStepState, BrandWizardStepKey } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { BrandFormValues } from '../../schema';
import type { BrandIntegrations, BrandShippingMode } from '../../queries';
import { brandAccountsReady, brandStepLabels } from '@duncit/forms/schemas';
import { brandReviewSections, type BrandReviewSection } from '@duncit/forms/schemas';

interface SectionProps {
  section: BrandReviewSection;
  title: string;
  locked: boolean;
  notProvided: string;
  editLabel: string;
  onEdit: () => void;
  /** The member apps' phone layout: label at the start, value at the end of each line. */
  appLayout?: boolean;
}

/** One step's rows with its Edit link. Hoisted to module scope (S6478). */
function ReviewSectionCard({ section, title, locked, notProvided, editLabel, onEdit, appLayout }: Readonly<SectionProps>) {
  const action = locked ? undefined : (
    <DuncitButton size="small" startIcon={<EditIcon />} onClick={onEdit} data-testid={`brand-review-edit-${section.key}`}>
      {editLabel}
    </DuncitButton>
  );
  const color = (value: string) => (value ? 'text.primary' : 'text.secondary');
  return (
    <SectionCard title={title} action={action}>
      {appLayout ? (
        <Stack spacing={1.25}>
          {section.rows.map((row) => (
            <Box key={row.label} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {row.label}
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 700, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere', color: color(row.value) }}>
                {row.value || notProvided}
              </Typography>
            </Box>
          ))}
        </Stack>
      ) : (
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' } }}>
          {section.rows.map((row) => (
            <InfoRow key={row.label} label={row.label} value={row.value || notProvided} valueSx={{ color: color(row.value) }} />
          ))}
        </Box>
      )}
    </SectionCard>
  );
}

interface Props {
  values: BrandFormValues;
  states: BrandStepState[];
  shippingMode: BrandShippingMode | null | undefined;
  integrations: BrandIntegrations | undefined;
  locked: boolean;
  onJump: (key: BrandWizardStepKey) => void;
  appLayout?: boolean;
}

/** Step 8 — everything at a glance, an Edit link per section, and what still blocks submission. */
export default function ReviewStep({ values, states, shippingMode, integrations, locked, onJump, appLayout }: Readonly<Props>) {
  const { t } = useTranslation();
  const labels = brandStepLabels(t);
  const ready = brandAccountsReady(shippingMode, integrations);
  // Integration is owed for going live, not for submission — never listed as blocking.
  const blocking = states.filter((state) => state.key !== 'integration' && state.required && !state.complete);
  const notProvided = t('partners.brandWizard.review.notProvided');
  const editLabel = t('partners.brandWizard.review.edit');

  return (
    <Stack spacing={2}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('partners.brandWizard.review.intro')}
      </Typography>
      <Alert severity={ready ? 'success' : 'info'} data-testid="brand-review-integrations">
        {ready ? t('partners.brandWizard.review.integrationsOk') : t('partners.brandWizard.review.integrationsMissing')}
      </Alert>
      {blocking.length > 0 && (
        <Alert severity="warning" data-testid="brand-review-blocked">
          <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
            {t('partners.brandWizard.blockedTitle')}
          </Typography>
          <Typography variant="body2">{t('partners.brandWizard.blockedIntro')}</Typography>
          <List dense disablePadding>
            {blocking.map((state) => (
              <ListItem key={state.key} disableGutters sx={{ py: 0 }}>
                <ListItemText primary={labels[state.key]} slotProps={{ primary: { variant: 'body2' } }} />
              </ListItem>
            ))}
          </List>
        </Alert>
      )}
      {brandReviewSections(t, values).map((section) => (
        <ReviewSectionCard
          key={section.key}
          section={section}
          title={labels[section.key]}
          locked={locked}
          notProvided={notProvided}
          editLabel={editLabel}
          onEdit={() => onJump(section.key)}
          appLayout={appLayout}
        />
      ))}
    </Stack>
  );
}
