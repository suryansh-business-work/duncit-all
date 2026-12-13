/** Full screen and picture-in-picture, where the browser offers them. */

export function toggleFullscreen(target: HTMLElement): Promise<void> {
  return document.fullscreenElement ? document.exitFullscreen() : target.requestFullscreen();
}

export const pipSupported = (): boolean => document.pictureInPictureEnabled === true;

export async function togglePip(video: HTMLVideoElement): Promise<void> {
  if (document.pictureInPictureElement) await document.exitPictureInPicture();
  else await video.requestPictureInPicture();
}
