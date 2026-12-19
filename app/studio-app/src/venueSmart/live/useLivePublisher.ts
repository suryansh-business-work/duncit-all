import { useEffect, useState } from 'react';

import {
  createLivePublisher,
  type LiveDemand,
  type LiveLink,
  type LivePublisher,
} from './livePublisher';

/** Nobody is watching: no picture is made. */
export const NO_DEMAND: LiveDemand = { watching: 0, fps: 0 };

/** This phone's connection for the live view, and how it can be watched right now. */
export interface LiveOutlet {
  /** Null while no camera runs here. */
  publisher: LivePublisher | null;
  link: LiveLink;
}

/** Opens the connection while `active` (a camera runs on this phone's screen). */
export function useLivePublisher(token: string, active: boolean): LiveOutlet {
  const [publisher, setPublisher] = useState<LivePublisher | null>(null);
  const [link, setLink] = useState<LiveLink>('none');
  useEffect(() => {
    if (!active) return undefined;
    const opened = createLivePublisher(token, setLink);
    setPublisher(opened);
    return () => {
      setPublisher(null);
      setLink('none');
      opened.stop();
    };
  }, [token, active]);
  return { publisher, link };
}

/** Offers one camera to the live view; answers what watching asks of it right now. */
export function useLiveDemand(publisher: LivePublisher | null, cameraId: string): LiveDemand {
  const [demand, setDemand] = useState(NO_DEMAND);
  useEffect(() => {
    if (!publisher) return undefined;
    const remove = publisher.add(cameraId, setDemand);
    return () => {
      remove();
      setDemand(NO_DEMAND);
    };
  }, [publisher, cameraId]);
  return demand;
}
