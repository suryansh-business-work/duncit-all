import { useMemo } from 'react';
import { useFieldArray } from 'react-hook-form';
import { Alert, Stack, Tooltip } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { routeRemovalMap, routesOf } from '../../graph-io';
import { useTranslation } from '../../i18n';
import { MAX_ROUTES } from '../../limits';
import type { ConfigProps } from './config-props';
import { keywordRouterSchema, type KeywordRouterValues } from './bot-schemas';
import { str } from './schemas';
import { useNodeForm } from './useNodeForm';

/**
 * Route by keyword — one exit per route, checked in order, plus "Anything
 * else". Adding or removing a route changes the step's exits, so those two
 * write the graph themselves (with the exit renames a removal needs) before the
 * form moves its rows; typing in a route goes through the usual write-through.
 */
export default function KeywordRouterConfig({ nodeId, config, onChange }: Readonly<ConfigProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => keywordRouterSchema(t), [t]);
  const values: KeywordRouterValues = {
    input: str(config.input),
    routes: routesOf(config).map((keywords) => ({ keywords })),
  };
  const { control, getValues } = useNodeForm(nodeId, schema, values, (next) => onChange({ ...config, ...next }));
  const { fields, append, remove } = useFieldArray({ control, name: 'routes' });

  const addRoute = () => {
    const routes = [...getValues('routes'), { keywords: '' }];
    onChange({ ...config, ...getValues(), routes });
    append({ keywords: '' }, { shouldFocus: true });
  };

  const removeRoute = (index: number) => {
    const current = getValues('routes');
    const routes = current.filter((_route, position) => position !== index);
    onChange({ ...config, ...getValues(), routes }, routeRemovalMap(index, current.length));
    remove(index);
  };

  return (
    <Stack spacing={2}>
      <Alert severity="info">{t('ai.automation.inspector.router.note')}</Alert>
      <RhfTextField
        control={control}
        name="input"
        label={t('ai.automation.inspector.router.input')}
        hint={t('ai.automation.inspector.router.inputHint')}
        size="small"
      />
      {fields.map((field, index) => (
        <Stack key={field.id} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
          <RhfTextField
            control={control}
            name={`routes.${index}.keywords`}
            label={t('ai.automation.inspector.router.route', { vars: { n: index + 1 } })}
            hint={t('ai.automation.inspector.router.routeHint')}
            size="small"
            fullWidth
            required
          />
          <Tooltip title={t('ai.automation.inspector.router.remove', { vars: { n: index + 1 } })}>
            <span>
              <DuncitIconButton
                size="small"
                disabled={fields.length <= 1}
                aria-label={t('ai.automation.inspector.router.remove', { vars: { n: index + 1 } })}
                onClick={() => removeRoute(index)}
                data-testid={`automation-router-remove-${index}`}
              >
                <DeleteOutlinedIcon fontSize="small" />
              </DuncitIconButton>
            </span>
          </Tooltip>
        </Stack>
      ))}
      <DuncitButton
        size="small"
        variant="outlined"
        startIcon={<AddIcon />}
        disabled={fields.length >= MAX_ROUTES}
        onClick={addRoute}
        sx={{ alignSelf: 'flex-start' }}
      >
        {t('ai.automation.inspector.router.add')}
      </DuncitButton>
    </Stack>
  );
}
