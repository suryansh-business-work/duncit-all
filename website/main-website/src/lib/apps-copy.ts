/**
 * The words an app's page hands to its scripts (the #apps-copy JSON), each read from
 * the server-first translator at build time. Templates keep their `{name}` /
 * `{views}`-style holes; the scripts fill them. Keys are written out in full so
 * the translation-key check can find each one.
 */
import type { Translator } from '@duncit/i18n';
import { otpTimerCopy, type OtpTimerCopy } from '@duncit/utils';
import type { PlayerCopy } from '../scripts/video-player/dom';

export interface LearningCopy {
  playlist: string;
  empty: string;
  loading: string;
  videoOf: string;
  views: string;
  done: string;
  remaining: string;
  total: string;
  next: string;
  save: string;
  saved: string;
  info: string;
  language: string;
  watched: string;
  saveFailed: string;
  languages: Record<string, string>;
}

export interface CommentsCopy {
  heading: string;
  count: string;
  label: string;
  placeholder: string;
  post: string;
  remove: string;
  signIn: string;
  signedInAs: string;
  signOut: string;
  empty: string;
  error: string;
  more: string;
  required: string;
  tooLong: string;
  chars: string;
  failed: string;
  removeFailed: string;
  closed: string;
  you: string;
}

export interface OtpCopy {
  invalidPhone: string;
  invalidCode: string;
  sentTo: string;
  resend: string;
  timer: OtpTimerCopy;
  notRegistered: string;
  rateLimited: string;
  failed: string;
  wrongCode: string;
  signedIn: string;
}

export interface AppPageCopy {
  promoHeading: string;
  aboutHeading: string;
  screens: string;
  /** The breadcrumb trail's names (structured data). */
  crumbs: { home: string; apps: string };
  player: PlayerCopy;
  learning: LearningCopy;
  comments: CommentsCopy;
  otp: OtpCopy;
  linkCopied: string;
  shareFailed: string;
  downloadFailed: string;
  /** `{name}`: the alt text of an app screenshot. */
  screenAlt: string;
  /** The header's numbers about the Learning videos. */
  stats: { videos: string; views: string };
}

export function appPageCopy(t: Translator['t']): AppPageCopy {
  const captionsEn = t('website.main.apps.player.captionsEn');
  const captionsHi = t('website.main.apps.player.captionsHi');
  return {
    promoHeading: t('website.main.apps.promoHeading'),
    aboutHeading: t('website.main.apps.aboutHeading'),
    screens: t('website.main.apps.screens'),
    crumbs: { home: t('website.main.apps.crumbHome'), apps: t('website.main.apps.eyebrow') },
    player: {
      label: t('website.main.apps.player.label'),
      play: t('website.main.apps.player.play'),
      pause: t('website.main.apps.player.pause'),
      mute: t('website.main.apps.player.mute'),
      unmute: t('website.main.apps.player.unmute'),
      volume: t('website.main.apps.player.volume'),
      seek: t('website.main.apps.player.seek'),
      back: t('website.main.apps.player.back'),
      forward: t('website.main.apps.player.forward'),
      speed: t('website.main.apps.player.speed'),
      normalSpeed: t('website.main.apps.player.normalSpeed'),
      audio: t('website.main.apps.learning.language'),
      captions: t('website.main.apps.player.captions'),
      captionsOff: t('website.main.apps.player.captionsOff'),
      captionsEn,
      captionsHi,
      fullscreen: t('website.main.apps.player.fullscreen'),
      exitFullscreen: t('website.main.apps.player.exitFullscreen'),
      pip: t('website.main.apps.player.pip'),
      share: t('website.main.apps.player.share'),
      download: t('website.main.apps.player.download'),
      error: t('website.main.apps.player.error'),
    },
    learning: {
      playlist: t('website.main.apps.learning.playlist'),
      empty: t('website.main.apps.learning.empty'),
      loading: t('website.main.watch.loading'),
      videoOf: t('website.main.apps.learning.videoOf'),
      views: t('website.main.apps.learning.views'),
      done: t('website.main.apps.learning.done'),
      remaining: t('website.main.apps.learning.remaining'),
      total: t('website.main.apps.learning.total'),
      next: t('website.main.apps.learning.next'),
      save: t('website.main.apps.learning.save'),
      saved: t('website.main.apps.learning.saved'),
      info: t('website.main.apps.learning.info'),
      language: t('website.main.apps.learning.language'),
      watched: t('website.main.apps.learning.watched'),
      saveFailed: t('website.main.apps.learning.saveFailed'),
      languages: { en: captionsEn, hi: captionsHi },
    },
    comments: {
      heading: t('website.main.apps.comments.heading'),
      count: t('website.main.apps.comments.count'),
      label: t('website.main.apps.comments.label'),
      placeholder: t('website.main.apps.comments.placeholder'),
      post: t('website.main.apps.comments.post'),
      remove: t('website.main.apps.comments.remove'),
      signIn: t('website.main.apps.comments.signIn'),
      signedInAs: t('website.main.apps.comments.signedInAs'),
      signOut: t('website.main.apps.comments.signOut'),
      empty: t('website.main.apps.comments.empty'),
      error: t('website.main.apps.comments.error'),
      more: t('website.main.apps.comments.more'),
      required: t('website.main.apps.comments.required'),
      tooLong: t('website.main.apps.comments.tooLong'),
      chars: t('website.main.apps.comments.chars'),
      failed: t('website.main.apps.comments.failed'),
      removeFailed: t('website.main.apps.comments.removeFailed'),
      closed: t('website.main.apps.comments.closed'),
      you: t('website.main.apps.comments.you'),
    },
    otp: {
      invalidPhone: t('website.main.apps.otp.invalidPhone'),
      invalidCode: t('website.main.apps.otp.invalidCode'),
      sentTo: t('website.main.apps.otp.sentTo'),
      resend: t('website.main.apps.otp.resend'),
      timer: otpTimerCopy(t),
      notRegistered: t('website.main.apps.otp.notRegistered'),
      rateLimited: t('website.main.apps.otp.rateLimited'),
      failed: t('website.main.apps.otp.failed'),
      wrongCode: t('website.main.apps.otp.wrongCode'),
      signedIn: t('website.main.apps.otp.signedIn'),
    },
    linkCopied: t('website.main.apps.player.linkCopied'),
    shareFailed: t('website.main.apps.player.shareFailed'),
    downloadFailed: t('website.main.apps.player.downloadFailed'),
    screenAlt: t('website.main.apps.screenLabel'),
    stats: { videos: t('website.main.apps.stats.videos'), views: t('website.main.apps.stats.views') },
  };
}
