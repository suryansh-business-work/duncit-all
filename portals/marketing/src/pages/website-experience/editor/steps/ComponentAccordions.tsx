import { useState, type ReactNode } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Chip, Stack, Typography } from '@mui/material';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useTranslation } from '@duncit/app-settings';
import { PLACEMENT_LABEL } from '../../copy/words';
import type { ComponentDef, ComponentValues, ExperienceFormValues, Registry } from '../../types';
import { componentNames } from '../component-names';

interface Props {
  registry: Registry;
  /** What stands under a component. */
  children: (index: number, def: ComponentDef, component: ComponentValues) => ReactNode;
}

interface SummaryProps {
  name: string;
  component: ComponentValues;
  wrong: boolean;
}

function Summary({ name, component, wrong }: Readonly<SummaryProps>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <Typography variant="subtitle1" component="span" sx={{ fontWeight: 600 }}>
        {name}
      </Typography>
      <Typography variant="body2" component="span" sx={{ color: 'text.secondary' }}>
        {t(PLACEMENT_LABEL[component.placement])}
      </Typography>
      {!component.enabled && <Chip size="small" label={t('marketing.websiteExperience.componentOff')} />}
      {wrong && <Chip size="small" color="error" icon={<ErrorOutlineIcon />} label={t('marketing.websiteExperience.needsFixing')} />}
    </Stack>
  );
}

/** The record's components one under another, one of them open. */
export default function ComponentAccordions({ registry, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, formState } = useFormContext<ExperienceFormValues>();
  const components = useWatch({ control, name: 'components' });
  const [open, setOpen] = useState(components[0]?.id ?? '');
  const names = componentNames(components, t);
  const wrong = formState.errors.components;

  if (components.length === 0) return <Alert severity="info">{t('marketing.websiteExperience.addFirst')}</Alert>;
  return (
    <Stack spacing={1}>
      {components.map((component, index) => {
        const def = registry.get(component.type);
        if (!def) return null;
        return (
          <Accordion
            key={component.id}
            variant="outlined"
            disableGutters
            expanded={open === component.id}
            onChange={(_event, expanded) => setOpen(expanded ? component.id : '')}
            slotProps={{ heading: { component: 'h3' }, transition: { unmountOnExit: true } }}
            data-testid={`component-${index}`}
          >
            <AccordionSummary expandIcon={<ExpandMoreIcon />} id={`component-${component.id}`} aria-controls={`component-panel-${component.id}`}>
              <Summary name={names[component.id]} component={component} wrong={Boolean(wrong?.[index])} />
            </AccordionSummary>
            <AccordionDetails id={`component-panel-${component.id}`}>{children(index, def, component)}</AccordionDetails>
          </Accordion>
        );
      })}
    </Stack>
  );
}
