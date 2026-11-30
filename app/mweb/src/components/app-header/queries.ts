import { gql } from '@apollo/client';

/**
 * The header's public half: branding, the vibe tabs and the city list. Every
 * field is on the server's Redis whitelist, so it answers from cache — which it
 * never could while `me` rode in the same document (a response is cached only
 * when EVERY top-level field is whitelisted), so each boot paid a dozen
 * database reads for data that is the same for everyone.
 */
export const HEADER_STATIC = gql`
  query AppHeaderStatic {
    branding {
      app_name
      logo_url
      mweb_logo_url
      primary_color
      home_all_vibe_icon_url
      home_all_vibe_icon_layout {
        position
        width
        height
      }
      home_show_all_vibe_categories
      home_vibe_heading
      home_vibe_subheading
      home_header_tagline
    }
    superCategories: categories(filter: { level: SUPER }) {
      id
      name
      slug
      icon
      description
    }
    locations {
      id
      location_id
      location_name
      location_image
      city
      state
      state_code
      country
      country_code
      location_pincode
      active_club_count
      is_launched
      subscriber_count
      launch_target
      whatsapp_group_url
      location_zones {
        zone_name
        pincode
        active_club_count
      }
    }
    activePodLocationIds
  }
`;

export const MY_NOTIFS = gql`
  query MyNotifications {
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
`;

export const MARK_READ = gql`
  mutation MarkRead($id: ID!) {
    markNotificationRead(user_notification_doc_id: $id)
  }
`;

export const MARK_ALL = gql`
  mutation MarkAllRead {
    markAllNotificationsRead
  }
`;

/** Persist the user's selected header city AND area so they stick across
 * sessions — the saved area is also where nearby Pod Request searches find hosts. */
export const SET_MY_SELECTED_LOCATION = gql`
  mutation SetMySelectedLocation($locationId: ID, $zoneName: String) {
    setMySelectedLocation(location_id: $locationId, zone_name: $zoneName) {
      user_id
      selected_location_id
    }
  }
`;

/** Dispatched on `window` when the header logo is tapped while already on Home,
 * so the home feed can re-fetch (a logo tap should refresh, not no-op). */
export const HOME_REFRESH_EVENT = 'duncit:home-refresh';

/** Dispatched on `window` to open the header's location picker from elsewhere
 * (e.g. the Clubs page "change your location" link). */
export const OPEN_LOCATION_PICKER_EVENT = 'duncit:open-location-picker';

/** Dispatched on `window` to make a specific city + area the header's
 * selection without opening the picker — the "Switch to Bengaluru" button on
 * a pod, club or venue reached from a link into another city. The header
 * applies AND persists it, exactly as a pick in the dialog would. */
export const APPLY_LOCATION_EVENT = 'duncit:apply-location';

export interface ApplyLocationDetail {
  locationId: string;
  zoneName: string;
}

export const formatRelative = (iso: string) => {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  return `${d}d`;
};
