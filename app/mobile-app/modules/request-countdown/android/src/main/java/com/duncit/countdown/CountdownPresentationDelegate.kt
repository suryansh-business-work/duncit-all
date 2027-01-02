package com.duncit.countdown

import android.content.Context
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.notifications.model.NotificationBehaviorRecord
import expo.modules.notifications.service.delegates.ExpoPresentationDelegate

/** Builds the notification as expo-notifications does, then adds the countdown when it has a deadline. */
class CountdownPresentationDelegate(context: Context) : ExpoPresentationDelegate(context) {
  override suspend fun createNotification(
    notification: Notification,
    notificationBehavior: NotificationBehaviorRecord?
  ): android.app.Notification {
    val standard = super.createNotification(notification, notificationBehavior)
    val countdown = Countdown.from(notification.notificationRequest.content.body) ?: return standard
    return Countdown.present(context, standard, countdown)
  }
}
