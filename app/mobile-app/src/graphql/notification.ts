import { gql } from '@/generated/graphql';

/**
 * The signed-in user's notifications + unread count — RN port of mWeb's
 * MY_NOTIFS. Backs the header bell badge and the full-screen notifications list.
 */
export const MobileNotificationsDocument = gql(`
  query MobileNotifications {
    myNotifications(limit: 30) {
      id
      read_at
      created_at
      notification {
        id
        title
        body
        image_url
        link_url
        action_type
        action_ref_id
        action_status
        action_actor_id
        follow_back_status
        campaign_id
        created_at
      }
    }
    myUnreadNotificationCount
  }
`);

/** Mark a single notification read — mWeb's MARK_READ. */
export const MobileMarkNotificationReadDocument = gql(`
  mutation MobileMarkNotificationRead($id: ID!) {
    markNotificationRead(user_notification_doc_id: $id)
  }
`);

/** Mark every notification read — mWeb's MARK_ALL. */
export const MobileMarkAllNotificationsReadDocument = gql(`
  mutation MobileMarkAllNotificationsRead {
    markAllNotificationsRead
  }
`);

/** Register/rebind this device's Expo push token to the signed-in user (BUG-C). */
export const MobileSaveExpoPushTokenDocument = gql(`
  mutation MobileSaveExpoPushToken($token: String!, $platform: String) {
    saveExpoPushToken(token: $token, platform: $platform)
  }
`);

/** Unbind this device's Expo push token on logout (BUG-C). */
export const MobileDeleteExpoPushTokenDocument = gql(`
  mutation MobileDeleteExpoPushToken($token: String!) {
    deleteExpoPushToken(token: $token)
  }
`);
