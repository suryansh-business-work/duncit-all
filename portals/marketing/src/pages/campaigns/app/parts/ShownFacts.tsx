import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { ReviewRow } from '../../wizard/ReviewStep';
import { endText } from '../app-copy';
import type { ShownContent } from '../queries';
import DeviceList from './DeviceList';
import Facts from './Facts';

interface Props {
  title: string;
  /** What it shows. */
  says: readonly ReviewRow[];
  app: ShownContent;
}

/** What a popup or a status is made of: what it shows, where, and until when. */
export default function ShownFacts({ title, says, app }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const where = { label: t('marketing.campaigns.device.label'), value: <DeviceList devices={app.devices} /> };
  const until = { label: t('marketing.campaigns.app.onAir'), value: endText(t, app, formatDateTime) };
  return <Facts title={title} rows={[...says, where, until]} />;
}
