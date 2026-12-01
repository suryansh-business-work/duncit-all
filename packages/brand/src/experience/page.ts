import { createTracker } from './analytics';
import type { ExperienceSettings } from './api';
import { ExperienceEngine, pageSlots } from './engine';
import { hasLanding, showLanding } from './landing-shell';
import type { Drawer } from './session';
import { webStore } from './store';
import { deviceOf } from './visitor';

/** A visitor's page: the engine with their browser's memory and, where they allowed it, its figures. */
export function openPage(settings: ExperienceSettings, path: string): Drawer {
  const store = webStore();
  const tracker = createTracker({ settings, path, store: store.local, device: deviceOf, slots: pageSlots });
  const engine = new ExperienceEngine({
    settings,
    path,
    store,
    tracker,
    preview: false,
    onState: ({ rendered }) => {
      if (hasLanding()) showLanding(rendered.some(({ placement }) => placement === 'PAGE') ? 'ready' : 'missing');
    },
  });
  return {
    apply: (config) => engine.apply(config),
    dispose() {
      engine.dispose();
      tracker.dispose();
    },
  };
}
