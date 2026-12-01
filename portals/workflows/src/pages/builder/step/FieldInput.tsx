import { Controller, type Control } from 'react-hook-form';
import { FormControlLabel, FormHelperText, MenuItem, Stack, Switch, TextField } from '@mui/material';
import { ModelSelect, useTranslation } from '@duncit/shell';
import type { StepConfig } from '../../../canvas/graph';
import { asText } from '../../../canvas/text';
import { linesOf } from '../../../lib/format';
import { FIELD_KEYS } from '../../../lib/labels';
import type { FieldSpec, NodeCatalog, Workflow } from '../../../lib/types';
import ArgsField from './ArgsField';
import OptionsField from './OptionsField';
import RulesField from './RulesField';
import ToolField from './ToolField';
import WorkflowField from './WorkflowField';

export interface FieldProps {
  field: FieldSpec;
  label: string;
  value: unknown;
  error?: string;
  onChange: (value: unknown) => void;
}

interface Props {
  field: FieldSpec;
  control: Control<StepConfig>;
  config: StepConfig;
  catalog: NodeCatalog;
  workflow: Workflow;
  nodeId: string;
}

function TextInput({ field, label, value, error, onChange }: Readonly<FieldProps>) {
  const long = field.type === 'LONG_TEXT';
  const number = field.type === 'NUMBER';
  return (
    <TextField
      size="small"
      fullWidth
      required={field.required}
      multiline={long}
      minRows={long ? 3 : undefined}
      maxRows={12}
      label={label}
      value={asText(value)}
      error={Boolean(error)}
      helperText={error ?? field.help}
      onChange={(event) => onChange(number && event.target.value !== '' ? Number(event.target.value) : event.target.value)}
      slotProps={{ htmlInput: number ? { type: 'number', min: field.min ?? undefined, max: field.max ?? undefined, step: 'any' } : {} }}
    />
  );
}

function SwitchInput({ field, label, value, onChange }: Readonly<FieldProps>) {
  const id = `workflow-field-${field.name}`;
  return (
    <Stack>
      <FormControlLabel control={<Switch checked={value === true} onChange={(event) => onChange(event.target.checked)} slotProps={{ input: { 'aria-describedby': id } }} />} label={label} />
      <FormHelperText id={id}>{field.help}</FormHelperText>
    </Stack>
  );
}

function SelectInput({ field, label, value, error, onChange }: Readonly<FieldProps>) {
  return (
    <TextField select size="small" fullWidth label={label} value={asText(value) || field.options[0]} error={Boolean(error)} helperText={error ?? field.help} onChange={(event) => onChange(event.target.value)}>
      {field.options.map((option) => (
        <MenuItem key={option} value={option}>
          {option.replaceAll('_', ' ').toLowerCase()}
        </MenuItem>
      ))}
    </TextField>
  );
}

function ListInput({ field, label, value, error, onChange }: Readonly<FieldProps>) {
  const { t } = useTranslation();
  const rows = Array.isArray(value) ? value.map(asText) : [];
  return (
    <TextField
      size="small"
      fullWidth
      multiline
      minRows={2}
      label={label}
      defaultValue={rows.join('\n')}
      error={Boolean(error)}
      helperText={error ?? `${field.help} ${t('workflows.step.listHint')}`}
      onChange={(event) => onChange(linesOf(event.target.value))}
    />
  );
}

/** The input for one setting, by the type the server gave it. */
export default function FieldInput({ field, control, config, catalog, workflow, nodeId }: Readonly<Props>) {
  const { t } = useTranslation();
  const key = FIELD_KEYS[field.name];
  const label = key ? t(key) : field.name;
  return (
    <Controller
      control={control}
      name={field.name}
      render={({ field: { value, onChange }, fieldState }) => {
        const props: FieldProps = { field, label, value, error: fieldState.error?.message, onChange };
        if (field.name === 'model') return <ModelSelect kind="CHAT" label={label} hint={field.help} value={asText(value)} onChange={onChange} />;
        switch (field.type) {
          case 'BOOLEAN':
            return <SwitchInput {...props} />;
          case 'SELECT':
            return <SelectInput {...props} />;
          case 'LIST':
            return <ListInput {...props} />;
          case 'RULES':
            return <RulesField {...props} operators={catalog.rule_operators} />;
          case 'OPTIONS':
            return <OptionsField {...props} />;
          case 'TOOL':
            return <ToolField {...props} />;
          case 'WORKFLOW':
            return <WorkflowField {...props} ownId={workflow.id} />;
          case 'ARGS':
            return <ArgsField {...props} nodeId={nodeId} toolName={asText(field.name === 'undo_args' ? config.undo_tool : config.tool)} />;
          default:
            return <TextInput {...props} />;
        }
      }}
    />
  );
}
