/**
 * The MUI half of @duncit/ai-prompts — the whole AI Library page, plus the
 * pieces of it a surface might want on its own.
 *
 * Behind a subpath so the framework-free root (types, `{{ var }}` rules,
 * validation, the GraphQL documents) stays importable by anything, including a
 * surface with no MUI in it.
 */
export { PromptLibraryView } from './PromptLibraryView';
export type { PromptLibraryViewProps } from './PromptLibraryView';
export { PromptsTable } from './PromptsTable';
export { PromptDialog } from './PromptDialog';
export { PromptForm } from './PromptForm';
export type { PromptFormProps, PromptModelField } from './PromptForm';
export { PromptContext, PromptPreview, PromptUsage, PromptVariables } from './PromptContext';
export { FeedUrlBar } from './FeedUrlBar';
export { DETAIL_TAB_PARAM, PromptDetailDialog } from './PromptDetail';
export type { DetailTab, PromptDetailDialogProps } from './PromptDetail';
export { QuickViewDialog } from './QuickView';
export type { QuickViewDialogProps } from './QuickView';
export { PlatformSend } from './shared/PlatformSend';
export { PublicPromptView } from './PublicPrompt';
export type { PublicPromptViewProps } from './PublicPrompt';
