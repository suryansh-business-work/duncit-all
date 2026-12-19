import { createContext, useContext, type ReactNode } from 'react';
import { useLiveCamera, type LiveCamera } from './useLiveCamera';

const CameraContext = createContext<LiveCamera | null>(null);

/** Watches one camera once for everything below it: its live picture and the board its line or boxes are drawn on. */
export function LiveCameraProvider({ cameraId, children }: Readonly<{ cameraId: string; children: ReactNode }>) {
  return <CameraContext.Provider value={useLiveCamera(cameraId)}>{children}</CameraContext.Provider>;
}

/** The camera being watched; a part rendered outside the provider is a programming error. */
export function useWatchedCamera(): LiveCamera {
  const live = useContext(CameraContext);
  if (!live) throw new Error('useWatchedCamera: rendered outside LiveCameraProvider.');
  return live;
}
