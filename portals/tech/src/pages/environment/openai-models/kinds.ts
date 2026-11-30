import type { useTranslation } from '@duncit/app-settings';
import type { OpenAiModelKind } from '@duncit/gql-types';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The kinds a default is chosen for, in the order the page shows them. */
export const DEFAULT_KINDS: readonly OpenAiModelKind[] = ['CHAT', 'VISION', 'REASONING', 'EMBEDDING', 'TRANSCRIPTION', 'SPEECH'];

/** Every kind a model can be, for the table's tabs. */
export const TABLE_KINDS: readonly OpenAiModelKind[] = [...DEFAULT_KINDS, 'IMAGE', 'OTHER'];

export function kindLabel(kind: OpenAiModelKind, t: Translate): string {
  switch (kind) {
    case 'CHAT':
      return t('tech.openAiModels.kind.chat');
    case 'VISION':
      return t('tech.openAiModels.kind.vision');
    case 'REASONING':
      return t('tech.openAiModels.kind.reasoning');
    case 'EMBEDDING':
      return t('tech.openAiModels.kind.embedding');
    case 'TRANSCRIPTION':
      return t('tech.openAiModels.kind.transcription');
    case 'SPEECH':
      return t('tech.openAiModels.kind.speech');
    case 'IMAGE':
      return t('tech.openAiModels.kind.image');
    default:
      return t('tech.openAiModels.kind.other');
  }
}

/** What runs on the default of a kind, in the product's own words. */
export function kindHint(kind: OpenAiModelKind, t: Translate): string {
  switch (kind) {
    case 'CHAT':
      return t('tech.openAiModels.kindHint.chat');
    case 'VISION':
      return t('tech.openAiModels.kindHint.vision');
    case 'REASONING':
      return t('tech.openAiModels.kindHint.reasoning');
    case 'EMBEDDING':
      return t('tech.openAiModels.kindHint.embedding');
    case 'TRANSCRIPTION':
      return t('tech.openAiModels.kindHint.transcription');
    default:
      return t('tech.openAiModels.kindHint.speech');
  }
}
