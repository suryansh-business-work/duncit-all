import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfAdminCategory } from '@duncit/category';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useStrategicTranslation } from '@duncit/strategic-network';
import { STRATEGIC_TYPE_TAB_KEY, STRATEGIC_TYPES } from '@duncit/utils';
import { buildResearchSchema } from './research.schema';
import { CUSTOM_RADIUS, emptyResearchForm, NO_REPEAT, RADIUS_CHOICES, REPEAT_DAYS, RESEARCH_LIMITS as LIMITS, type ResearchFormValues } from './research.types';

interface Props {
  /** The centres, by name, for the title. */
  names: readonly string[];
  onClose: () => void;
  onSubmit: (values: ResearchFormValues) => Promise<void>;
}

const GRID = { display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, columnGap: 2, rowGap: 0.5 } as const;

/** What to look for around the chosen centres. The places themselves are never typed: the server finds them. */
export default function ResearchForm({ names, onClose, onSubmit }: Readonly<Props>) {
  const { t } = useStrategicTranslation();
  const { control, handleSubmit } = useForm<ResearchFormValues>({
    defaultValues: emptyResearchForm(),
    resolver: zodResolver(buildResearchSchema(t)),
    mode: 'onTouched',
  });
  const custom = useWatch({ control, name: 'radius' }) === CUSTOM_RADIUS;
  const submit = handleSubmit(onSubmit);
  const number = (name: 'min_quality_score' | 'min_compatibility_score' | 'min_capacity' | 'max_capacity' | 'max_price', label: string) => (
    <RhfTextField control={control} name={name} label={label} type="number" slotProps={{ htmlInput: { min: 0, 'data-testid': `research-${name}` } }} />
  );

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md" aria-labelledby="strategic-research-title" data-testid="research-dialog">
      <DialogTitle id="strategic-research-title">{t('strategic.research.title')}</DialogTitle>
      <DialogContent>
        <Stack component="form" noValidate onSubmit={submit} spacing={1.5}>
          <Typography variant="subtitle2">{t('strategic.research.centres', { count: names.length, vars: { name: names[0] } })}</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('strategic.research.hint')}
          </Typography>
          <Box sx={GRID}>
            <RhfSelect
              control={control}
              name="radius"
              label={t('strategic.research.radius')}
              options={[...RADIUS_CHOICES.map((km) => ({ value: km, label: t('strategic.units.km', { vars: { km } }) })), { value: CUSTOM_RADIUS, label: t('strategic.research.custom') }]}
              data-testid="research-radius"
            />
            {custom ? (
              <RhfTextField
                control={control}
                name="custom_radius"
                label={t('strategic.research.customRadius')}
                type="number"
                slotProps={{ htmlInput: { min: LIMITS.radiusMin, max: LIMITS.radiusMax, step: 0.5, 'data-testid': 'research-custom-radius' } }}
              />
            ) : null}
            <RhfSelect
              control={control}
              name="targets"
              multiple
              label={t('strategic.research.look')}
              options={STRATEGIC_TYPES.map((type) => ({ value: type, label: t(STRATEGIC_TYPE_TAB_KEY[type]) }))}
              data-testid="research-targets"
            />
            <RhfSelect
              control={control}
              name="sources"
              multiple
              label={t('strategic.research.sources')}
              options={[
                { value: 'onboarded', label: t('strategic.research.includeOnboarded') },
                { value: 'crm', label: t('strategic.research.includeCrm') },
                { value: 'new', label: t('strategic.research.includeNew') },
              ]}
              data-testid="research-sources"
            />
          </Box>
          <RhfAdminCategory control={control} name="category" legend={t('strategic.research.category')} />
          <RhfTextField control={control} name="keywords" label={t('strategic.research.keywords')} hint={t('strategic.research.keywordsHint')} slotProps={{ htmlInput: { 'data-testid': 'research-keywords' } }} />
          <Typography variant="subtitle2" component="h3">
            {t('strategic.research.more')}
          </Typography>
          <Box sx={GRID}>
            {number('min_quality_score', t('strategic.research.minQuality'))}
            {number('min_compatibility_score', t('strategic.research.minCompatibility'))}
            {number('min_capacity', t('strategic.research.minCapacity'))}
            {number('max_capacity', t('strategic.research.maxCapacity'))}
            {number('max_price', t('strategic.research.maxPrice'))}
            <RhfSelect
              control={control}
              name="every_days"
              label={t('strategic.research.repeat')}
              options={[{ value: NO_REPEAT, label: t('strategic.research.repeatNever') }, ...REPEAT_DAYS.map((days) => ({ value: days, label: t('strategic.research.repeatDays', { vars: { days } }) }))]}
              data-testid="research-repeat"
            />
            <RhfSwitch control={control} name="require_contact" label={t('strategic.research.requireContact')} />
            <RhfSwitch control={control} name="require_events" label={t('strategic.research.requireEvents')} />
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('strategic.cancel')}</DuncitButton>
        <DuncitButton variant="contained" onClick={() => submit()} data-testid="research-submit">
          {t('strategic.research.submit')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
