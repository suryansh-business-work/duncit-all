import { useEffect, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';

import { fireAndForget } from '@/utils/fire-and-forget';

import { readCameraCredentials } from '../lan/credentials';
import type { CameraCredentials } from '../lan/rtsp';

export interface StoredCredentials {
  /** The secure store was read at least once. */
  loaded: boolean;
  /** The camera's sign-in on this phone, or null when none was saved here. */
  credentials: CameraCredentials | null;
}

const same = (a: CameraCredentials | null, b: CameraCredentials | null): boolean =>
  a?.username === b?.username && a?.password === b?.password;

/**
 * A network camera's username and password from THIS phone's secure store,
 * read again whenever the screen comes back to the front (the staff may just
 * have saved them in the camera's page). The same sign-in keeps the same
 * object, so a running stream is not reopened for nothing.
 */
export function useCameraCredentials(host: string, port: number): StoredCredentials {
  const isFocused = useIsFocused();
  const [stored, setStored] = useState<StoredCredentials>({ loaded: false, credentials: null });

  useEffect(() => {
    if (!isFocused) return undefined;
    let live = true;
    fireAndForget(
      readCameraCredentials(host, port).then((found) => {
        if (!live) return;
        setStored((previous) =>
          previous.loaded && same(previous.credentials, found)
            ? previous
            : { loaded: true, credentials: found },
        );
      }),
    );
    return () => {
      live = false;
    };
  }, [host, port, isFocused]);

  return stored;
}
