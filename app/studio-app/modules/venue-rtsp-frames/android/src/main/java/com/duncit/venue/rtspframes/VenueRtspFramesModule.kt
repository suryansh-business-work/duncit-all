package com.duncit.venue.rtspframes

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.HandlerThread
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.typedarray.Uint8Array
import java.util.concurrent.ConcurrentHashMap

/**
 * Pictures from the venue's own network cameras for the on-device person
 * detector and the venue's live view (Venue Smart). Each stream is opened with its sign-in passed in
 * per call — never stored, never logged — and hands the app only the
 * frames it pulls with `readFrame` and `readJpeg`, plus plain state events. Every
 * decision (which camera, how often, when to try again) is the app's
 * TypeScript; this module only opens, decodes, scales and closes.
 */
class VenueRtspFramesModule : Module() {
  private companion object {
    /** The most streams one phone decodes at once. */
    const val MAX_STREAMS = 4
    const val STATE_EVENT = "onStreamState"
  }

  private val streams = ConcurrentHashMap<String, RtspStream>()
  private var thread: HandlerThread? = null
  private var handler: Handler? = null

  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw CodedException("ERR_NO_CONTEXT", "The app is not ready", null)

  /** The one thread every player runs on (ExoPlayer wants a looper of its own). */
  @Synchronized
  private fun playerHandler(): Handler {
    handler?.let { return it }
    val started = HandlerThread("VenueRtspFrames").also { it.start() }
    thread = started
    return Handler(started.looper).also { handler = it }
  }

  /** The stream's address with its sign-in in the user part, which the RTSP client reads and strips. */
  private fun signedUri(url: String, username: String, password: String): Uri {
    val base = Uri.parse(url)
    if (base.scheme != "rtsp" || base.host.isNullOrEmpty()) throw CodedException("ERR_STREAM_URL", "Not an RTSP address", null)
    if (username.isEmpty()) return base
    val authority = "${Uri.encode(username)}:${Uri.encode(password)}@${base.encodedAuthority}"
    return base.buildUpon().encodedAuthority(authority).build()
  }

  private fun closeAll() {
    streams.values.forEach { it.close() }
    streams.clear()
  }

  override fun definition() = ModuleDefinition {
    Name("VenueRtspFrames")

    Constant("maxStreams") { MAX_STREAMS }
    Constant("frameSize") { RtspStream.FRAME_SIZE }

    Events(STATE_EVENT)

    Function("isSupported") { true }

    /** Opens (or reopens) stream [id]. Throws ERR_TOO_MANY_STREAMS past the cap. */
    Function("open") { id: String, url: String, username: String, password: String, fps: Int ->
      streams.remove(id)?.close()
      if (streams.size >= MAX_STREAMS) {
        throw CodedException("ERR_TOO_MANY_STREAMS", "This phone already decodes $MAX_STREAMS streams", null)
      }
      val stream = RtspStream(context, playerHandler(), id, signedUri(url, username, password), fps) { streamId, state, problem ->
        sendEvent(STATE_EVENT, mapOf("id" to streamId, "state" to state, "problem" to problem))
      }
      streams[id] = stream
      stream.start()
    }

    Function("setFps") { id: String, fps: Int ->
      streams[id]?.setFps(fps)
    }

    /** The newest frame of [id] into [target] (frameSize² × 3 RGB bytes): its time in ms, or 0 when none is new. */
    Function("readFrame") { id: String, target: Uint8Array ->
      if (target.byteLength < RtspStream.FRAME_BYTES) throw CodedException("ERR_FRAME_BUFFER", "The frame buffer is too small", null)
      streams[id]?.readInto(target) ?: 0.0
    }

    /** The newest picture of [id] as a JPEG for the live view; null when none is ready (asking starts them). */
    Function("readJpeg") { id: String ->
      streams[id]?.readJpeg()
    }

    Function("close") { id: String ->
      streams.remove(id)?.close()
    }

    OnDestroy {
      closeAll()
      thread?.quitSafely()
    }
  }
}
