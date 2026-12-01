import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from '@duncit/app-settings';
import { isKept, type ReadyMade } from '../../wizard/audience/audience';
import CampaignWizard, { type WizardStep } from '../../wizard/CampaignWizard';
import type { CampaignFormProps } from '../../wizard/CampaignWizardPage';
import { useCampaignForm } from '../../wizard/useCampaignForm';
import { campaignFor, templateFor, useTemplateFields } from '../communications';
import { useWhatsappCost } from '../cost/useWhatsappCost';
import MessageStep from '../message/MessageStep';
import { useAisensy } from '../message/useAisensy';
import { variablesToCheck } from '../message/variables';
import { SAVE_WHATSAPP_CAMPAIGN } from '../queries';
import ReviewExtras from './ReviewExtras';
import { useWhatsappReview } from './useWhatsappReview';
import { toDraftInput, typedFields, whatsappCampaignSchema, type WhatsappCampaignValues } from './whatsapp-campaign.types';

const SAVE = { mutation: SAVE_WHATSAPP_CAMPAIGN, field: 'saveWhatsappCampaign' };
/** Half a message can be kept from its own step; what is typed of it must still be right. */
const DRAFT = { step: 'message', fields: typedFields };
const READY_MADE: readonly ReadyMade[] = ['ALL_USERS'];
/** What the server calls otherwise, and what stands on the last step. */
const places = () => ({ media: { field: 'media_url', step: DRAFT.step }, repeat_every_days: { field: 'repeat_every_days', step: 'review' }, include_unnamed: { field: 'include_unnamed', step: 'audience' } });
/** What a button's row holds beside its value. */
const NEW_BUTTON = { url: '' };

/** A WhatsApp campaign: who it goes to, what it is called, what it says, what it costs, and when. */
export default function WhatsappCampaignForm({ title, initialValues, campaignId }: Readonly<CampaignFormProps<WhatsappCampaignValues>>) {
  const { t } = useTranslation();
  const aisensy = useAisensy();
  const { rules, campaigns, templates } = aisensy;
  const [refused, setRefused] = useState(false);
  const resolver = useMemo(() => zodResolver(whatsappCampaignSchema(t, rules)), [rules, t]);
  const form = useCampaignForm<WhatsappCampaignValues>({
    channel: 'WHATSAPP',
    initialValues,
    resolver,
    campaignId,
    save: SAVE,
    toInput: (values, id) => toDraftInput(values, id, rules),
    draft: DRAFT,
    asks: ({ template_params, include_unnamed }) => ({ templateParams: variablesToCheck(template_params, rules.known), includeUnnamed: include_unnamed }),
    places,
  });
  const { control, values, getValues, setValue, gate, complete, finish, wizard } = form;
  const campaign = campaignFor(values.wa_campaign_name, campaigns);
  const template = templateFor(values.wa_campaign_name, campaigns, templates);
  useTemplateFields({ resetCount: 0, template, campaign, setValue, getValues, savedFor: initialValues.wa_campaign_name, newButton: NEW_BUTTON });
  const cost = useWhatsappCost(values.wa_campaign_name, gate.check?.reachable ?? 0);
  const { rows, estimates, strict, blocked, note } = useWhatsappReview({ values, gate, campaign, template, rules, cost });
  const named = variablesToCheck(values.template_params, rules.known) !== undefined;
  const kept = initialValues.audience.kind;
  const messageRight = () => complete('wa_campaign_name', 'template_params', 'buttons', 'media_url', 'media_filename');

  const message: WizardStep = {
    key: 'message',
    label: t('marketing.campaigns.whatsapp.step'),
    check: async () => {
      const right = await messageRight();
      // Somebody may have nothing for a variable of it: that is agreed to here, where it is written.
      return (!named || gate.verify()) && right;
    },
    content: (
      <MessageStep
        control={control}
        values={values}
        setValue={setValue}
        aisensy={aisensy}
        campaign={campaign}
        template={template}
        estimate={cost.estimate}
        gate={named ? gate : null}
        check={gate.check}
        onVerify={messageRight}
      />
    ),
  };
  const review = form.reviewStep({
    rows,
    estimates,
    preview: <ReviewExtras control={control} values={values} skips={gate.check?.skips ?? []} cost={cost} strict={strict} template={template} aisensy={aisensy} />,
  });
  const audience = form.audienceStep({
    readyMade: isKept(kept) ? [...READY_MADE, kept] : READY_MADE,
    unnamed: { value: values.include_unnamed, onChange: (include) => setValue('include_unnamed', include, { shouldDirty: true }) },
  });
  const checkReview = async () => {
    const right = [await review.check(), await complete('repeat_every_days')];
    setRefused(true);
    return right.every(Boolean) && blocked === null;
  };

  return (
    <CampaignWizard
      {...wizard}
      title={title}
      subtitle={t('marketing.campaigns.summary.whatsapp')}
      steps={[audience, form.detailsStep(), message, { ...review, check: checkReview }]}
      errorMessage={wizard.errorMessage ?? (refused ? blocked : null)}
      onSubmit={() => finish(values.when, note)}
    />
  );
}
