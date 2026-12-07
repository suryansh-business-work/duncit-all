import { registerRootComponent } from 'expo';

import { installGlobalErrorCapture } from '../mobile-app/src/services/global-errors';
import { startVenueAppLogs } from './src/app/logging';
import { VenueApp } from './src/app/VenueApp';

// Logs first, so the earliest error already reaches /logs with this app's context.
startVenueAppLogs();
// Errors no boundary caught and stray promise rejections reach /logs from here on.
installGlobalErrorCapture();

registerRootComponent(VenueApp);
