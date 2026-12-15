import gql from 'graphql-tag';

export const callWorkflowTypeDefs = gql`
  "The kind of a call workflow node, as React Flow names its node types."
  enum CrmCallWorkflowNodeType {
    "Where the workflow begins. Exactly one per workflow, with no arrows into it."
    start
    "A line or goal for the AI to say, in data.text."
    say
    "A question for the AI to ask, in data.text; its arrows branch by the answer, each with data.condition."
    ask
    "Reads one live data source, in data.source."
    data
    "A check the AI makes, in data.text; its arrows branch by the result, each with data.condition."
    condition
    "Runs one allow-listed CRM action, in data.action."
    action
    "Ends the workflow; data.text is an optional closing line."
    end
  }

  "The live data a data node may read. Contact numbers, emails, GST, bank and ID numbers are never read."
  enum CrmCallWorkflowDataSource {
    "The lead's name, type, city, stage, priority, tags and type-specific profile fields."
    lead_profile
    "The lead's last five calls with their AI summaries, outcomes and follow-ups."
    previous_calls
    "The lead's current stage and the stages it may still move to."
    lead_stage
    "The lead's notes field and its latest manual logs."
    notes
    "The name of the CRM user the AI calls for."
    agent_profile
  }

  "The CRM actions an action node may run, each through the CRM's own service and checks."
  enum CrmCallWorkflowAction {
    "Moves the lead forward to data.stage (a lead never moves back)."
    set_lead_stage
    "Adds a reminder for the call owner to call back, at the time the person gave or data.callback_in_hours from now."
    schedule_callback
    "Adds a manual log to the lead with what the AI heard, or data.note."
    add_note
  }

  type CrmCallWorkflowPosition {
    x: Float!
    y: Float!
  }

  "A node's settings. Which fields matter depends on the node type."
  type CrmCallWorkflowNodeData {
    label: String
    text: String
    source: CrmCallWorkflowDataSource
    action: CrmCallWorkflowAction
    stage: String
    note: String
    callback_in_hours: Int
  }

  type CrmCallWorkflowNode {
    id: String!
    type: CrmCallWorkflowNodeType!
    position: CrmCallWorkflowPosition!
    data: CrmCallWorkflowNodeData!
  }

  type CrmCallWorkflowEdgeData {
    "When to take this arrow, in plain words. Required when its node has more than one arrow out."
    condition: String
  }

  type CrmCallWorkflowEdge {
    id: String!
    source: String!
    target: String!
    data: CrmCallWorkflowEdgeData!
  }

  "A call workflow's drawing, in React Flow's JSON shape."
  type CrmCallWorkflowGraph {
    nodes: [CrmCallWorkflowNode!]!
    edges: [CrmCallWorkflowEdge!]!
  }

  """
  A Dynamic Content workflow for AI Calls. Beside the Static Content prompt,
  every active workflow is offered to the AI on each call; it enters the one
  whose entry conditions match the conversation and walks its branches.
  """
  type CrmCallWorkflow {
    id: ID!
    name: String!
    description: String!
    "When the AI should pick this workflow, in plain words."
    entry_conditions: String!
    is_active: Boolean!
    graph: CrmCallWorkflowGraph!
    created_by: String
    updated_by: String
    created_at: String
    updated_at: String
  }

  "One live data source as the AI would read it, value as JSON text."
  type CrmCallWorkflowPreviewData {
    source: CrmCallWorkflowDataSource!
    value: String!
  }

  "What a workflow would give the AI on a call with one lead. No call is placed."
  type CrmCallWorkflowPreview {
    workflow_id: ID!
    entity_type: CrmEntityType!
    lead_id: ID!
    data: [CrmCallWorkflowPreviewData!]!
    "The exact Dynamic Content instructions the AI would read."
    instructions: String!
  }

  input CrmCallWorkflowFilter {
    is_active: Boolean
    "Matches the name, description or entry conditions."
    search: String
  }

  input CrmCallWorkflowPositionInput {
    x: Float!
    y: Float!
  }

  input CrmCallWorkflowNodeDataInput {
    "A short name shown on the node; also the reminder title or note heading of an action."
    label: String
    "The say line, the ask question, the condition to check or the end's closing line (max 1000 characters)."
    text: String
    "Required on a data node."
    source: CrmCallWorkflowDataSource
    "Required on an action node."
    action: CrmCallWorkflowAction
    "Required on a set_lead_stage action: one of the lead type's stages."
    stage: String
    "A schedule_callback or add_note action's default note."
    note: String
    "A schedule_callback action's delay when the person gives no time (1 to 2160 hours; default 24)."
    callback_in_hours: Int
  }

  input CrmCallWorkflowNodeInput {
    "Unique in the workflow, 1 to 64 characters."
    id: String!
    type: CrmCallWorkflowNodeType!
    position: CrmCallWorkflowPositionInput!
    data: CrmCallWorkflowNodeDataInput
  }

  input CrmCallWorkflowEdgeDataInput {
    condition: String
  }

  input CrmCallWorkflowEdgeInput {
    id: String!
    "The id of the node the arrow leaves."
    source: String!
    "The id of the node the arrow points at."
    target: String!
    data: CrmCallWorkflowEdgeDataInput
  }

  "Up to 60 nodes and 150 arrows; one start node, and every node reachable from it."
  input CrmCallWorkflowGraphInput {
    nodes: [CrmCallWorkflowNodeInput!]!
    edges: [CrmCallWorkflowEdgeInput!]!
  }

  input SaveCrmCallWorkflowInput {
    "Leave empty to create a workflow; give an id to replace that workflow."
    id: ID
    name: String!
    description: String
    entry_conditions: String!
    "Defaults to true on create; left as it is on update when omitted."
    is_active: Boolean
    graph: CrmCallWorkflowGraphInput!
  }

  extend type Query {
    "Every Dynamic Content call workflow, active first, A to Z."
    crmCallWorkflows(filter: CrmCallWorkflowFilter): [CrmCallWorkflow!]!
    "One call workflow, or null."
    crmCallWorkflow(id: ID!): CrmCallWorkflow
    "Resolves a workflow against a real lead: the live data and instructions the AI would get. Places no call and changes nothing."
    crmCallWorkflowPreview(id: ID!, entity_type: CrmEntityType!, lead_id: ID!): CrmCallWorkflowPreview!
  }

  extend type Mutation {
    "Creates or replaces a call workflow. The whole drawing is validated; errors name each field."
    saveCrmCallWorkflow(input: SaveCrmCallWorkflowInput!): CrmCallWorkflow!
    "Switches a call workflow on or off for new AI calls."
    setCrmCallWorkflowActive(id: ID!, is_active: Boolean!): CrmCallWorkflow!
    "Deletes a call workflow for good. Calls already running keep the copy they loaded."
    deleteCrmCallWorkflow(id: ID!): Boolean!
  }
`;
