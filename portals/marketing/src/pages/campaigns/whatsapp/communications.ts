/**
 * AiSensy as the Communications console reads and writes it, mounted from that
 * console's source: one catalogue, one preview and one set of forms, two
 * consoles. The Dockerfile copies that source for the build, and the deploy
 * filter rebuilds this console when it changes.
 */
export { campaignFor, templateFor, useAisensyCatalogue } from '../../../../../communications/src/pages/whatsapp-page/wa-aisensy/useAisensyCatalogue';
export { useAisensyDrafts } from '../../../../../communications/src/pages/whatsapp-page/wa-aisensy/useAisensyDrafts';
export {
  AISENSY_CAMPAIGN_STATUS_COLORS,
  AISENSY_TEMPLATE_STATUS_COLORS,
  approvedTemplateGroups,
  filledButtonUrl,
  statusKey,
} from '../../../../../communications/src/pages/whatsapp-page/wa-aisensy/helpers';
export { default as AisensySection } from '../../../../../communications/src/pages/whatsapp-page/wa-aisensy/AisensySection';
export { default as TemplateSample } from '../../../../../communications/src/pages/whatsapp-page/wa-aisensy/TemplateSample';
export { CreateCampaignForm } from '../../../../../communications/src/pages/whatsapp-page/wa-aisensy/create-campaign-form';
export { CreateTemplateForm } from '../../../../../communications/src/pages/whatsapp-page/wa-aisensy/create-template-form';
export { default as MediaField } from '../../../../../communications/src/pages/whatsapp-page/wa-campaign-form/MediaField';
export { default as ParamsField } from '../../../../../communications/src/pages/whatsapp-page/wa-campaign-form/ParamsField';
export {
  emptyTemplateFields,
  isDocumentHeader,
  refineTemplateFields,
  templateFieldsShape,
  toMediaInput,
  type TemplateFieldValues,
} from '../../../../../communications/src/pages/whatsapp-page/wa-campaign-form/template-fields';
export { useTemplateFields } from '../../../../../communications/src/pages/whatsapp-page/wa-campaign-form/useTemplateFields';
export { default as SentMessage } from '../../../../../communications/src/pages/whatsapp-page/wa-message';
export type {
  AisensyButtonInput,
  AisensyCampaign,
  AisensyTemplate,
  AisensyTemplateButton,
  CreateAisensyCampaignInput,
  CreateAisensyTemplateInput,
} from '../../../../../communications/src/pages/whatsapp-page/queries';
