import { useMemo } from 'react';
import { useTranslation } from '@duncit/app-settings';
import { SectionCard } from '@duncit/ui';
import { changedSettings, SettingsForm } from '../common/settings-form';
import { UPDATE_CLICKSTREAM_CONFIG, type ClickstreamConfig } from './queries';
import type { KeyedSpec } from './setting-specs';
import { useConfigChange } from './useConfigChange';

interface Props {
  config: ClickstreamConfig;
  /** Which part of the configuration this card edits. */
  part: 'limits' | 'recording';
  specs: readonly KeyedSpec[];
  title: string;
  subtitle?: string;
  canManage: boolean;
}

/**
 * One part of the configuration (limits, recording rules) as a form. It sends
 * only what changed, with `expected_version`, so a newer save in between is
 * refused as a CONFLICT instead of being overwritten.
 */
export default function SettingsGroupCard({ config, part, specs, title, subtitle, canManage }: Readonly<Props>) {
  const { t } = useTranslation();
  const update = useConfigChange(UPDATE_CLICKSTREAM_CONFIG, 'updateClickstreamConfig');
  const translated = useMemo(() => specs.map((spec) => ({ ...spec, label: t(spec.label) })), [specs, t]);
  const current = config[part] as unknown as Readonly<Record<string, unknown>>;
  return (
    <SectionCard title={title} subtitle={subtitle}>
      <SettingsForm
        key={config.version}
        id={`clickstream-${part}-form`}
        specs={translated}
        current={current}
        disabled={!canManage}
        busy={update.busy}
        onSave={(values) =>
          update.run({ input: { [part]: changedSettings(translated, current, values), expected_version: config.version, reason: values.reason.trim() } })
        }
      />
    </SectionCard>
  );
}
