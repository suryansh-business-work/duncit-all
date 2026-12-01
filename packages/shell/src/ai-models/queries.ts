import { gql, type TypedDocumentNode } from '@apollo/client';
import type { OpenAiModel, OpenAiModelKind, OpenAiModelOptions } from '@duncit/gql-types';

/** Everything a picker, a price or a warning is drawn from. */
export const OPENAI_MODEL_FIELDS = gql`
  fragment OpenAiModelFields on OpenAiModel {
    id
    kinds
    enabled
    available
    reasoning
    efforts
    effort
    default_effort
    input_per_1m
    output_per_1m
    per_minute
    per_1m_chars
    high_cost
    times_default
    shutdown_date
    successor
    warnings {
      code
      date
      successor
      days
    }
  }
`;

/** The fields the fragment selects — what every console that draws a model has. */
export type ModelView = Pick<
  OpenAiModel,
  | 'id'
  | 'kinds'
  | 'enabled'
  | 'available'
  | 'reasoning'
  | 'efforts'
  | 'effort'
  | 'default_effort'
  | 'input_per_1m'
  | 'output_per_1m'
  | 'per_minute'
  | 'per_1m_chars'
  | 'high_cost'
  | 'times_default'
  | 'shutdown_date'
  | 'successor'
  | 'warnings'
>;

export interface OpenAiModelOptionsData {
  openAiModelOptions: Pick<OpenAiModelOptions, 'kind' | 'default_model'> & { options: ModelView[] };
}

/** The switched-on models of one kind and the default the picker starts on. */
export const OPENAI_MODEL_OPTIONS: TypedDocumentNode<OpenAiModelOptionsData, { kind: OpenAiModelKind }> = gql`
  query OpenAiModelOptions($kind: OpenAiModelKind!) {
    openAiModelOptions(kind: $kind) {
      kind
      default_model
      options {
        ...OpenAiModelFields
      }
    }
  }
  ${OPENAI_MODEL_FIELDS}
`;
