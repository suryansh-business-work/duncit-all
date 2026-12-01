import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack, TextField, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { TOOL } from '../../../graphql/operations';
import { parseJson } from '../../../lib/format';
import type { Tool } from '../../../lib/types';
import type { FieldProps } from './FieldInput';

interface Schema {
  type?: string;
  enum?: string[];
  description?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
}

const META = /^mcp_/;

const typeOf = (schema: Schema): string => {
  if (schema.enum) return schema.enum.join(' | ');
  return schema.type === 'array' ? `${schema.items ? typeOf(schema.items) : ''}[]` : (schema.type ?? '');
};

/** `input.title *: string`, one line each, an input object's own fields included. */
export function argLines(schema: Schema, prefix = ''): string[] {
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties ?? {})
    .filter(([key]) => prefix !== '' || !META.test(key))
    .flatMap(([key, child]) => {
      if (child.type === 'object' && child.properties && !prefix) return argLines(child, `${key}.`);
      const about = child.description ? ` (${child.description.slice(0, 90)})` : '';
      return [`${prefix}${key}${required.has(key) ? ' *' : ''}: ${typeOf(child)}${about}`];
    });
}

/** A tool's arguments as JSON, with what it takes beside it. */
export default function ArgsField({ field, label, value, error, onChange, toolName, nodeId }: Readonly<FieldProps & { toolName: string; nodeId: string }>) {
  const { t } = useTranslation();
  const [text, setText] = useState(() => JSON.stringify(value ?? {}, null, 2));
  const [bad, setBad] = useState(false);
  const { data } = useQuery<{ workflowTool: Tool }>(TOOL, { variables: { name: toolName }, skip: !toolName });
  const schema = parseJson(data?.workflowTool.parameters_json ?? '{}') as Schema | undefined;
  const lines = schema ? argLines(schema) : [];
  const edit = (next: string) => {
    setText(next);
    const parsed = parseJson(next.trim() || '{}');
    const fine = parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed);
    setBad(!fine);
    if (fine) onChange(parsed);
  };
  return (
    <Stack spacing={1}>
      <TextField
        size="small"
        fullWidth
        multiline
        minRows={3}
        maxRows={16}
        id={`args-${nodeId}-${field.name}`}
        label={label}
        value={text}
        onChange={(event) => edit(event.target.value)}
        error={bad || Boolean(error)}
        helperText={bad ? t('workflows.step.badJson') : (error ?? t('workflows.step.argsHint'))}
        slotProps={{ htmlInput: { spellCheck: false, style: { fontFamily: 'monospace' } } }}
      />
      {lines.length ? (
        <Stack component="ul" sx={{ m: 0, pl: 2 }}>
          {lines.map((line) => (
            <Typography key={line} component="li" variant="caption" sx={{ color: 'text.secondary', wordBreak: 'break-word' }}>
              {line}
            </Typography>
          ))}
        </Stack>
      ) : null}
    </Stack>
  );
}
