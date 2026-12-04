import { registerRootComponent } from 'expo';

import App from './App';
import { installGlobalErrorCapture } from './src/services/global-errors';

// Errors no boundary caught (fatal or not) and stray promise rejections reach
// /logs from here on, whatever the clickstream notice says.
installGlobalErrorCapture();

// Entry point for the standalone React Navigation app (replaces expo-router/entry).
registerRootComponent(App);
