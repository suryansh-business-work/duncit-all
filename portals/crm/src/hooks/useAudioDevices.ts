import { useEffect, useState } from 'react';
import { logs } from '@duncit/logs';

export interface AudioDevices {
  mics: MediaDeviceInfo[];
  speakers: MediaDeviceInfo[];
}

const NONE: AudioDevices = { mics: [], speakers: [] };

/**
 * This browser's microphones and speakers, kept current as headphones are
 * plugged in or out. Empty where the browser cannot list devices.
 */
export function useAudioDevices(active: boolean): AudioDevices {
  const [devices, setDevices] = useState<AudioDevices>(NONE);

  useEffect(() => {
    const media = globalThis.navigator?.mediaDevices;
    if (!active || !media?.enumerateDevices) return undefined;
    let alive = true;
    const load = () =>
      media
        .enumerateDevices()
        .then((list) => {
          if (!alive) return;
          setDevices({ mics: list.filter((d) => d.kind === 'audioinput'), speakers: list.filter((d) => d.kind === 'audiooutput') });
        })
        .catch((error: unknown) => logs.portal.crm.warn('useAudioDevices', 'enumerateDevices', { error }));
    load();
    media.addEventListener('devicechange', load);
    return () => {
      alive = false;
      media.removeEventListener('devicechange', load);
    };
  }, [active]);

  return devices;
}
