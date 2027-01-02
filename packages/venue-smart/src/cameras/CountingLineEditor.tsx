import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import type { VenueCountingLineSide } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { frameLineLength, lineSideMarker, otherVenueLineSide, tidyFramePoint, VENUE_LINE_MIN_LENGTH, VENUE_LINE_SIDES, type VenueFramePoint } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useSmartAction } from '../common/useSmartAction';
import { WEB_SET_CAMERA_LINE, type CameraDetail } from './cameras.documents';
import FrameBoard from './FrameBoard';
import { FramePointsForm } from './forms/frame-points';
import MainCamera from './MainCamera';

type Drawn = { from: VenueFramePoint; to: VenueFramePoint };

const savedLine = (camera: CameraDetail): Drawn | null =>
  camera.counting_line ? { from: { x: camera.counting_line.x1, y: camera.counting_line.y1 }, to: { x: camera.counting_line.x2, y: camera.counting_line.y2 } } : null;

/** The drawn line with the word Inside on its inside, in the theme's main colour. */
function LineShape({ line, inside }: Readonly<{ line: Drawn; inside: VenueCountingLineSide }>) {
  const { t } = useFloorCopy();
  const { palette } = useTheme();
  const marker = lineSideMarker(line.from, line.to, inside);
  return (
    <g data-testid="camera-line-drawn">
      <line x1={line.from.x} y1={line.from.y} x2={line.to.x} y2={line.to.y} stroke={palette.primary.main} strokeWidth={3} vectorEffect="non-scaling-stroke" />
      <text x={marker.x} y={marker.y} fontSize={0.05} fill={palette.primary.main} textAnchor="middle">
        {t('venueSmartCameras.cameras.line.inside')}
      </text>
    </g>
  );
}

/** A drawn line as the server takes it. */
function toLine(line: Drawn, inside: VenueCountingLineSide) {
  const from = tidyFramePoint(line.from);
  const to = tidyFramePoint(line.to);
  return { x1: from.x, y1: from.y, x2: to.x, y2: to.y, in_side: inside };
}

/** A door camera's counting line: which camera counts the door, then drag the line across the doorway (or type its ends), say which side is inside, save. */
export default function CountingLineEditor({ camera }: Readonly<{ camera: CameraDetail }>) {
  const { t } = useFloorCopy();
  const [line, setLine] = useState<Drawn | null>(() => savedLine(camera));
  const [inside, setInside] = useState<VenueCountingLineSide>(camera.counting_line?.in_side ?? 'LEFT');
  const [typed, setTyped] = useState(0);
  const [saved, setSaved] = useState(false);
  const [setLineOnServer] = useMutation(WEB_SET_CAMERA_LINE);
  const action = useSmartAction(t, 'venueSmartCameras.common.saveFailed', 'cameraLine');
  const tooShort = line !== null && frameLineLength(line.from, line.to) < VENUE_LINE_MIN_LENGTH;
  const draw = (from: VenueFramePoint, to: VenueFramePoint, done: boolean) => {
    setLine({ from, to });
    setSaved(false);
    if (done) setTyped((count) => count + 1);
  };
  const send = async (next: Drawn | null) => {
    const payload = next ? toLine(next, inside) : null;
    const done = await action.run(() => setLineOnServer({ variables: { id: camera.id, line: payload } }));
    if (!done) return;
    setSaved(true);
    if (!next) setLine(null);
  };
  const shown = line && !tooShort ? line : null;
  return (
    <Stack spacing={1.5} data-testid="camera-line">
      <Typography variant="h6" component="h2">
        {t('venueSmartCameras.cameras.line.title')}
      </Typography>
      <MainCamera camera={camera} />
      <Typography variant="body2">{t('venueSmartCameras.cameras.line.howTo')}</Typography>
      <FrameBoard label={t('venueSmartCameras.cameras.line.canvasLabel')} kind={camera.kind} onDraw={draw} testId="camera-line-board">
        {shown ? <LineShape line={shown} inside={inside} /> : null}
      </FrameBoard>
      <FramePointsForm
        key={typed}
        labels={[t('venueSmartWebFloor.cameras.startX'), t('venueSmartWebFloor.cameras.startY'), t('venueSmartWebFloor.cameras.endX'), t('venueSmartWebFloor.cameras.endY')]}
        from={line?.from ?? null}
        to={line?.to ?? null}
        onApply={(from, to) => draw(from, to, false)}
        testId="camera-line-points"
      />
      {tooShort ? (
        <Alert severity="warning" role="alert" data-testid="camera-line-short">
          {t('venueSmartCameras.cameras.line.tooShort')}
        </Alert>
      ) : null}
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
        <DuncitButton variant="outlined" startIcon={<SwapVertIcon />} disabled={!shown} onClick={() => setInside(otherVenueLineSide(inside, VENUE_LINE_SIDES))} data-testid="camera-line-swap">
          {t('venueSmartCameras.cameras.line.swap')}
        </DuncitButton>
        <DuncitButton variant="contained" disabled={!shown || action.busy} onClick={() => send(line)} data-testid="camera-line-save">
          {t('venueSmartCameras.common.save')}
        </DuncitButton>
        {camera.counting_line ? (
          <DuncitButton color="error" startIcon={<DeleteOutlineIcon />} disabled={action.busy} onClick={() => send(null)} data-testid="camera-line-remove">
            {t('venueSmartCameras.cameras.line.remove')}
          </DuncitButton>
        ) : null}
      </Stack>
      {camera.counting_line ? (
        <Alert severity="info" role="note" data-testid="camera-line-test-where">
          {t('venueSmartCameras.cameras.line.testWhere')}
        </Alert>
      ) : null}
      {saved ? (
        <Alert severity="success" role="status" data-testid="camera-line-saved">
          {t('venueSmartWebFloor.cameras.saved')}
        </Alert>
      ) : null}
      {action.error ? (
        <Alert severity="error" role="alert" data-testid="camera-line-error">
          {action.error}
        </Alert>
      ) : null}
    </Stack>
  );
}
