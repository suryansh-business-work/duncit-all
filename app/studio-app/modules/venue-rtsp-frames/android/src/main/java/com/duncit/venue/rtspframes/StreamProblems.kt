package com.duncit.venue.rtspframes

import androidx.media3.common.PlaybackException
import java.net.ConnectException
import java.net.NoRouteToHostException
import java.net.SocketTimeoutException
import java.net.UnknownHostException

/**
 * Why a stream stopped, in the few words the app shows: the camera refused
 * the username or password, it cannot be reached, the phone cannot decode its
 * video, or it stopped sending pictures. Only these codes leave this module:
 * never an error message, an address or a sign-in.
 */
internal object StreamProblems {
  const val AUTH_FAILED = "authFailed"
  const val UNREACHABLE = "unreachable"
  const val CODEC_UNSUPPORTED = "codecUnsupported"
  const val ENDED = "ended"
  const val FAILED = "failed"

  private val CODEC_CODES = setOf(
    PlaybackException.ERROR_CODE_DECODER_INIT_FAILED,
    PlaybackException.ERROR_CODE_DECODER_QUERY_FAILED,
    PlaybackException.ERROR_CODE_DECODING_FAILED,
    PlaybackException.ERROR_CODE_DECODING_FORMAT_EXCEEDS_CAPABILITIES,
    PlaybackException.ERROR_CODE_DECODING_FORMAT_UNSUPPORTED,
    PlaybackException.ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED,
    PlaybackException.ERROR_CODE_PARSING_MANIFEST_UNSUPPORTED,
  )

  private val NETWORK_CODES = setOf(
    PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED,
    PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT,
    PlaybackException.ERROR_CODE_TIMEOUT,
  )

  /** The RTSP client reports a refused sign-in as a 401 response in its message. */
  private fun isRefusedSignIn(error: Throwable): Boolean {
    val message = error.message ?: return false
    return message.contains("401") || message.contains("Unauthorized", ignoreCase = true)
  }

  private fun isNetwork(error: Throwable): Boolean =
    error is ConnectException ||
      error is SocketTimeoutException ||
      error is UnknownHostException ||
      error is NoRouteToHostException

  fun of(error: PlaybackException): String {
    val chain = generateSequence<Throwable>(error) { it.cause }.take(MAX_CAUSES).toList()
    return when {
      chain.any(::isRefusedSignIn) -> AUTH_FAILED
      error.errorCode in CODEC_CODES -> CODEC_UNSUPPORTED
      error.errorCode in NETWORK_CODES || chain.any(::isNetwork) -> UNREACHABLE
      else -> FAILED
    }
  }

  private const val MAX_CAUSES = 8
}
