import { gql, type TypedDocumentNode } from '@apollo/client';
import { OPENAI_MODEL_FIELDS, type ModelView } from '@duncit/shell';
import type { OpenAiModel, OpenAiModelCatalog, OpenAiModelKind, OpenAiModelLimitsInput } from '@duncit/gql-types';

/** One row of the models table. */
export type ModelRow = ModelView & Pick<OpenAiModel, 'default_for' | 'pinned_in' | 'price_source' | 'context_tokens' | 'released_at' | 'updated_by_name'>;

export interface DefaultRow {
  kind: OpenAiModelKind;
  model: string;
  runs_on: string;
}

export type CatalogView = Omit<OpenAiModelCatalog, '__typename' | 'defaults'> & { defaults: DefaultRow[] };

const CATALOG_FIELDS = gql`
  fragment OpenAiModelCatalogFields on OpenAiModelCatalog {
    configured
    total
    enabled
    defaults {
      kind
      model
      runs_on
    }
    high_input_per_1m
    high_output_per_1m
    shutdown_warn_days
    synced_at
    price_synced_at
    sync_error
    source_errors
  }
`;

const ROW_FIELDS = gql`
  fragment OpenAiModelRowFields on OpenAiModel {
    ...OpenAiModelFields
    default_for
    pinned_in
    price_source
    context_tokens
    released_at
    updated_by_name
  }
  ${OPENAI_MODEL_FIELDS}
`;

export const OPENAI_MODEL_CATALOG: TypedDocumentNode<{ openAiModelCatalog: CatalogView }> = gql`
  query OpenAiModelCatalog {
    openAiModelCatalog {
      ...OpenAiModelCatalogFields
    }
  }
  ${CATALOG_FIELDS}
`;

/** Server-side table page (search/sort/filter/paginate). */
export const OPENAI_MODELS_TABLE = gql`
  query OpenAiModelsTable($query: TableQueryInput) {
    openAiModelsTable(query: $query) {
      total
      rows {
        ...OpenAiModelRowFields
      }
    }
  }
  ${ROW_FIELDS}
`;

export const SYNC_OPENAI_MODELS: TypedDocumentNode<{ syncOpenAiModels: CatalogView }> = gql`
  mutation SyncOpenAiModels {
    syncOpenAiModels {
      ...OpenAiModelCatalogFields
    }
  }
  ${CATALOG_FIELDS}
`;

export const SET_OPENAI_MODEL_ENABLED: TypedDocumentNode<{ setOpenAiModelEnabled: ModelRow }, { model: string; enabled: boolean }> = gql`
  mutation SetOpenAiModelEnabled($model: ID!, $enabled: Boolean!) {
    setOpenAiModelEnabled(model: $model, enabled: $enabled) {
      ...OpenAiModelRowFields
    }
  }
  ${ROW_FIELDS}
`;

export const SET_OPENAI_MODEL_EFFORT: TypedDocumentNode<{ setOpenAiModelEffort: ModelRow }, { model: string; effort: string }> = gql`
  mutation SetOpenAiModelEffort($model: ID!, $effort: String!) {
    setOpenAiModelEffort(model: $model, effort: $effort) {
      ...OpenAiModelRowFields
    }
  }
  ${ROW_FIELDS}
`;

export const SET_OPENAI_DEFAULT_MODEL: TypedDocumentNode<{ setOpenAiDefaultModel: CatalogView }, { kind: OpenAiModelKind; model: string }> = gql`
  mutation SetOpenAiDefaultModel($kind: OpenAiModelKind!, $model: ID!) {
    setOpenAiDefaultModel(kind: $kind, model: $model) {
      ...OpenAiModelCatalogFields
    }
  }
  ${CATALOG_FIELDS}
`;

export const UPDATE_OPENAI_MODEL_LIMITS: TypedDocumentNode<{ updateOpenAiModelLimits: CatalogView }, { input: OpenAiModelLimitsInput }> = gql`
  mutation UpdateOpenAiModelLimits($input: OpenAiModelLimitsInput!) {
    updateOpenAiModelLimits(input: $input) {
      ...OpenAiModelCatalogFields
    }
  }
  ${CATALOG_FIELDS}
`;
