import type { ReactNode } from 'react';
import { useController, type Path, type PathValue } from 'react-hook-form';
import { useTranslation } from '@duncit/app-settings';
import type { AppChannel } from '../../channels';
import type { CampaignDevice } from '../../queries';
import type { ReadyMade } from '../../wizard/audience/audience';
import type { WizardStep } from '../../wizard/CampaignWizard';
import { useCampaignForm } from '../../wizard/useCampaignForm';
import { SAVE_APP_CAMPAIGN } from '../queries';
import type { AppCampaignValues } from './app-schema';

const SAVE = { mutation: SAVE_APP_CAMPAIGN, field: 'saveAppCampaign' };
const READY_MADE: readonly ReadyMade[] = ['ALL_USERS'];
const CONTENT = 'content';

type FormArgs<V extends AppCampaignValues> = Parameters<typeof useCampaignForm<V>>[0];

interface Args<V extends AppCampaignValues> extends Pick<FormArgs<V>, 'initialValues' | 'resolver' | 'campaignId' | 'toInput' | 'places'> {
  channel: AppChannel;
  /** The text fields of what it says, in the order they stand. */
  says: readonly Path<V>[];
}

/**
 * The form of a notification, a popup or a status, apart from what it says: the
 * shared one, with the devices it is shown on beside its audience. They are asked
 * about with the audience, so another device is another answer.
 */
export function useAppForm<V extends AppCampaignValues>({ channel, says, ...args }: Readonly<Args<V>>) {
  const { t } = useTranslation();
  const devices = 'devices' as Path<V>;
  const form = useCampaignForm<V>({
    ...args,
    channel,
    save: SAVE,
    // Half of one can be kept; what is written of it must still be right.
    draft: { step: CONTENT, fields: (values) => [devices, ...says.filter((name) => Boolean(values[name as keyof V]))] },
    asks: (values) => ({ devices: values.devices }),
  });
  const { control, complete, setValue, values } = form;
  const { fieldState } = useController({ control, name: devices });
  const audience = form.audienceStep({
    readyMade: READY_MADE,
    devices: {
      value: values.devices,
      error: fieldState.error?.message,
      onChange: (picked: CampaignDevice[]) => setValue(devices, picked as PathValue<V, Path<V>>, { shouldDirty: true, shouldValidate: true }),
    },
  });

  return {
    ...form,
    audience: {
      ...audience,
      check: async () => {
        const picked = await complete(devices);
        return (await audience.check()) && picked;
      },
    } satisfies WizardStep,
    /** What it says, as its step. */
    content: (content: ReactNode): WizardStep => ({ key: CONTENT, label: t('marketing.campaigns.step.content'), check: () => complete(...says), content }),
  };
}
