# Venue Smart camera runtime

Counts people at a door line and table zones on the phone itself. Nothing is
stored on disk: frames live in memory for one detection, and only batched counts
are saved by the server. While the owner watches live (`../live`), small pictures
are also sent to them, and to nobody else; they are never recorded.

## Model

|         |                                                                                                                |
| ------- | -------------------------------------------------------------------------------------------------------------- |
| File    | `model/efficientdet_lite0.tflite`                                                                              |
| Source  | TF Hub `tensorflow/efficientdet/lite0/detection/metadata/1` (TFLite, INT8 with `TFLite_Detection_PostProcess`) |
| Licence | Apache-2.0                                                                                                     |
| Size    | 4,563,519 bytes                                                                                                |
| sha256  | `2e04c53bfeac0ac2a30c057c7e2a777594ce39baaac35a92f74fb1e8c4fc4e0b`                                             |
| Input   | `uint8 [1, 320, 320, 3]` RGB                                                                                   |
| Outputs | four `float32` tensors: boxes, classes, scores, count (COCO, person = class 0)                                 |

`model/modelSpec.ts` checks the loaded model against this shape before the first
frame, so a different file fails with "model failed" instead of counting wrongly.

## Pipeline

1. `session/useCountingSession` holds the camera permission, keep-awake and the
   focus/app-active gates. `session/useCountingCore` holds the camera lease (`lease/`),
   the outbox, the battery-aware fps and the counting pipeline; the phone path and the
   CCTV path below both run through it.
2. `model/useDetector` loads the model with react-native-fast-tflite (as a file: an
   installed app cannot open it by its resource name) and runs it in a VisionCamera frame
   worklet. `model/readFrame` converts each frame once, natively, for the live picture and
   for `model/detectFrame`, which resizes it to 320 x 320 natively and packs it as RGB.
   The camera itself never waits for the model: the preview shows while it loads.
3. `pipeline/useCountingPipeline` hands each frame's numbers to
   `@duncit/venue-vision` (ByteTrack, line crossing, table zones) and seals batches.
4. `sync/` keeps sealed batches in a small on-device outbox and sends them with
   `recordVenueFootfall`, `reportVenueTableOccupancy` and `reportVenueStreamGap`
   when the network is up. Every batch has a stable id, so a retry never double counts.

## Native pieces

- `react-native-vision-camera` + `react-native-vision-camera-worklets`: frames.
- `react-native-fast-tflite`: LiteRT on the device, with `patches/react-native-fast-tflite+3.0.1.patch`.
  The published plugin runs the model on one thread without XNNPACK, which takes over a
  second a frame on a slow phone; the patch gives it four threads and, on Android, the
  XNNPACK kernels that LiteRT ships with (it falls back to the plain ones if they refuse).
  Drop the patch when the plugin sets both by itself.
- `react-native-jsi-udp`, `react-native-tcp-socket` (`lan/`): ONVIF WS-Discovery and the
  RTSP sign-in check.
- `modules/venue-rtsp-frames` (local Expo module, Android only): opens RTSP streams with
  androidx.media3 ExoPlayer + RTSP (1.9.0, the same media3 expo-video uses; keep them in
  step), decodes them and hands back 320 x 320 RGB frames.

## CCTV cameras (network cameras)

A phone paired as an AI processor counts the venue's IP / RTSP / ONVIF cameras and
DVR/NVR channels assigned to it. Its Camera tab is `processor/ProcessorScreen`, shown
when `venue_smart_network_cameras` and footfall or table monitoring are on.

1. `useNetworkCameras` lists the device's cameras (`venueCameraSources(kind: IP)`).
   Each row reads that camera's sign-in from the secure store; with none it says
   "Add the camera's password on this device" and opens the camera's edit screen.
2. `network/useRtspStream` opens the stream in the native module and follows its state
   (connecting, streaming, error with a reason: authFailed, unreachable,
   codecUnsupported, ended). Unreachable, ended and failed streams reconnect with
   backoff (2 s doubling to 30 s); a wrong password or an unsupported codec stops and
   says so.
3. `network/framePump` pulls the latest frame of each running stream round-robin into
   one reused buffer and runs the same detector the phone path uses, at each camera's
   own battery-aware fps (5/10/15).
4. `network/useNetworkCounting` feeds the results through `useCountingCore`: the same
   lease, `@duncit/venue-vision` pipeline and outbox. While a stream is lost it keeps
   the lease, and venue-vision reports the gap with `reportVenueStreamGap` when frames
   come back.

Limits:

- Android only. On iOS the module says it is not supported and the tab says
  "CCTV counting needs an Android processor phone".
- Up to 4 streams at once per phone (`maxStreams`); more are refused.
- The frame is stretched to 320 x 320, as on the phone path (no letterbox). H.264
  streams are the safe choice; a codec the phone cannot decode is reported as such.

## Live view

`../live` lets the owner (or a manager device) watch this camera on another phone:

1. `useLivePublisher` tells Duncit that the camera runs, over the `/venue-live` socket, and
   opens a small server on the phone's Wi-Fi address (`lanServer`) with a fresh key.
2. A viewer on the same Wi-Fi connects straight to it (`lanViewer`); every packet is sealed
   with AES-256-GCM (`lanSeal`), and Duncit gives the key only to people it allows to watch.
3. Anybody else gets the pictures through Duncit, unless the venue chose "Only our Wi-Fi".

Pictures are made only while somebody watches (up to 8 a second on the Wi-Fi, 4 through
Duncit), and watching stops by itself after ten minutes.

## Privacy

No video or picture is written to disk, here or at Duncit. A picture leaves the phone only
while the venue watches live, and the camera screen says so. The native module
keeps only the latest frame of each stream in memory, and the JS reads it into one
reused buffer for one detection.

Camera passwords stay in the app's secure storage (`lan/credentials.ts`). They are
read on this phone only, passed in memory for the RTSP check and each stream open,
and are never logged or sent to the server.
