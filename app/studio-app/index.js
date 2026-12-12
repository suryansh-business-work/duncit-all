import { registerRootComponent } from 'expo';

import { installGlobalErrorCapture } from '../mobile-app/src/services/global-errors';
import { startStudioAppLogs } from './src/app/logging';
import { StudioApp } from './src/app/StudioApp';

// Logs first, so the earliest error already reaches /logs with this app's context.
startStudioAppLogs();
// Errors no boundary caught and stray promise rejections reach /logs from here on.
installGlobalErrorCapture();

registerRootComponent(StudioApp);
