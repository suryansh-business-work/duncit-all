import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { Cell } from '../../forms/FormGrid';
import { Section, type SectionProps } from './Section';

/** What a browser may reach: production at all, and the hosts every application may load from. */
export default function ReachSection({ control }: Readonly<SectionProps>) {
  const { t } = useTranslation();
  return (
    <Section title={t('simulatorAdmin.settings.reachTitle')}>
      <Cell wide>
        <RhfSwitch control={control} name="production.enabled" label={t('simulatorAdmin.settings.production')} hint={t('simulatorAdmin.settings.productionHint')} />
      </Cell>
      <Cell wide>
        <RhfTextField
          control={control}
          name="resource_hosts"
          label={t('simulatorAdmin.settings.resourceHosts')}
          hint={t('simulatorAdmin.settings.resourceHostsHint')}
          multiline
          minRows={3}
        />
      </Cell>
    </Section>
  );
}
