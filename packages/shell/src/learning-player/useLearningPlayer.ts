import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatTutorialDuration, type CaptionChoice, type TutorialLanguageCode } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { captureFrame } from './learningSnapshot';
import { DEFAULT_PICTURE } from './learningStyle';
import { openingPosition } from './learningTime';
import type { SettingsView } from './settings/settingsViews';
import type { LearningVideo } from './types';
import { useLearningAbLoop } from './useLearningAbLoop';
import { useLearningAudioFx } from './useLearningAudioFx';
import { useLearningCaptions } from './useLearningCaptions';
import { useLearningCommands } from './useLearningCommands';
import { useLearningDisplay } from './useLearningDisplay';
import { useLearningHeartbeat } from './useLearningHeartbeat';
import { useLearningIdleControls } from './useLearningIdleControls';
import { useLearningMiniPlayer } from './useLearningMiniPlayer';
import { useLearningPageKeys } from './useLearningPageKeys';
import { useLearningPrefs } from './useLearningPrefs';
import { useLearningSleepTimer } from './useLearningSleepTimer';
import { useLearningSource } from './useLearningSource';
import { useLearningStats } from './useLearningStats';
import { useLearningToast } from './useLearningToast';
import { useLearningVideo } from './useLearningVideo';
import { fireAndForget } from '@duncit/logs';
import { LEARNING_LOGGER } from './learning';

export interface LearningPlayerProps {
  learning: LearningVideo;
  /** Start playing on its own: once the viewer picked a video or pressed Next. */
  autoPlay: boolean;
  onNext?: () => void;
  onPrevious?: () => void;
  onPlay: () => void;
  onTime: (position: number, duration: number) => void;
  onEnded: () => void;
  /** The chapter list's heading. Without it (or without chapters) no list is drawn. */
  chaptersLabel?: string;
  /** The language the page wants; the viewer's own choice (the switch, the E key) follows it. */
  language?: TutorialLanguageCode;
  onLanguageChange?: (language: TutorialLanguageCode) => void;
  /** Where to open, in seconds (a link's `?t=`); else where the viewer left off. */
  startAt?: number;
  /** The playlist's slug: shared links carry it as `?list=`. */
  listSlug?: string;
  /** Called once when the server says this video is now completed. */
  onCompleted?: (id: string) => void;
  /** The next video, for the up-next card. */
  next?: { title: string; thumbnail_url?: string };
  /** Theater mode, controlled by the page; else the player keeps it. */
  theater?: boolean;
  onTheater?: (on: boolean) => void;
  /** Draw Share and Download under the title (default true). */
  showActions?: boolean;
  /** Report watch time to the server (default true). */
  trackProgress?: boolean;
  /** Draw the title, description and actions under the picture (default true). A page that draws its own turns it off. */
  showDetails?: boolean;
  /** Drawn beside the title: the counts. */
  titleExtra?: ReactNode;
  /** The page's own title and actions, drawn between the picture and the chapters. */
  details?: ReactNode;
}

/** Everything one player is made of: the video, its source, its settings and the parts that float over it. */
export function useLearningPlayer(props: LearningPlayerProps) {
  const { learning, onNext, onPrevious, onPlay, onTime, onEnded, language, onLanguageChange, startAt, onCompleted, trackProgress = true, onTheater } = props;
  const { t } = useTranslation();
  const { prefs, update } = useLearningPrefs();
  const toast = useLearningToast();
  const frameRef = useRef<HTMLDivElement>(null);
  const placeRef = useRef<HTMLDivElement>(null);
  const endHandler = useRef<() => void>(() => undefined);
  const [opened] = useState(() => openingPosition(startAt, learning.my_progress, learning.duration_sec));
  const video = useLearningVideo({ rate: prefs.rate, preservePitch: prefs.preservePitch, volume: prefs.volume, muted: prefs.muted, startAt: opened.at, onPlay, onTime, onEnded: () => endHandler.current() });
  const source = useLearningSource({ learning, videoRef: video.ref, loadedDuration: video.duration, keepPlace: video.keepPlace, prefs, update, language, onLanguageChange, say: toast.show });
  const [captionChoice, setCaptionChoice] = useState<CaptionChoice | null>(prefs.captions);
  const captions = useLearningCaptions(source.variant.id, video.position, captionChoice);
  const audioFx = useLearningAudioFx({
    videoRef: video.ref,
    settings: prefs.audio,
    volume: prefs.volume,
    keepPlace: video.keepPlace,
    onUnavailable: (problem) => toast.show(t(problem === 'cors' ? 'learning.player.audioFxBlocked' : 'learning.player.audioFxUnsupported')),
  });
  const heartbeat = useLearningHeartbeat({
    videoRef: video.ref,
    tutorialId: source.variant.id,
    language: source.variant.language,
    enabled: trackProgress,
    alreadyCompleted: learning.my_progress?.completed ?? false,
    onCompleted,
  });
  const display = useLearningDisplay({ frameRef, videoRef: video.ref, onFailed: (what) => toast.show(t(what === 'pip' ? 'learning.player.pipFailed' : 'learning.player.fullscreenFailed')) });
  const mini = useLearningMiniPlayer(placeRef, {
    videoId: learning.id,
    playing: video.playing,
    ended: video.ended,
    enabled: prefs.miniPlayer,
    suspended: display.fullscreen || display.pip,
  });
  const loop = useLearningAbLoop({ position: video.position, seek: video.seek });
  const [panels, setPanels] = useState({ transcript: false, stats: false, help: false });
  const [settingsAnchor, setSettingsAnchor] = useState<HTMLElement | null>(null);
  const [settingsView, setSettingsView] = useState<SettingsView>('main');
  const [picture, setPicture] = useState(DEFAULT_PICTURE);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const [focusWithin, setFocusWithin] = useState(false);
  const [held, setHeld] = useState(false);
  const stats = useLearningStats(video.ref, panels.stats);
  const idle = useLearningIdleControls(video.playing, focusWithin || settingsAnchor !== null);
  const sleep = useLearningSleepTimer(() => {
    video.pause();
    toast.show(t('learning.player.sleepDone'));
  });

  endHandler.current = () => {
    onEnded();
    if (sleep.spentAtEnd()) {
      setHeld(true);
      toast.show(t('learning.player.sleepDone'));
    }
  };

  useEffect(() => {
    if (video.playing) setHeld(false);
  }, [video.playing]);

  useEffect(() => setContainer(frameRef.current), []);

  const resumeNotice = useRef(opened.resumed);
  useEffect(() => {
    // Said once, when the video opens where the viewer left off.
    if (!resumeNotice.current) return;
    resumeNotice.current = false;
    toast.show(t('learning.player.resumedAt', { vars: { time: formatTutorialDuration(opened.at) } }), { label: t('learning.player.startOver'), run: () => video.seek(0) });
  }, [opened.at, t, toast, video]);

  const theater = props.theater ?? prefs.theater;
  const chooseCaptions = (choice: CaptionChoice) => {
    setCaptionChoice(choice);
    update({ captions: choice });
  };
  const togglePanel = (name: 'transcript' | 'stats' | 'help') => setPanels((current) => ({ ...current, [name]: !current[name] }));
  const keys = useLearningCommands({
    prefs,
    update,
    video,
    captions,
    chooseCaptions,
    toggleLanguage: source.toggleLanguage,
    toggleFullscreen: display.toggleFullscreen,
    togglePip: display.togglePip,
    toggleTheater: () => {
      update({ theater: !theater });
      onTheater?.(!theater);
    },
    setLoopPoint: loop.setPoint,
    clearLoop: loop.clear,
    snapshot: () => {
      const element = video.ref.current;
      if (element) fireAndForget(captureFrame(element, source.variant.title).then((ok) => toast.show(t(ok ? 'learning.player.snapshotSaved' : 'learning.player.snapshotFailed'))), LEARNING_LOGGER, 'LearningPlayer', 'snapshot');
    },
    onNext,
    onPrevious,
    toggleStats: () => togglePanel('stats'),
    toggleHelp: () => togglePanel('help'),
    sayRate: (rate) => toast.show(t('learning.player.speedToast', { vars: { rate } })),
    wake: idle.wake,
  });

  useLearningPageKeys({ frameRef, enabled: prefs.pageShortcuts, onKeyDown: keys.onKeyDown });

  return {
    ...keys,
    props,
    prefs,
    update,
    toast,
    frameRef,
    placeRef,
    video,
    source,
    captions,
    chooseCaptions,
    audioFx,
    heartbeat,
    display,
    mini,
    loop,
    sleep,
    stats,
    idle,
    panels,
    togglePanel,
    settingsAnchor,
    setSettingsAnchor,
    settingsView,
    setSettingsView,
    /** Opens the gear menu on a page (the speed button opens it on Speed). */
    openSettings: (anchor: HTMLElement, view: SettingsView = 'main') => {
      setSettingsView(view);
      setSettingsAnchor(anchor);
    },
    picture,
    setPicture,
    container,
    setFocusWithin,
    theater,
    upNext: { open: video.ended && Boolean(onNext) && !held, cancel: () => setHeld(true) },
  };
}

export type LearningPlayerModel = ReturnType<typeof useLearningPlayer>;
