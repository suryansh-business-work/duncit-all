import { useState } from 'react';
import { Text } from 'tamagui';
import { firstLiveCamera } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { StatementChoice } from '@/components/wallet/StatementDialog/StatementChoice';
import { useTranslation } from '@/hooks/useTranslation';

import { LiveStage } from './LiveStage';

interface LiveChoice {
  id: string;
  name: string;
  status: string;
}

/** The venue's live view: the picture starts by itself, and one tap moves to another camera. */
export function LiveCard({ cameras }: Readonly<{ cameras: readonly LiveChoice[] }>) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<string | null>(null);
  // A camera deleted since falls back to the first one worth showing.
  const camera = cameras.find((item) => item.id === picked) ?? firstLiveCamera(cameras);
  if (!camera) return null;
  return (
    <SurfaceCard testID="venue-smart-live" gap={12}>
      <Text role="heading" fontSize={18} fontWeight="700" color="$color">
        {t('venueSmartCameras.live.title')}
      </Text>
      {cameras.length > 1 ? (
        <StatementChoice
          testID="venue-smart-live-camera"
          label={t('venueSmartCameras.live.pick')}
          options={cameras.map((item) => ({ value: item.id, label: item.name }))}
          value={camera.id}
          onChange={setPicked}
        />
      ) : null}
      <LiveStage key={camera.id} cameraId={camera.id} name={camera.name} />
    </SurfaceCard>
  );
}
