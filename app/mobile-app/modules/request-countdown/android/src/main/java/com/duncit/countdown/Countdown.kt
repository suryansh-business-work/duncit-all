package com.duncit.countdown

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.service.notification.StatusBarNotification
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject

/**
 * One countdown notification: its key (the push's tag), the deadline and the
 * moment the timer turns from yellow to red, both in epoch milliseconds (0 =
 * never red). The values travel in the notification's own extras, so nothing
 * is stored.
 */
internal data class Countdown(val key: String, val until: Long, val urgentAt: Long) {
  private fun isUrgent(now: Long) = urgentAt in 1..now

  private fun toExtras() = Bundle().apply {
    putString(EXTRA_KEY, key)
    putLong(EXTRA_UNTIL, until)
    putLong(EXTRA_URGENT_AT, urgentAt)
  }

  /** The notification redrawn with the timer beside its title and text. */
  private fun draw(context: Context, base: Notification): Notification {
    val now = System.currentTimeMillis()
    val builder = Notification.Builder.recoverBuilder(context, base)
      .setStyle(Notification.DecoratedCustomViewStyle())
      .setCustomContentView(views(context, R.layout.countdown_compact, base, now))
      .setCustomHeadsUpContentView(views(context, R.layout.countdown_compact, base, now))
      .setCustomBigContentView(views(context, R.layout.countdown_expanded, base, now))
      .addExtras(toExtras())
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      builder.setTimeoutAfter((until - now).coerceAtLeast(1))
    }
    return builder.build()
  }

  /** The system's chronometer ticks by itself; one per colour, and only one of them is shown. */
  private fun views(context: Context, layout: Int, base: Notification, now: Long): RemoteViews {
    val views = RemoteViews(context.packageName, layout)
    views.setTextViewText(R.id.countdown_title, base.extras.getCharSequence(Notification.EXTRA_TITLE))
    views.setTextViewText(R.id.countdown_body, base.extras.getCharSequence(Notification.EXTRA_TEXT))
    val elapsed = SystemClock.elapsedRealtime() + (until - now)
    for (timer in intArrayOf(R.id.countdown_timer, R.id.countdown_timer_urgent)) {
      views.setChronometerCountDown(timer, true)
      views.setChronometer(timer, elapsed, null, true)
    }
    val urgent = isUrgent(now)
    views.setViewVisibility(R.id.countdown_timer, if (urgent) View.GONE else View.VISIBLE)
    views.setViewVisibility(R.id.countdown_timer_urgent, if (urgent) View.VISIBLE else View.GONE)
    return views
  }

  /** Wakes the app when the colour changes, and before Android 8 when the time runs out. */
  private fun schedule(context: Context) {
    val now = System.currentTimeMillis()
    val next = when {
      urgentAt > now && urgentAt < until -> urgentAt
      Build.VERSION.SDK_INT < Build.VERSION_CODES.O -> until
      else -> return
    }
    context.getSystemService(AlarmManager::class.java)
      .setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, alarm(context, key))
  }

  companion object {
    const val CANCEL = "countdown_cancel"
    private const val EXTRA_KEY = "duncit.countdown.key"
    private const val EXTRA_UNTIL = "duncit.countdown.until"
    private const val EXTRA_URGENT_AT = "duncit.countdown.urgentAt"

    /** The countdown a push asks for; null for any other push, or one already past its deadline. */
    fun from(data: JSONObject?): Countdown? {
      val key = data?.optString("tag").orEmpty()
      val until = data?.optLong("countdown_until") ?: 0L
      if (key.isEmpty() || until <= System.currentTimeMillis()) return null
      return Countdown(key, until, data?.optLong("countdown_urgent_at") ?: 0L)
    }

    /** Draws a newly received countdown, replacing any still shown under the same key. */
    fun present(context: Context, base: Notification, countdown: Countdown): Notification {
      cancel(context, countdown.key)
      countdown.schedule(context)
      return countdown.draw(context, base)
    }

    fun cancel(context: Context, key: String) {
      val manager = context.getSystemService(NotificationManager::class.java)
      shown(manager, key).forEach { manager.cancel(it.tag, it.id) }
      context.getSystemService(AlarmManager::class.java).cancel(alarm(context, key))
    }

    /** Redraws a shown countdown without a second sound, or removes it once it has run out. */
    fun refresh(context: Context, key: String) {
      val manager = context.getSystemService(NotificationManager::class.java)
      shown(manager, key).forEach { current ->
        val extras = current.notification.extras
        val countdown = Countdown(key, extras.getLong(EXTRA_UNTIL), extras.getLong(EXTRA_URGENT_AT))
        if (countdown.until <= System.currentTimeMillis()) {
          manager.cancel(current.tag, current.id)
          return@forEach
        }
        val redrawn = countdown.draw(context, current.notification)
        redrawn.flags = redrawn.flags or Notification.FLAG_ONLY_ALERT_ONCE
        manager.notify(current.tag, current.id, redrawn)
        countdown.schedule(context)
      }
    }

    private fun shown(manager: NotificationManager, key: String): List<StatusBarNotification> =
      manager.activeNotifications.filter { it.notification.extras.getString(EXTRA_KEY) == key }

    private fun alarm(context: Context, key: String): PendingIntent {
      val intent = Intent(context, CountdownAlarmReceiver::class.java)
        .setData(Uri.fromParts("duncit-countdown", key, null))
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      return PendingIntent.getBroadcast(context, 0, intent, flags)
    }
  }
}
