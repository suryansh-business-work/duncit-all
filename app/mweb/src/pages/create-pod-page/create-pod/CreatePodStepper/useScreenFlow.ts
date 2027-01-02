import { useState } from 'react';
import {
  CREATE_POD_SCREENS,
  CREATE_POD_SCREEN_STEP,
  createPodFirstScreen,
  createPodScreens,
  createPodSendsOffer,
  type CreatePodScreen,
} from '@duncit/utils';
import type { CreatePodForm } from '../create-pod.types';

/** Where the host is in the stepper: the screen, the stored step it belongs to
 * and the ways on from it. Native twin: useScreenFlow. */
export function useScreenFlow(form: CreatePodForm, initialStep: number) {
  const sendsOffer = createPodSendsOffer({
    pod_mode: form.watch('pod_mode'),
    partner_request_id: form.watch('partner_request_id'),
    venue_slot_id: form.watch('venue_slot_id'),
    venue_source: form.watch('venue_source'),
  });
  const [screen, setScreen] = useState<CreatePodScreen>(() => createPodFirstScreen(initialStep, sendsOffer));
  // Which way the host last moved, so the next screen slides in from that side.
  const [forward, setForward] = useState(true);
  const screens = createPodScreens(sendsOffer);
  const at = screens.indexOf(screen);

  const goTo = (target: CreatePodScreen) => {
    setForward(CREATE_POD_SCREENS.indexOf(target) >= CREATE_POD_SCREENS.indexOf(screen));
    setScreen(target);
  };

  return {
    screen,
    step: CREATE_POD_SCREEN_STEP[screen],
    sendsOffer,
    forward,
    isFirst: at === 0,
    isLast: at === screens.length - 1,
    /** The screen Next leads to; the last screen has none. */
    nextScreen: screens[at + 1],
    goTo,
    /** Opens a stored step on its first screen. */
    goToStep: (step: number) => goTo(createPodFirstScreen(step, sendsOffer)),
    back: () => goTo(screens[Math.max(0, at - 1)] as CreatePodScreen),
    next: () => goTo(screens[Math.min(screens.length - 1, at + 1)] as CreatePodScreen),
  };
}
