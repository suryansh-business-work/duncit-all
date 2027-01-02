package com.duncit.countdown

import android.content.Context
import android.content.Intent
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.service.NotificationsService
import expo.modules.notifications.service.interfaces.PresentationDelegate

/**
 * expo-notifications' receiver, plus two things: a notification that carries a
 * deadline is drawn with a live countdown, and the server can take one down
 * with a push that shows nothing.
 */
class CountdownNotificationsService : NotificationsService() {
  override fun getPresentationDelegate(context: Context): PresentationDelegate =
    CountdownPresentationDelegate(context)

  override fun onReceiveNotification(context: Context, intent: Intent) {
    @Suppress("DEPRECATION")
    val received = intent.getParcelableExtra<Notification>(NOTIFICATION_KEY)
    val cancelled = received?.notificationRequest?.content?.body?.optString(Countdown.CANCEL).orEmpty()
    if (cancelled.isEmpty()) {
      super.onReceiveNotification(context, intent)
    } else {
      Countdown.cancel(context, cancelled)
    }
  }
}
