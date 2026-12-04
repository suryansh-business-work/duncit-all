import { registerRootComponent } from 'expo';

import App from './App';
import { defineBackgroundSync } from './src/services/background-sync';
import { installGlobalErrorCapture } from './src/services/global-errors';

// Errors no boundary caught (fatal or not) and stray promise rejections reach
// /logs from here on, whatever the clickstream notice says.
installGlobalErrorCapture();

// The background call sync must be defined at module scope, before the app
// renders, so Android can run it when the app is closed.
defineBackgroundSync();

registerRootComponent(App);
