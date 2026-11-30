import { Alert, Card, CardContent, Divider, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { useFieldArray, useFormContext } from 'react-hook-form';
import { useTranslation } from '@duncit/app-settings';
import type { CrmAudienceField, LeadType } from '../types';
import MatchSelect from './MatchSelect';
import RuleRow from './RuleRow';
import { MAX_RULES, emptyRule, type CrmAudienceValues } from './crm-audience.types';

interface Props {
  index: number;
  fields: readonly CrmAudienceField[];
  leadTypes: readonly LeadType[];
  onRemove: () => void;
}

/** Filters that are joined to each other before the group is joined to the rest. */
export default function GroupCard({ index, fields, leadTypes, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, formState, watch } = useFormContext<CrmAudienceValues>();
  const rules = useFieldArray({ control, name: `groups.${index}.rules` });
  const joiner = watch(`groups.${index}.match`) === 'ANY' ? t('marketing.crmAudience.or') : t('marketing.crmAudience.and');
  const tooMany = formState.errors.groups?.[index]?.rules?.message ?? formState.errors.groups?.[index]?.rules?.root?.message;
  const number = index + 1;

  return (
    <Card variant="outlined" role="group" aria-label={t('marketing.crmAudience.group', { vars: { number } })}>
      <CardContent>
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700, flex: 1 }}>
              {t('marketing.crmAudience.group', { vars: { number } })}
            </Typography>
            <MatchSelect name={`groups.${index}.match`} label={t('marketing.crmAudience.matchRules')} />
            <DuncitIconButton aria-label={t('marketing.crmAudience.removeGroup', { vars: { number } })} onClick={onRemove}>
              <DeleteOutlineIcon fontSize="small" />
            </DuncitIconButton>
          </Stack>
          {rules.fields.map((item, rule) => (
            <Stack key={item.id} spacing={1.5}>
              {rule > 0 && <Divider textAlign="left">{joiner}</Divider>}
              <RuleRow group={index} rule={rule} fields={fields} leadTypes={leadTypes} onRemove={() => rules.remove(rule)} />
            </Stack>
          ))}
          {tooMany && <Alert severity="error">{tooMany}</Alert>}
          <DuncitButton
            size="small"
            startIcon={<AddIcon />}
            disabled={rules.fields.length >= MAX_RULES}
            onClick={() => rules.append(emptyRule())}
            sx={{ alignSelf: 'flex-start' }}
          >
            {t('marketing.crmAudience.addFilter')}
          </DuncitButton>
        </Stack>
      </CardContent>
    </Card>
  );
}
