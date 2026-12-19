package com.duncit.venue.rtspframes

import android.content.Context
import android.graphics.ImageFormat
import android.media.Image
import android.media.ImageReader
import android.net.Uri
import android.os.Handler
import android.os.SystemClock
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.Tracks
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.rtsp.RtspMediaSource
import expo.modules.kotlin.typedarray.Uint8Array

/** What a stream tells the module: its id, its state and, on an error, why. */
internal typealias StreamListener = (id: String, state: String, problem: String?) -> Unit

/**
 * One camera stream: ExoPlayer opens the RTSP address (the sign-in rides in
 * [uri] and is never logged), decodes into an ImageReader, and at most [fps]
 * times a second the newest picture is scaled into the model's input. Only
 * the latest frame is kept, in memory: a slow reader skips frames, nothing
 * queues, nothing is written anywhere. Every player call runs on [handler].
 */
@OptIn(UnstableApi::class)
internal class RtspStream(
  private val context: Context,
  private val handler: Handler,
  private val id: String,
  private val uri: Uri,
  fps: Int,
  private val listener: StreamListener,
) {
  companion object {
    /** The model's input is a square picture this many pixels wide. */
    const val FRAME_SIZE = 320
    const val FRAME_BYTES = FRAME_SIZE * FRAME_SIZE * 3
    /** How long the camera has to answer the RTSP handshake. */
    const val TIMEOUT_MS = 8_000L
    /** No picture for this long (after the first, or since opening) is a stopped stream. */
    const val STALL_MS = 10_000L
    const val FIRST_PICTURE_MS = 20_000L
    const val WATCH_EVERY_MS = 2_000L
    /** A guess until the decoder says the real size (the reader then follows it). */
    const val START_WIDTH = 640
    const val START_HEIGHT = 480
    const val READER_IMAGES = 3
    /** Pictures for the live view: at most this often, while somebody asked for one this recently. */
    const val JPEG_EVERY_MS = 110L
    const val JPEG_WANTED_MS = 2_000L
  }

  private val lock = Any()
  private val latest = ByteArray(FRAME_BYTES)
  private val scratch = ByteArray(FRAME_BYTES)
  private var latestAt = 0L
  private var latestJpeg: ByteArray? = null
  private var lastJpegAt = 0L
  private var readAt = 0L

  @Volatile private var fps = fps.coerceIn(1, 30)
  @Volatile private var closed = false
  /** When the live view last asked for a picture; none are made once it stops asking. */
  @Volatile private var jpegAskedAt = 0L
  private var streaming = false
  private var openedAt = 0L
  private var lastPictureAt = 0L
  private var lastSampleAt = 0L
  private var player: ExoPlayer? = null
  private var reader: ImageReader? = null

  private val watchdog = object : Runnable {
    override fun run() {
      if (closed) return
      val now = SystemClock.elapsedRealtime()
      val silentFor = now - if (streaming) lastPictureAt else openedAt
      if (silentFor > if (streaming) STALL_MS else FIRST_PICTURE_MS) {
        fail(StreamProblems.ENDED)
        return
      }
      handler.postDelayed(this, WATCH_EVERY_MS)
    }
  }

  private val playerListener = object : Player.Listener {
    override fun onPlayerError(error: PlaybackException) = fail(StreamProblems.of(error))

    override fun onPlaybackStateChanged(playbackState: Int) {
      if (playbackState == Player.STATE_ENDED) fail(StreamProblems.ENDED)
    }

    override fun onTracksChanged(tracks: Tracks) {
      // A stream whose video this phone cannot decode (or with no video at all) never sends a picture.
      if (!tracks.isEmpty && !tracks.isTypeSupported(C.TRACK_TYPE_VIDEO)) fail(StreamProblems.CODEC_UNSUPPORTED)
    }

    override fun onVideoSizeChanged(videoSize: VideoSize) {
      val current = reader
      if (videoSize.width <= 0 || videoSize.height <= 0) return
      if (current != null && current.width == videoSize.width && current.height == videoSize.height) return
      useReader(videoSize.width, videoSize.height)
    }
  }

  fun start() {
    handler.post { if (!closed) open() }
  }

  fun setFps(next: Int) {
    fps = next.coerceIn(1, 30)
  }

  /** Copies the newest frame into [target]: its time (ms since epoch), or 0 when none came since the last read. */
  fun readInto(target: Uint8Array): Double {
    synchronized(lock) {
      if (latestAt <= readAt) return 0.0
      target.write(latest, 0, FRAME_BYTES)
      readAt = latestAt
      return latestAt.toDouble()
    }
  }

  /** The newest picture for the live view, once; null when none came since the last one. */
  fun readJpeg(): ByteArray? {
    jpegAskedAt = SystemClock.elapsedRealtime()
    synchronized(lock) {
      val jpeg = latestJpeg
      latestJpeg = null
      return jpeg
    }
  }

  fun close() {
    closed = true
    handler.post { release() }
  }

  private fun open() {
    val exo = ExoPlayer.Builder(context).setLooper(handler.looper).build()
    player = exo
    exo.volume = 0f
    // Pictures only: the audio is never decoded (and no microphone is involved).
    exo.trackSelectionParameters = exo.trackSelectionParameters.buildUpon()
      .setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, true)
      .build()
    exo.addListener(playerListener)
    useReader(START_WIDTH, START_HEIGHT)
    val source = RtspMediaSource.Factory()
      .setForceUseRtpTcp(true)
      .setTimeoutMs(TIMEOUT_MS)
      .createMediaSource(MediaItem.fromUri(uri))
    exo.setMediaSource(source)
    exo.prepare()
    exo.playWhenReady = true
    openedAt = SystemClock.elapsedRealtime()
    emit("connecting", null)
    handler.postDelayed(watchdog, WATCH_EVERY_MS)
  }

  /** A reader the size of the decoded picture; the old one is closed once the player has let go of it. */
  private fun useReader(width: Int, height: Int) {
    val next = ImageReader.newInstance(width, height, ImageFormat.YUV_420_888, READER_IMAGES)
    next.setOnImageAvailableListener({ onPicture(it) }, handler)
    val previous = reader
    reader = next
    player?.setVideoSurface(next.surface)
    previous?.close()
  }

  private fun onPicture(source: ImageReader) {
    val image = source.acquireLatestImage() ?: return
    try {
      if (closed) return
      val now = SystemClock.elapsedRealtime()
      lastPictureAt = now
      if (!streaming) {
        streaming = true
        emit("streaming", null)
      }
      keepJpeg(image, now)
      if (now - lastSampleAt < (900L / fps)) return
      lastSampleAt = now
      if (!FrameScaler.toModelInput(image, FRAME_SIZE, scratch)) return
      synchronized(lock) {
        System.arraycopy(scratch, 0, latest, 0, FRAME_BYTES)
        latestAt = System.currentTimeMillis()
      }
    } finally {
      image.close()
    }
  }

  /** Keeps one JPEG of this picture while the live view asks for them. */
  private fun keepJpeg(image: Image, now: Long) {
    if (now - jpegAskedAt > JPEG_WANTED_MS || now - lastJpegAt < JPEG_EVERY_MS) return
    lastJpegAt = now
    val jpeg = FrameJpeg.of(image) ?: return
    synchronized(lock) { latestJpeg = jpeg }
  }

  private fun fail(problem: String) {
    if (closed) return
    emit("error", problem)
    closed = true
    handler.post { release() }
  }

  private fun emit(state: String, problem: String?) {
    if (!closed) listener(id, state, problem)
  }

  private fun release() {
    handler.removeCallbacks(watchdog)
    player?.removeListener(playerListener)
    player?.release()
    player = null
    reader?.close()
    reader = null
    synchronized(lock) {
      latest.fill(0)
      latestJpeg = null
      latestAt = 0L
      readAt = 0L
    }
  }
}
