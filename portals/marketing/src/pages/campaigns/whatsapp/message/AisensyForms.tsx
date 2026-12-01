import { useCallback, useMemo } from 'react';
import { approvedTemplateGroups, CreateCampaignForm, CreateTemplateForm, useAisensyDrafts, type CreateAisensyCampaignInput, type CreateAisensyTemplateInput } from '../communications';
import type { Aisensy } from './useAisensy';

export type AisensyForm = 'campaign' | 'template';

interface Props {
  aisensy: Aisensy;
  open: AisensyForm | null;
  onClose: () => void;
  /** AiSensy made this campaign. */
  onCampaign: (name: string) => void;
  /** AiSensy took this template and sent it to Meta. */
  onTemplate: (name: string) => void;
}

/** The Communications console's own forms for a campaign and a template, opened where they are needed. */
export default function AisensyForms({ aisensy: { campaigns, templates, refetch }, open, onClose, onCampaign, onTemplate }: Readonly<Props>) {
  const reread = useCallback(() => {
    refetch().catch(() => undefined);
  }, [refetch]);
  const drafts = useAisensyDrafts(reread);
  const groups = useMemo(() => approvedTemplateGroups(templates, campaigns), [campaigns, templates]);

  const makeCampaign = async (input: CreateAisensyCampaignInput): Promise<boolean> => {
    const made = await drafts.submitCampaign(input);
    if (made) onCampaign(input.campaign_name);
    return made;
  };
  const makeTemplate = async (input: CreateAisensyTemplateInput): Promise<boolean> => {
    const taken = await drafts.submitTemplate(input);
    if (taken) onTemplate(input.name);
    return taken;
  };

  return (
    <>
      <CreateCampaignForm open={open === 'campaign'} busy={drafts.creatingCampaign} orphans={groups.orphans} bound={groups.bound} onClose={onClose} onSubmit={makeCampaign} />
      <CreateTemplateForm open={open === 'template'} busy={drafts.creatingTemplate} category="MARKETING" onClose={onClose} onSubmit={makeTemplate} />
    </>
  );
}
