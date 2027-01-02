package com.duncit.countdown

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Woken when a countdown turns red, and (before Android 8) when it runs out. */
class CountdownAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    intent.data?.schemeSpecificPart?.let { Countdown.refresh(context, it) }
  }
}
