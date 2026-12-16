package com.duncit.crm.telephony

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

/**
 * A call talked from the app (the calling page in its WebView) keeps the
 * microphone while the app is in the background: Android allows that only to
 * a foreground service of type microphone, with its ongoing notification.
 * The notification is worded by the labels the app sends; nothing English is
 * invented here. Started when the call is placed, stopped when it ends.
 */
class VoipCallService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val title = intent?.getStringExtra(EXTRA_TITLE).orEmpty()
    val channelName = intent?.getStringExtra(EXTRA_CHANNEL).orEmpty().ifEmpty { title }
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    manager.createNotificationChannel(NotificationChannel(CHANNEL, channelName, NotificationManager.IMPORTANCE_LOW))
    val builder = NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(R.drawable.ic_crm_call)
      .setContentTitle(title)
      .setContentText(intent?.getStringExtra(EXTRA_BODY).orEmpty())
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setOngoing(true)
    packageManager.getLaunchIntentForPackage(packageName)?.let {
      builder.setContentIntent(PendingIntent.getActivity(this, NOTIFICATION_ID, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
    }
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        startForeground(NOTIFICATION_ID, builder.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
      } else {
        startForeground(NOTIFICATION_ID, builder.build())
      }
    } catch (_: RuntimeException) {
      // No microphone permission, or Android refused a foreground start: the call still runs while the app is open.
      stopSelf()
    }
    return START_NOT_STICKY
  }

  /** The app was swiped away: its calling page is gone, so is the call. */
  override fun onTaskRemoved(rootIntent: Intent?) {
    stopSelf()
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    VoipAudio.reset(this)
    super.onDestroy()
  }

  companion object {
    private const val CHANNEL = "crm_voip_call"
    private const val NOTIFICATION_ID = 4103
    private const val EXTRA_CHANNEL = "channelName"
    private const val EXTRA_TITLE = "title"
    private const val EXTRA_BODY = "body"

    /** False when Android would not start it (the app is not in front). */
    fun start(context: Context, labels: Map<String, String>): Boolean {
      val intent = Intent(context, VoipCallService::class.java)
        .putExtra(EXTRA_CHANNEL, labels[EXTRA_CHANNEL].orEmpty())
        .putExtra(EXTRA_TITLE, labels[EXTRA_TITLE].orEmpty())
        .putExtra(EXTRA_BODY, labels[EXTRA_BODY].orEmpty())
      return try {
        ContextCompat.startForegroundService(context, intent)
        true
      } catch (_: RuntimeException) {
        false
      }
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, VoipCallService::class.java))
    }
  }
}
