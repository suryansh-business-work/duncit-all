/** A camera found on the venue's network, as the add form would fill it in. Never a username or a password. */
export interface LanCamera {
  name: string;
  host: string;
  port: number;
  path: string;
  /** A recorder's channel, when the camera is one. */
  channel: number | null;
}

/** A camera's username and password, for a stream check on this phone only. */
export interface CameraSignIn {
  username: string;
  password: string;
}

/** How a stream check went: it played, it could not be reached, or this phone cannot check. */
export type StreamCheck = 'OK' | 'UNREACHABLE' | 'UNSUPPORTED';

/**
 * Searching the venue's network for cameras (ONVIF) and checking that an RTSP
 * stream plays both need native code, and they run on the phone that runs the
 * camera — that is where the camera's password is typed and stays.
 */
export interface LanCameraDiscovery {
  /** False until the native camera runtime is on this phone. */
  supported: boolean;
  searching: boolean;
  cameras: readonly LanCamera[];
  /** Looks for cameras on this phone's network; fills `cameras`. */
  search: () => Promise<void>;
  /**
   * Asks the stream to answer from this phone, signing in with `signIn` (what
   * the form holds, used once in memory) or else the sign-in this phone keeps
   * for that address.
   */
  checkStream: (
    camera: Pick<LanCamera, 'host' | 'port' | 'path'>,
    signIn?: CameraSignIn | null,
  ) => Promise<StreamCheck>;
}
