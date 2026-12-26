import { useEffect, useMemo, useRef } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { CanvasNode, StepConfig } from '../../../canvas/graph';
import type { FieldSpec, NodeCatalog, NodeKind, Workflow } from '../../../lib/types';
import FieldInput from './FieldInput';
import { stepSchema } from './schema';

interface Props {
  node: CanvasNode;
  meta: NodeKind;
  catalog: NodeCatalog;
  workflow: Workflow;
  onChange: (config: StepConfig) => void;
}

const is = (config: StepConfig, name: string, ...values: string[]) => values.includes(String(config[name]));

/** A Start that messages or comments also start. */
const listens = (config: StepConfig) => Boolean(config.starts_on) && !is(config, 'starts_on', 'HAND');

/** Settings that only mean something beside another one. */
const SHOWN_WHEN: Readonly<Record<string, Readonly<Record<string, (config: StepConfig) => boolean>>>> = {
  start: { accounts: listens, chats: (c) => is(c, 'starts_on', 'WHATSAPP_MESSAGE'), keywords: listens, max_per_hour: listens },
  whatsapp_send: { url: (c) => is(c, 'content', 'IMAGE', 'VIDEO', 'DOCUMENT'), choices: (c) => is(c, 'content', 'POLL'), many_answers: (c) => is(c, 'content', 'POLL') },
  social_post: { scheduled_at: (c) => is(c, 'publish', 'SCHEDULE') },
  boost_create: { link_url: (c) => is(c, 'goal', 'TRAFFIC') },
  delay: { amount: (c) => !is(c, 'mode', 'UNTIL'), unit: (c) => !is(c, 'mode', 'UNTIL'), until: (c) => is(c, 'mode', 'UNTIL') },
  ai_compose: { shape: (c) => is(c, 'format', 'JSON') },
  http_request: { body: (c) => !is(c, 'method', 'GET') },
  transform: {
    path: (c) => is(c, 'operation', 'PICK', 'SORT', 'UNIQUE', 'MAP'),
    rules: (c) => is(c, 'operation', 'FILTER'),
    direction: (c) => is(c, 'operation', 'SORT'),
    limit: (c) => is(c, 'operation', 'LIMIT'),
    text: (c) => is(c, 'operation', 'TEXT'),
  },
};

const shown = (kind: string, field: FieldSpec, config: StepConfig): boolean => {
  if (field.name === 'retry_wait_seconds') return Number(config.retries) > 0;
  return SHOWN_WHEN[kind]?.[field.name]?.(config) ?? true;
};

/**
 * A step's settings, drawn from what the server says the kind takes. Every edit
 * goes straight into the drawing, valid or not (a draft may be incomplete); the
 * messages under the fields are the schema's, and the server checks again on save.
 */
export default function StepFields({ node, meta, catalog, workflow, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => stepSchema(meta.fields, t), [meta, t]);
  const { control, watch, trigger } = useForm<StepConfig>({ defaultValues: node.data.config, resolver: zodResolver(schema) as unknown as Resolver<StepConfig>, mode: 'onChange' });
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  useEffect(() => {
    const subscription = watch((values, info) => {
      // `name` is there on a person's edit and absent when the form fills itself.
      if (info.name) changeRef.current({ ...values });
    });
    return () => subscription.unsubscribe();
  }, [watch]);
  useEffect(() => {
    trigger().catch(() => undefined);
  }, [trigger]);
  const config = node.data.config;
  return (
    <Stack spacing={2}>
      {meta.fields
        .filter((field) => shown(node.data.kind, field, config))
        .map((field) => (
          <FieldInput key={field.name} field={field} control={control} config={config} catalog={catalog} workflow={workflow} nodeId={node.id} />
        ))}
    </Stack>
  );
}
