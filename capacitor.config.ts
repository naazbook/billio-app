import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.billio.app',
  appName: 'Billio',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    Camera: {
      permissions: ['camera', 'photos'],
    },
    CapacitorUpdater: {
      autoUpdate: false,
      statsUrl: '',
    },
  },
  android: {
    backgroundColor: '#09090B',
    allowMixedContent: false,
  },
};

export default config;
