import type { FieldDocs } from '../field-docs';

/** Tech › Environment › OpenAI › Models: the limits only — the texts are the schema's own. */
export const OPENAI_MODEL_DOCS: FieldDocs = {
  'MUTATION:updateOpenAiModelLimits': {
    args: {
      'input.high_input_per_1m': { minimum: 0.01, maximum: 10_000 },
      'input.high_output_per_1m': { minimum: 0.01, maximum: 10_000 },
      'input.shutdown_warn_days': { minimum: 1, maximum: 365 },
    },
  },
};
