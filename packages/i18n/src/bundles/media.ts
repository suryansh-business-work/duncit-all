import type { NestedCatalogue } from '../catalogue';

/**
 * The media picker's copy — a namespace of its own, not a surface's.
 *
 * @duncit/media-picker renders in the PORTALS (via the shell) and in mWeb, so
 * its strings belong to neither bundle: putting them in both would be two
 * hand-kept copies of the same sentences, which is exactly the drift rule 27
 * exists to stop. One namespace, shipped by whichever build imports the
 * package — the copy is compiled into each all the same.
 *
 * The native app does not use this package, which is why there is no third
 * consumer to keep in step.
 */
export const MEDIA_BUNDLE: NestedCatalogue = {
  media: {
    a11y: {
      close: 'Close',
    },
    picker: {
      title: 'Select an image',
      fromDevice: 'Upload from device',
      pexelsPhotos: 'Pexels photos',
      pexelsVideos: 'Pexels videos',
      uploading: 'Uploading…',
      useThis: 'Use this image',
      useThisVideo: 'Use this video',
      titleVideo: 'Select a video',
      uploadDocument: 'Upload document',
      useTheseCount: 'Use these {count}',
      pickUpToDevice: 'Pick up to {max} from your device.',
      pickUpToAny: 'Pick up to {max} — from your device, from Pexels, or both.',
      remove: 'Remove',
      removeImage: 'Remove image',
      removeAttachment: 'Remove attachment',
      noImage: 'No image',
      open: 'Open',
      urlPlaceholder: 'Click the icon to upload, or paste a URL…',
      attachFiles: 'Attach files',
      add: 'Add',
      uploadFailed: 'Upload failed',
    },
    /** The multi-image list field — a row per URL, reorderable. */
    list: {
      addImage: 'Add image',
      empty: 'No images yet. Click {action} to upload or pick from Pexels.',
      replace: 'Replace',
      moveUp: 'Move up',
      moveDown: 'Move down',
      noVideoFile: 'This video has no downloadable mp4',
    },
    crop: {
      title: 'Crop',
      suggested: 'Suggested',
      zoom: 'Crop zoom',
    },
    pexels: {
      credit: 'Pexels',
      importing: 'Importing…',
      searchPhotos: 'Search Pexels (e.g. coffee, sunset, basketball)…',
      searchVideos: 'Search Pexels videos…',
      noPhotos: 'No results — try a different query.',
      noVideos: 'No videos — try a different query.',
      landscape: 'Landscape',
      portrait: 'Portrait',
      square: 'Square',
    },
    device: {
      choosePdf: 'Click to choose a PDF',
      chooseVideo: 'Click to choose a video',
      chooseImage: 'Click to choose an image',
      hintPdf: 'PDF only · max 50 MB · uploads to ImageKit',
      hintVideo: 'MP4, MOV or WebM · max {mb} MB · uploads to ImageKit',
      hintVideoRules: '{formats} · max {mb} MB',
      hintImage: 'PNG, JPG, WebP, GIF · max {mb} MB · uploads to ImageKit',
      change: 'Change',
      uploading: 'Uploading',
      compressing: 'Compressing',
      croppingAndCompressing: 'Cropping & compressing',
      ruleTooShort: 'The video is {seconds} seconds long. It must be at least {min} seconds.',
      ruleTooLong: 'The video is {seconds} seconds long. It can be at most {max} seconds.',
      ruleNotVertical: 'The video must be vertical (taller than it is wide).',
    },
  },
};
