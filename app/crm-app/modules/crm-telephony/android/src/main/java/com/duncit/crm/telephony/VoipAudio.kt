package com.duncit.crm.telephony

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build

/**
 * Where a call talked from the app is heard: the loudspeaker when the agent
 * turns it on, otherwise a headset when one is connected (Bluetooth first,
 * then wired or USB), else the earpiece.
 */
internal object VoipAudio {
  private fun manager(context: Context) = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager

  /** True when the route was applied. */
  fun setSpeaker(context: Context, on: Boolean): Boolean {
    val audio = manager(context)
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
      @Suppress("DEPRECATION")
      audio.isSpeakerphoneOn = on
      return true
    }
    val devices = audio.availableCommunicationDevices
    val wanted = if (on) {
      devices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
    } else {
      HEADSETS.firstNotNullOfOrNull { type -> devices.firstOrNull { it.type == type } }
        ?: devices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE }
    }
    return wanted != null && audio.setCommunicationDevice(wanted)
  }

  /** The call is over: Android picks the route again. */
  fun reset(context: Context) {
    val audio = manager(context)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      audio.clearCommunicationDevice()
    } else {
      @Suppress("DEPRECATION")
      audio.isSpeakerphoneOn = false
    }
  }

  private val HEADSETS = listOf(
    AudioDeviceInfo.TYPE_BLE_HEADSET,
    AudioDeviceInfo.TYPE_BLUETOOTH_SCO,
    AudioDeviceInfo.TYPE_WIRED_HEADSET,
    AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
    AudioDeviceInfo.TYPE_USB_HEADSET,
  )
}
