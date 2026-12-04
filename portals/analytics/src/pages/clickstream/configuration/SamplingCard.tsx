import { useTranslation } from '@duncit/app-settings';
import { SectionCard } from '@duncit/ui';
import { MANAGE_CLICKSTREAM_SAMPLING, type ClickstreamConfig } from './queries';
import { SamplingForm, samplingDefaults, toSamplingInput } from './sampling-form';
import { useConfigChange } from './useConfigChange';

/** Sampling: the default shares for everybody, or one scope's own share (saved as a rule). */
export default function SamplingCard({ config, canManage }: Readonly<{ config: ClickstreamConfig; canManage: boolean }>) {
  const { t } = useTranslation();
  const sampling = useConfigChange(MANAGE_CLICKSTREAM_SAMPLING, 'manageClickstreamSampling');
  return (
    <SectionCard title={t('analytics.clickstream.sampling.title')} subtitle={t('analytics.clickstream.sampling.subtitle')}>
      <SamplingForm
        key={config.version}
        defaultValues={samplingDefaults(config.limits.sample_rate, config.limits.replay_sample_rate)}
        disabled={!canManage}
        busy={sampling.busy}
        onSubmit={(values) => sampling.run({ input: toSamplingInput(values) })}
      />
    </SectionCard>
  );
}
