import { useTranslation } from '@duncit/shell';
import { StatusChip } from '@duncit/ui';
import type { CaptionTrack } from '../queries';

const STATUS_COLOR = { PENDING: 'warning', READY: 'success', FAILED: 'error', NONE: 'default' } as const;

const STATUS_KEYS = {
  PENDING: 'websiteApp.apps.captions.statusPENDING',
  READY: 'websiteApp.apps.captions.statusREADY',
  FAILED: 'websiteApp.apps.captions.statusFAILED',
  NONE: 'websiteApp.apps.captions.statusNONE',
} as const;

interface Props {
  /** Null for a language that has no track yet. */
  track: CaptionTrack | null;
  /** Put before the status, e.g. the language. */
  prefix?: string;
}

/** A track's state at a glance: being made, ready, failed, or not made yet. */
export default function CaptionStatusChip({ track, prefix }: Readonly<Props>) {
  const { t } = useTranslation();
  const status = track?.status ?? 'NONE';
  const label = t(STATUS_KEYS[status]);
  return <StatusChip status={status} colorMap={STATUS_COLOR} label={prefix ? `${prefix}: ${label}` : label} />;
}
