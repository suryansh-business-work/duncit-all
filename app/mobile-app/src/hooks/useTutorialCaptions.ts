import { useEffect, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { logs } from '@duncit/logs';
import {
  captionState,
  nextCaptionChoice,
  type CaptionChoice,
  type CaptionState,
} from '@duncit/utils';

import { MobileTutorialCaptionsDocument } from '@/graphql/tutorials';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';

type CaptionTracks = ResultOf<typeof MobileTutorialCaptionsDocument>['videoCaptions'];

/** Each tutorial's tracks for this run of the app — a swipe back never asks twice. */
const asked = new Map<string, Promise<CaptionTracks>>();

/** A tutorial's ready subtitle tracks, asked once; a failed ask is forgotten so the next view tries again. */
export function loadTutorialCaptions(id: string): Promise<CaptionTracks> {
  const known = asked.get(id);
  if (known) return known;
  const request = graphqlRequest(
    MobileTutorialCaptionsDocument,
    { owner_id: id },
    { auth: true },
  ).then((data) => data.videoCaptions);
  asked.set(id, request);
  request.catch(() => asked.delete(id));
  return request;
}

interface Args {
  id: string;
  /** Only the tutorial on screen asks for its subtitles. */
  isActive: boolean;
  /** Where the video is, in seconds. */
  position: number;
  preferred: CaptionChoice | null;
  onChoose: (choice: CaptionChoice) => void;
}

export interface TutorialCaptions extends CaptionState {
  /** The CC button: the next track, then off. */
  cycle: () => void;
}

/** One tutorial's subtitles: its ready tracks, the one chosen and the line at the playhead. mWeb twin: useLearningCaptions. */
export function useTutorialCaptions({
  id,
  isActive,
  position,
  preferred,
  onChoose,
}: Args): TutorialCaptions {
  const { locale } = useTranslation();
  const [tracks, setTracks] = useState<CaptionTracks>([]);

  useEffect(() => {
    if (!isActive) return undefined;
    let current = true;
    loadTutorialCaptions(id)
      .then((rows) => {
        if (current) setTracks(rows);
      })
      // Subtitles are an extra: without them the video still plays, so this is logged, not shown.
      .catch((error: unknown) => logs.mobileApp.warn('tutorials', 'captions', { error }));
    return () => {
      current = false;
    };
  }, [id, isActive]);

  const state = captionState(tracks, preferred, locale, position * 1000);
  return { ...state, cycle: () => onChoose(nextCaptionChoice(state.available, state.choice)) };
}
