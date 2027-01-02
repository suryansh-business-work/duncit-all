import { useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import {
  anyVenueCameraOn,
  frameLineLength,
  otherVenueLineSide,
  tidyFramePoint,
  VENUE_LINE_MIN_LENGTH,
  type VenueFramePoint as Point,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { PinnedActions } from '@/components/PinnedActions';
import { VenueCountingLineSide } from '@/generated/graphql/graphql';
import { graphqlRequest } from '@/services/graphql.client';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';

import { ActionError, LoadStates } from '../devices/LoadStates';
import { useVenueSmartAction } from '../devices/useVenueSmartAction';
import { VenueSmartPage } from '../devices/VenueSmartPage';
import { useVenueSmartFlags } from '../shared/useVenueSmartFlags';
import { FrameCanvas } from './FrameCanvas';
import { LineDrawing } from './LineDrawing';
import { MainCamera } from './MainCamera';
import { SetVenueSmartCameraLineDocument } from './queries';
import { useCamera, type CameraDetail } from './useCameras';

type Drawn = { from: Point; to: Point };

const savedLine = (camera: CameraDetail): Drawn | null =>
  camera.counting_line
    ? {
        from: { x: camera.counting_line.x1, y: camera.counting_line.y1 },
        to: { x: camera.counting_line.x2, y: camera.counting_line.y2 },
      }
    : null;

/** A drawn line as the server takes it. */
function toLine(line: Drawn, inside: VenueCountingLineSide) {
  const from = tidyFramePoint(line.from);
  const to = tidyFramePoint(line.to);
  return { x1: from.x, y1: from.y, x2: to.x, y2: to.y, in_side: inside };
}

/** Drag a line across the doorway, say which side is inside, save. */
function LineEditor({ camera, onDone }: Readonly<{ camera: CameraDetail; onDone: () => void }>) {
  const { t } = useTranslation();
  const { accent, danger } = useThemeColors();
  const [line, setLine] = useState<Drawn | null>(() => savedLine(camera));
  const [inside, setInside] = useState(camera.counting_line?.in_side ?? VenueCountingLineSide.Left);
  const action = useVenueSmartAction('cameraLine', t('venueSmartCameras.common.saveFailed'));
  const tooShort = line !== null && frameLineLength(line.from, line.to) < VENUE_LINE_MIN_LENGTH;

  const send = async (next: Drawn | null) => {
    const payload = next ? toLine(next, inside) : null;
    const saved = await action.run(() =>
      graphqlRequest(
        SetVenueSmartCameraLineDocument,
        { id: camera.id, line: payload },
        { auth: true },
      ),
    );
    if (saved) onDone();
  };

  return (
    <YStack gap={16}>
      <Text fontSize={15} color="$color">
        {t('venueSmartCameras.cameras.line.howTo')}
      </Text>
      <FrameCanvas
        testID="venue-smart-line-canvas"
        camera={camera}
        label={t('venueSmartCameras.cameras.line.canvasLabel')}
        onDraw={(from, to) => setLine({ from, to })}
      >
        {(size) =>
          line && !tooShort ? (
            <LineDrawing
              size={size}
              from={line.from}
              to={line.to}
              inside={inside}
              insideLabel={t('venueSmartCameras.cameras.line.inside')}
            />
          ) : null
        }
      </FrameCanvas>
      {tooShort ? (
        <Text testID="venue-smart-line-short" role="alert" fontSize={14} color="$danger">
          {t('venueSmartCameras.cameras.line.tooShort')}
        </Text>
      ) : null}
      <DuncitButton
        testID="venue-smart-line-swap"
        label={t('venueSmartCameras.cameras.line.swap')}
        variant="soft"
        tone="neutral"
        icon={<MaterialIcons name="swap-vert" size={18} color={accent} />}
        disabled={!line || tooShort}
        fullWidth
        onPress={() => setInside(otherVenueLineSide(inside, Object.values(VenueCountingLineSide)))}
      />
      {camera.counting_line ? (
        <XStack gap={8} padding={12} borderRadius={16} backgroundColor="$soft">
          <MaterialIcons name="info-outline" size={18} color={accent} aria-hidden />
          <Text testID="venue-smart-line-test-where" flex={1} fontSize={13} color="$color">
            {t('venueSmartCameras.cameras.line.testWhere')}
          </Text>
        </XStack>
      ) : null}
      <PinnedActions>
        <ActionError message={action.error} testID="venue-smart-line-error" />
        <DuncitButton
          testID="venue-smart-line-save"
          label={t('venueSmartCameras.common.save')}
          size="lg"
          fullWidth
          disabled={!line || tooShort}
          loading={action.busy}
          onPress={() => void send(line)}
        />
      </PinnedActions>
      {camera.counting_line ? (
        <DuncitButton
          testID="venue-smart-line-remove"
          label={t('venueSmartCameras.cameras.line.remove')}
          variant="ghost"
          tone="danger"
          icon={<MaterialIcons name="delete-outline" size={18} color={danger} />}
          disabled={action.busy}
          fullWidth
          onPress={() => void send(null)}
        />
      ) : null}
    </YStack>
  );
}

function LineBody({ id }: Readonly<{ id: string }>) {
  const navigation = useNavigation();
  const camera = useCamera(id);
  return (
    <LoadStates state={camera} testID="venue-smart-camera-line">
      {camera.data ? (
        <YStack gap={16}>
          <LineEditor camera={camera.data} onDone={() => navigation.goBack()} />
          <MainCamera camera={camera.data} onSaved={camera.setData} />
        </YStack>
      ) : null}
    </LoadStates>
  );
}

/** Venue Smart: a door camera's counting line — people crossing it are counted in or out. */
export function CountingLineScreen() {
  const { t } = useTranslation();
  const isOn = useVenueSmartFlags();
  const { params } = useRoute<RouteProp<RootStackParamList, 'VenueSmartCameraLine'>>();
  return (
    <VenueSmartPage
      title={t('venueSmartCameras.cameras.line.title')}
      testID="venue-smart-camera-line-screen"
      on={anyVenueCameraOn(isOn)}
    >
      {() => <LineBody id={params.id} />}
    </VenueSmartPage>
  );
}
