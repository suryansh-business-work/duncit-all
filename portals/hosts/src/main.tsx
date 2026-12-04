import { Route } from 'react-router';
import {
  HostEditorPage,
  HostsPage,
  mountDirectoryPortal,
  HOSTS_SPEC,
} from '@duncit/entity-consoles';
import { logs } from '@duncit/logs';
import { EventRequestsPage, StudioOptionFlagsPage } from '@duncit/shell';
import { appConfig } from './config/app-config';
import HostRecordPage from './HostRecordPage';

/**
 * The hosts console.
 *
 * Built against the server's own `hostsTable` and `host(host_doc_id:)` rather
 * than lifted from another portal: admin never had a hosts section. The list,
 * the record, the pods they run and the editor are all here, and every field
 * that moves is appended to the record's change log.
 */
mountDirectoryPortal({
  appConfig,
  spec: HOSTS_SPEC,
  devPort: 2033,
  subdomain: 'hosts',
  logsPortal: logs.portal['hosts'],
  console: {
    listPath: '/hosts',
    nav: [
      { label: 'Hosts', labelKey: 'shell.nav.hosts', to: '/hosts', icon: 'people' },
      { label: 'Event Requests', labelKey: 'shell.nav.eventRequests', to: '/event-requests', icon: 'calendar' },
      // Show or hide each Host Studio option in the Partner app, mWeb and native.
      { label: 'Studio Options', labelKey: 'shell.nav.studioOptions', to: '/studio-options', icon: 'tune' },
    ],
    routes: (authed) => (
      <>
        {/* Static before dynamic so /hosts/new is never read as a host id. */}
        <Route path="/hosts/new" element={authed(<HostEditorPage />)} />
        <Route path="/hosts" element={authed(<HostsPage />)} />
        <Route path="/event-requests" element={authed(<EventRequestsPage targetType="HOST" scope="console" />)} />
        <Route path="/studio-options" element={authed(<StudioOptionFlagsPage studio="HOST" />)} />
        <Route path="/hosts/:hostId" element={authed(<HostRecordPage />)} />
        <Route path="/hosts/:hostId/edit" element={authed(<HostEditorPage />)} />
      </>
    ),
  },
});
