import { useState } from 'react';
import { Stack, Typography } from '@mui/material';
import { EffortSelect, ModelNotice, type ModelView } from '@duncit/shell';
import { defineDemo } from '../../types';

export const MODEL_NOTICE_MOCK: ModelView = {
  id: 'gpt-6.2-astra',
  kinds: ['CHAT', 'VISION', 'REASONING'],
  enabled: true,
  available: true,
  reasoning: true,
  efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
  effort: 'high',
  default_effort: 'medium',
  input_per_1m: 8,
  output_per_1m: 40,
  per_minute: null,
  per_1m_chars: null,
  high_cost: true,
  times_default: 66.7,
  shutdown_date: null,
  successor: null,
  warnings: [
    { code: 'HIGH_COST', date: null, successor: null, days: null },
    { code: 'HIGH_EFFORT', date: null, successor: null, days: null },
  ],
};

/** An OpenAI model as every picker shows it: its price, its warnings and the efforts it takes. */
export function ModelNoticeDemo(model: Readonly<ModelView>) {
  const [effort, setEffort] = useState(model.effort);
  return (
    <Stack spacing={1.5} sx={{ maxWidth: 480 }}>
      <Typography variant="subtitle2">{model.id}</Typography>
      <ModelNotice model={{ ...model, effort }} />
      <EffortSelect efforts={model.efforts} value={effort} automatic={model.default_effort} onChange={setEffort} />
    </Stack>
  );
}

export const modelNoticeDemo = defineDemo<ModelView>({
  id: 'openai-model-notice',
  title: 'An OpenAI model says what it costs and what to watch out for',
  note:
    'ModelNotice and EffortSelect, the two parts ModelSelect is drawn with. Change a warning code to SHUTDOWN_SOON with a date, days and a successor, or set output_per_1m to null to see a model with no published price.',
  mock: MODEL_NOTICE_MOCK,
  render: (mock) => <ModelNoticeDemo {...mock} />,
});
