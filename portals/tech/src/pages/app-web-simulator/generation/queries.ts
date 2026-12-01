import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationGenerateSimulatorNarrationArgs,
  MutationGenerateSimulatorVideoScriptArgs,
  MutationSaveSimulatorVideoScriptArgs,
  MutationTranslateSimulatorSubtitlesArgs,
  QuerySimulatorVideoEstimateArgs,
  QuerySimulatorVideoProjectArgs,
  QuerySimulatorVideoProjectsTableArgs,
  SimulatorProject,
  SimulatorProjectAsset,
  SimulatorProjectRow,
  SimulatorScript,
  SimulatorVideoEstimate,
} from '@duncit/gql-types';

export type VideoRow = Pick<SimulatorProjectRow, 'id' | 'name' | 'owner_name' | 'shared' | 'recordings' | 'revision' | 'created_at' | 'updated_at'>;

export const GENERATION_TABLE: TypedDocumentNode<
  { simulatorVideoProjectsTable: { rows: VideoRow[]; total: number } },
  QuerySimulatorVideoProjectsTableArgs
> = gql`
  query TechSimulatorGenerationTable($query: TableQueryInput) {
    simulatorVideoProjectsTable(query: $query) {
      rows {
        id
        name
        owner_name
        shared
        recordings
        revision
        created_at
        updated_at
      }
      total
    }
  }
`;

export type VoiceAsset = Pick<SimulatorProjectAsset, 'id' | 'kind' | 'source' | 'name' | 'duration_ms' | 'text' | 'language' | 'url'>;

export type GenerationProject = Pick<SimulatorProject, 'id' | 'name' | 'revision' | 'duration_ms' | 'timeline_json'> & {
  assets: VoiceAsset[];
  script: SimulatorScript;
};

export const GENERATION_PROJECT: TypedDocumentNode<{ simulatorVideoProject: GenerationProject }, QuerySimulatorVideoProjectArgs> = gql`
  query TechSimulatorGenerationProject($id: ID!) {
    simulatorVideoProject(id: $id) {
      id
      name
      revision
      duration_ms
      timeline_json
      assets {
        id
        kind
        source
        name
        duration_ms
        text
        language
        url
      }
      script {
        title
        description
        caption
        language
        lines {
          at_ms
          text
        }
      }
    }
  }
`;

export type Estimate = Pick<
  SimulatorVideoEstimate,
  'video_seconds' | 'speech_characters' | 'speech_provider' | 'script_provider' | 'render_minutes' | 'output_mb'
>;

export const VIDEO_ESTIMATE: TypedDocumentNode<{ simulatorVideoEstimate: Estimate }, QuerySimulatorVideoEstimateArgs> = gql`
  query TechSimulatorGenerationEstimate($id: ID!) {
    simulatorVideoEstimate(id: $id) {
      video_seconds
      speech_characters
      speech_provider
      script_provider
      render_minutes
      output_mb
    }
  }
`;

type Changed = Pick<SimulatorProject, 'id' | 'revision'>;

export const WRITE_SCRIPT: TypedDocumentNode<{ generateSimulatorVideoScript: Changed }, MutationGenerateSimulatorVideoScriptArgs> = gql`
  mutation TechSimulatorWriteScript($id: ID!, $input: SimulatorScriptRequestInput!) {
    generateSimulatorVideoScript(id: $id, input: $input) {
      id
      revision
    }
  }
`;

export const SAVE_SCRIPT: TypedDocumentNode<{ saveSimulatorVideoScript: Changed }, MutationSaveSimulatorVideoScriptArgs> = gql`
  mutation TechSimulatorSaveScript($id: ID!, $input: SimulatorScriptInput!) {
    saveSimulatorVideoScript(id: $id, input: $input) {
      id
      revision
    }
  }
`;

export const NARRATE: TypedDocumentNode<{ generateSimulatorNarration: Changed }, MutationGenerateSimulatorNarrationArgs> = gql`
  mutation TechSimulatorNarrate($id: ID!) {
    generateSimulatorNarration(id: $id) {
      id
      revision
    }
  }
`;

export const TRANSLATE: TypedDocumentNode<{ translateSimulatorSubtitles: Changed }, MutationTranslateSimulatorSubtitlesArgs> = gql`
  mutation TechSimulatorTranslate($id: ID!, $language: String!) {
    translateSimulatorSubtitles(id: $id, language: $language) {
      id
      revision
    }
  }
`;
