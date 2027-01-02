/* eslint-disable no-undef */
// RTL v13 auto-extends `expect` with its built-in matchers (toBeOnTheScreen,
// toHaveTextContent, …) when the main entry is imported. The old
// `/extend-expect` subpath was removed in v13.
require('@testing-library/react-native');

// lottie-react-native isn't in the jest-expo transform allow-list and pulls in
// a native module; render it as a plain host View in tests.
jest.mock('lottie-react-native', () => ({
  __esModule: true,
  default: (props) => require('react').createElement(require('react-native').View, props),
}));

// expo-image is a native module; render it as react-native's <Image> so specs
// keep asserting on image structure/props without the native runtime.
jest.mock('expo-image', () => ({
  __esModule: true,
  Image: (props) => require('react').createElement(require('react-native').Image, props),
}));

// react-native-webview is a native module; render it as a plain host View so the
// location map can mount in tests without the native runtime.
// Its ref answers injectJavaScript, which a suite reads back from the mock.
jest.mock('react-native-webview', () => {
  const React = require('react');
  const { View } = require('react-native');
  const injectJavaScript = jest.fn();
  const WebView = React.forwardRef(function WebViewStub(props, ref) {
    React.useImperativeHandle(ref, () => ({ injectJavaScript }), []);
    return React.createElement(View, props);
  });
  return { __esModule: true, WebView, injectJavaScript };
});

// NetInfo is a native module; default to a no-op subscription (online) so the
// offline banner doesn't require the native runtime. Specs override as needed.
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: jest.fn(() => jest.fn()) },
}));

// expo-location is a native module; default to "denied" so SOS geo-capture is a
// best-effort no-op in tests (the mutation still fires with location: null).
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({ granted: false }),
  getCurrentPositionAsync: jest.fn(),
}));

// expo-document-picker is a native module; default to "cancelled" so the support
// chat document attach is a no-op unless a spec overrides it.
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn().mockResolvedValue({ canceled: true, assets: null }),
}));

// expo-image-manipulator is a native module; resolve a base64 result so the
// avatar crop pipeline (item 9) runs without the native runtime.
jest.mock('expo-image-manipulator', () => ({
  manipulateAsync: jest.fn().mockResolvedValue({ uri: 'file://cropped.jpg', base64: 'CROPPED' }),
  SaveFormat: { JPEG: 'jpeg' },
  FlipType: { Horizontal: 'horizontal', Vertical: 'vertical' },
}));

// expo-video is a native module; the player setup callback runs synchronously so
// splash-video specs cover the loop/mute/play wiring without the native runtime.
jest.mock('expo-video', () => ({
  __esModule: true,
  useVideoPlayer: jest.fn((_source, setup) => {
    const player = {
      loop: false,
      muted: false,
      play: jest.fn(),
      pause: jest.fn(),
      addListener: jest.fn(() => ({ remove: jest.fn() })),
    };
    if (setup) setup(player);
    return player;
  }),
  VideoView: (props) => require('react').createElement(require('react-native').View, props),
}));

// expo-audio's native module is absent under jest (its classes extend it), so
// importing it throws at load. Ask Duncit's voice hook records and plays with it.
jest.mock('expo-audio', () => ({
  __esModule: true,
  AudioModule: { requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })) },
  RecordingPresets: { HIGH_QUALITY: {} },
  setAudioModeAsync: jest.fn(async () => undefined),
  useAudioRecorder: jest.fn(() => ({
    uri: null,
    prepareToRecordAsync: jest.fn(async () => undefined),
    record: jest.fn(),
    stop: jest.fn(async () => undefined),
  })),
  useAudioRecorderState: jest.fn(() => ({ isRecording: false, durationMillis: 0 })),
  createAudioPlayer: jest.fn(() => ({
    addListener: jest.fn(() => ({ remove: jest.fn() })),
    play: jest.fn(),
    remove: jest.fn(),
  })),
}));

// expo-speech-recognition reads its native module at import, which jest does not
// have. Ask Duncit's live dictation uses it; by default the phone has no
// recognizer, so the voice hook records with expo-audio as before. Live-word
// specs switch isRecognitionAvailable on and drive the events themselves.
jest.mock('expo-speech-recognition', () => ({
  __esModule: true,
  ExpoSpeechRecognitionModule: {
    isRecognitionAvailable: jest.fn(() => false),
    supportsRecording: jest.fn(() => true),
    requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
    start: jest.fn(),
    stop: jest.fn(),
    abort: jest.fn(),
  },
  useSpeechRecognitionEvent: jest.fn(),
}));

// The header cart (rendered by AppHeader and every StackScreen back-bar) reads
// the active route through the navigation container ref. Unit tests render
// components with no <NavigationContainer> — and many of them mock
// @react-navigation/native down to useNavigation, so the real ref module cannot
// even be constructed. Default it to a detached ref: never ready, no route.
// Specs that assert cart routing override this with their own jest.mock.
// Short-link attribution is fire-and-forget plumbing touched from App and
// RootNavigator; suites that render navigation must not hit secure-store or
// the network through it. Its own spec calls jest.unmock to test the real one.
jest.mock('@/services/short-link-attribution', () => ({
  SHORT_LINK_CLICK_KEY: 'duncit.short_link_click',
  stepForRouteName: jest.fn(() => null),
  shortLinkParamsFromUrl: jest.fn(() => ({ code: null, clickId: null })),
  storedClickId: jest.fn(async () => null),
  captureFromUrl: jest.fn(async () => null),
  reportJourneyStep: jest.fn(),
  reportJourneyForCurrentRoute: jest.fn(),
  initShortLinkAttribution: jest.fn(() => () => undefined),
}));

// Product analytics is fire-and-forget plumbing every DuncitButton press and
// navigation change touches; suites must not build the tracker or reach the
// network through it.
jest.mock('@/services/product-analytics', () => ({
  trackCurrentScreen: jest.fn(),
  trackPress: jest.fn(),
  trackProductEvent: jest.fn(),
  startProductAnalytics: jest.fn(() => () => undefined),
  reportRenderError: jest.fn(),
  clickstreamFeature: jest.fn(() => false),
  trackFormField: jest.fn(),
  registerTrackedView: jest.fn(),
  unregisterTrackedView: jest.fn(),
  scheduleExposureMeasure: jest.fn(),
  rootTouchHandlers: { onTouchStart: jest.fn(), onTouchEnd: jest.fn(), onTouchCancel: jest.fn() },
  setRecordingRoot: jest.fn(),
}));

jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: {
    isReady: () => false,
    getCurrentRoute: () => undefined,
    navigate: jest.fn(),
    addListener: () => () => undefined,
  },
}));

// Reanimated 4 (SDK 57): the worklets runtime is a TurboModule that does not
// exist under jest — requiring the real library dies in react-native-worklets'
// loadUnpackers before setUpTests() could run. The shipped mock stands in for
// the whole library; animations become no-ops, which is what specs asserting
// structure rather than frames want anyway.
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
// The chat bubble's swipe-to-reply imports worklets directly (scheduleOnRN):
// the same TurboModule, so the same kind of shipped mock.
jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));
// Gesture handler's own jest setup: GestureDetector renders its child and the
// gesture builders are inert.
require('react-native-gesture-handler/jestSetup');

// moti drives decorative state transitions (chevrons, pills); render them as
// plain host Views in tests so specs assert structure, not animation frames.
jest.mock('moti', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    MotiView: (props) => require('react').createElement(View, props),
    AnimatePresence: ({ children }) => children,
  };
});

// socket.io-client keeps ping/reconnect timers alive after a socket is created;
// a SCREEN spec that renders a socket hook (LiveChat, tickets, live pods)
// without mocking socket.io leaves that handle open, so the jest worker is
// force-exited and its coverage isn't collected — an intermittent failure on
// the 100% gate. Default to an inert socket so no spec opens a real connection;
// the socket-hook specs override this with their own richer jest.mock.
jest.mock('socket.io-client', () => {
  const io = jest.fn(() => ({
    on: jest.fn(),
    off: jest.fn(),
    emit: jest.fn(),
    connect: jest.fn(),
    disconnect: jest.fn(),
    close: jest.fn(),
    removeAllListeners: jest.fn(),
    connected: false,
    id: 'test-socket',
  }));
  return { __esModule: true, io, default: io };
});

// Clear the in-memory Earn onboarding draft between tests so a draft written by
// one test never seeds the next (the store persists within a test file).
afterEach(() => {
  try {
    require('./src/stores/onboarding-draft.store').useOnboardingDraftStore.setState({ drafts: {} });
  } catch {
    // Store not loaded in this file — nothing to reset.
  }
});
