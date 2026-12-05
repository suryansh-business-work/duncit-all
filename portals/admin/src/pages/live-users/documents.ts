import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  LiveDashboardLink,
  LiveDashboardLinkInfo,
  LiveDashboardPass,
  LiveUsersDashboard,
  MutationCreateLiveDashboardLinkArgs,
  MutationRevokeLiveDashboardLinkArgs,
  MutationUnlockLiveDashboardArgs,
  QueryLiveDashboardLinkInfoArgs,
  QueryLiveUsersDashboardArgs,
  QuerySharedLiveUsersDashboardArgs,
} from '@duncit/gql-types';

export type {
  LiveDashboardLink,
  LiveDashboardLinkInfo,
  LiveLinkAccess,
  LiveLinkState,
  LiveUsersDashboard,
  LiveUsersFilter,
  LiveUsersGrowthPoint,
  LiveUsersLocationOption,
  LiveUsersLocationRow,
  LiveUsersPlatform,
  LiveUsersPlatformRow,
  LiveUsersRange,
} from '@duncit/gql-types';

/** A store's official figure: the number only means something next to its state. */
const STORE_FIGURE = gql`
  fragment LiveStoreFigureFields on StoreDownloadFigure {
    platform
    downloads
    state
    days_requested
    days_reported
    from
    to
  }
`;

/** Everything one board shows, read the same way by the console, the TV and a share link. */
const DASHBOARD = gql`
  ${STORE_FIGURE}
  fragment LiveUsersDashboardFields on LiveUsersDashboard {
    generated_at
    zone
    range
    granularity
    scoped
    window_from
    registrations {
      total
      in_range
      today
      previous
      growth_pct
      unknown_platform
    }
    platforms {
      platform
      total
      in_range
      today
      active_now
    }
    active_now {
      people
      devices
      window_minutes
      visitors_included
    }
    growth {
      at
      new_users
      cumulative
    }
    locations {
      location_id
      city
      state
      country
      lat
      lng
      total
      android
      ios
      mweb
      other
      unknown
      in_range
      growth_pct
      active_now
    }
    downloads {
      range {
        from
        to
        platforms {
          platform
          store {
            ...LiveStoreFigureFields
          }
        }
        countries {
          platform
          key
          value
        }
      }
      today {
        latest_reported {
          ...LiveStoreFigureFields
        }
      }
    }
    options {
      location_id
      country
      state
      city
    }
  }
`;

export const LIVE_USERS_DASHBOARD: TypedDocumentNode<
  { liveUsersDashboard: LiveUsersDashboard },
  QueryLiveUsersDashboardArgs
> = gql`
  ${DASHBOARD}
  query LiveUsersDashboard($filter: LiveUsersFilter) {
    liveUsersDashboard(filter: $filter) {
      ...LiveUsersDashboardFields
    }
  }
`;

export const SHARED_LIVE_USERS_DASHBOARD: TypedDocumentNode<
  { sharedLiveUsersDashboard: LiveUsersDashboard },
  QuerySharedLiveUsersDashboardArgs
> = gql`
  ${DASHBOARD}
  query SharedLiveUsersDashboard($token: String!, $pass: String, $filter: LiveUsersFilter) {
    sharedLiveUsersDashboard(token: $token, pass: $pass, filter: $filter) {
      ...LiveUsersDashboardFields
    }
  }
`;

const LINK = gql`
  fragment LiveDashboardLinkFields on LiveDashboardLink {
    id
    label
    access
    url
    short_url
    state
    expires_at
    created_at
    view_count
    last_viewed_at
    filter {
      range
      country
      state
      location_id
      platform
    }
  }
`;

export const LIVE_DASHBOARD_LINKS: TypedDocumentNode<{ liveDashboardLinks: LiveDashboardLink[] }> = gql`
  ${LINK}
  query LiveDashboardLinks {
    liveDashboardLinks {
      ...LiveDashboardLinkFields
    }
  }
`;

export const CREATE_LIVE_DASHBOARD_LINK: TypedDocumentNode<
  { createLiveDashboardLink: LiveDashboardLink },
  MutationCreateLiveDashboardLinkArgs
> = gql`
  ${LINK}
  mutation CreateLiveDashboardLink($input: LiveDashboardLinkInput!) {
    createLiveDashboardLink(input: $input) {
      ...LiveDashboardLinkFields
    }
  }
`;

export const REVOKE_LIVE_DASHBOARD_LINK: TypedDocumentNode<
  { revokeLiveDashboardLink: LiveDashboardLink },
  MutationRevokeLiveDashboardLinkArgs
> = gql`
  ${LINK}
  mutation RevokeLiveDashboardLink($id: ID!) {
    revokeLiveDashboardLink(id: $id) {
      ...LiveDashboardLinkFields
    }
  }
`;

export const LIVE_DASHBOARD_LINK_INFO: TypedDocumentNode<
  { liveDashboardLinkInfo: LiveDashboardLinkInfo },
  QueryLiveDashboardLinkInfoArgs
> = gql`
  query LiveDashboardLinkInfo($token: String!) {
    liveDashboardLinkInfo(token: $token) {
      access
      label
      state
      expires_at
      filter {
        range
        country
        state
        location_id
        platform
      }
    }
  }
`;

export const UNLOCK_LIVE_DASHBOARD: TypedDocumentNode<
  { unlockLiveDashboard: LiveDashboardPass },
  MutationUnlockLiveDashboardArgs
> = gql`
  mutation UnlockLiveDashboard($token: String!, $password: String!) {
    unlockLiveDashboard(token: $token, password: $password) {
      pass
      expires_at
    }
  }
`;
