import ffmpegStaticPath from 'ffmpeg-static';

/**
 * The FFmpeg binary every video job runs. Docker (alpine musl) supplies it via
 * `apk add ffmpeg` + FFMPEG_PATH, because the ffmpeg-static npm binary is
 * glibc; ffmpeg-static covers local development; a bare `ffmpeg` on PATH is
 * the last resort. An empty FFMPEG_PATH counts as unset.
 */
export const FFMPEG_BINARY: string = process.env.FFMPEG_PATH || ffmpegStaticPath || 'ffmpeg';
