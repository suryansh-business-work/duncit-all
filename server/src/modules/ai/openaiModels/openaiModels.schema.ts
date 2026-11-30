import gql from 'graphql-tag';

export const openAiModelTypeDefs = gql`
  "What an OpenAI model can be picked for: CHAT text answers, VISION reads images, REASONING deep thinking with an effort, EMBEDDING search indexing, TRANSCRIPTION voice to text, SPEECH text to voice, IMAGE makes images, OTHER none of these. One model can be several."
  enum OpenAiModelKind {
    CHAT
    VISION
    REASONING
    EMBEDDING
    TRANSCRIPTION
    SPEECH
    IMAGE
    OTHER
  }

  enum OpenAiModelWarningCode {
    "Either rate reaches the high-cost mark set in the Tech portal."
    HIGH_COST
    "Its effort setting bills many reasoning tokens as output."
    HIGH_EFFORT
    "OpenAI announced the day it stops serving it."
    SHUTDOWN_SOON
    SHUT_DOWN
    "Missing from the list OpenAI returns for this API key."
    NOT_AVAILABLE
    "No source has a price for it, so its cost cannot be shown."
    UNPRICED
    PREVIEW
  }

  type OpenAiModelWarning {
    code: OpenAiModelWarningCode!
    "yyyy-MM-dd of the shutdown, for the shutdown warnings."
    date: String
    "The model OpenAI names as the replacement."
    successor: String
    "Days until the shutdown."
    days: Int
  }

  "One model the OpenAI key can use, with its live price and warnings."
  type OpenAiModel {
    "OpenAI's own model id."
    id: ID!
    kinds: [OpenAiModelKind!]!
    "Switched on in the Tech portal: offered in every model picker."
    enabled: Boolean!
    "False once OpenAI stops serving it."
    available: Boolean!
    reasoning: Boolean!
    "The reasoning efforts it accepts, least to most. Empty when it takes none."
    efforts: [String!]!
    "The effort it is called with; empty leaves it to OpenAI."
    effort: String!
    "What OpenAI uses when no effort is sent; empty when unknown."
    default_effort: String!
    "The kinds it is the default model of."
    default_for: [OpenAiModelKind!]!
    "How many places (prompts, Ask Duncit, Duncit Intel) name this model instead of the default."
    pinned_in: Int!
    "USD per 1,000,000 input tokens."
    input_per_1m: Float
    "USD per 1,000,000 output tokens."
    output_per_1m: Float
    cached_input_per_1m: Float
    "USD per minute of audio."
    per_minute: Float
    "USD per 1,000,000 characters."
    per_1m_chars: Float
    "OPENAI (its pricing page), FEED (the public price feed) or empty."
    price_source: String!
    high_cost: Boolean!
    "How many times the output price of the default model of its kind."
    times_default: Float
    context_tokens: Int
    max_output_tokens: Int
    shutdown_date: String
    successor: String
    released_at: String
    warnings: [OpenAiModelWarning!]!
    updated_by_name: String
  }

  type OpenAiModelTablePage {
    rows: [OpenAiModel!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type OpenAiDefaultModel {
    kind: OpenAiModelKind!
    "Empty when none is chosen."
    model: String!
    "What calls of this kind run on right now; differs once OpenAI closes the chosen model."
    runs_on: String!
    details: OpenAiModel
  }

  "The OpenAI model catalogue's state: defaults, warning limits and the last live read."
  type OpenAiModelCatalog {
    "False until an OpenAI key is set in Tech › Environment."
    configured: Boolean!
    total: Int!
    enabled: Int!
    defaults: [OpenAiDefaultModel!]!
    "USD per 1,000,000 tokens from which a model is marked high cost."
    high_input_per_1m: Float!
    high_output_per_1m: Float!
    shutdown_warn_days: Int!
    synced_at: String
    price_synced_at: String
    "Why the last live read failed, when it did."
    sync_error: String
    "Price and capability sources that did not answer; older values are shown for them."
    source_errors: [String!]!
  }

  "What a model picker offers: the switched-on models of one kind, and the default it starts on."
  type OpenAiModelOptions {
    kind: OpenAiModelKind!
    default_model: String!
    options: [OpenAiModel!]!
  }

  input OpenAiModelLimitsInput {
    "USD per 1,000,000 input tokens from which a model is marked high cost, 0.01 to 10000."
    high_input_per_1m: Float!
    "USD per 1,000,000 output tokens from which a model is marked high cost, 0.01 to 10000."
    high_output_per_1m: Float!
    "How many days before its shutdown a model is warned about, 1 to 365."
    shutdown_warn_days: Int!
  }

  extend type Query {
    "The default OpenAI model of each kind of work and the model it runs on right now, the cost warning marks and when models and prices were last read. Reads OpenAI again first when the list is older than an hour."
    openAiModelCatalog: OpenAiModelCatalog!
    "Every model OpenAI lists for the key, with its switch, efforts, live price in USD, warnings, shutdown date and replacement. Filter by kinds, enabled, efforts or price."
    openAiModelsTable(query: TableQueryInput): OpenAiModelTablePage!
    "What a model picker offers: the switched-on models of one kind with their price and warnings, and the default it starts on."
    openAiModelOptions(kind: OpenAiModelKind!): OpenAiModelOptions!
  }

  extend type Mutation {
    "Read the models, prices, efforts and shutdown dates from OpenAI and the public price sources now. Switches, efforts and defaults are never changed by it."
    syncOpenAiModels: OpenAiModelCatalog!
    "Offer a model in every console's picker, or stop. A default model cannot be switched off, nor a closed or unlisted one on. Places that name a switched-off model run on the default of their kind."
    setOpenAiModelEnabled(
      "OpenAI's model id, exactly as openAiModelsTable lists it."
      model: ID!
      "true offers it, false stops."
      enabled: Boolean!
    ): OpenAiModel!
    "The reasoning effort a model is called with. OpenAI bills the thinking as output, so a higher effort costs more per answer."
    setOpenAiModelEffort(
      "OpenAI's model id, exactly as openAiModelsTable lists it."
      model: ID!
      "One of that model's own efforts (from none, minimal, low, medium, high, xhigh, max), or an empty string to leave it to OpenAI."
      effort: String!
    ): OpenAiModel!
    "The model every AI feature of a kind runs on unless it names its own. Also switches the model on. Changes what OpenAI bills from the next call. IMAGE and OTHER have no default."
    setOpenAiDefaultModel(
      kind: OpenAiModelKind!
      "A model of that kind, exactly as openAiModelsTable lists it."
      model: ID!
    ): OpenAiModelCatalog!
    "When a model counts as high cost, and how early a shutdown is warned about."
    updateOpenAiModelLimits(input: OpenAiModelLimitsInput!): OpenAiModelCatalog!
  }
`;
