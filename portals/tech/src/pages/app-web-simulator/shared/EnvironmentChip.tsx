import { StatusChip } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { ENVIRONMENT_COLOR, ENVIRONMENT_KEY, labelOf } from './labels';

/** The environment, always in the same colour: production is never mistaken for staging. */
export default function EnvironmentChip({ environment }: Readonly<{ environment: string }>) {
  const { t } = useTranslation();
  return <StatusChip status={environment} colorMap={ENVIRONMENT_COLOR} label={labelOf(ENVIRONMENT_KEY, environment, t)} />;
}
