import type { ComponentType } from 'react';
import { useQuery } from '@apollo/client/react';
import type { DocumentNode } from 'graphql';
import { Loader } from '@duncit/ui';
import { CAMPAIGN_DEVICES } from '@duncit/utils';
import type { AppChannel } from '../../channels';
import type { T } from '../../labels';
import type { CampaignDevice } from '../../queries';
import { CAMPAIGN_SETTINGS, type CampaignSettings } from '../../settings/queries';
import CampaignWizardPage, { type CampaignFormProps, type CampaignSource } from '../../wizard/CampaignWizardPage';

interface Props<S extends CampaignSource, V> {
  channel: AppChannel;
  query: DocumentNode;
  /** The form before anything is written, on these devices. */
  blank: (devices: readonly CampaignDevice[]) => V;
  from: (t: T, source: S) => V;
  copyOf: (t: T, source: S) => V;
  Form: ComponentType<CampaignFormProps<V>>;
}

/** An app channel's wizard. A new campaign starts on the devices Campaign Settings name, so it waits to hear which those are. */
export default function AppWizardPage<S extends CampaignSource, V>({ blank, ...page }: Readonly<Props<S, V>>) {
  const { data, loading } = useQuery<{ campaignSettings: CampaignSettings }>(CAMPAIGN_SETTINGS);
  if (loading) return <Loader />;
  // Settings that cannot be read keep nobody from writing one: it starts on every device.
  const devices = data?.campaignSettings.app_devices ?? CAMPAIGN_DEVICES;
  return <CampaignWizardPage {...page} blank={() => blank(devices)} />;
}
