import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.focushero.app',
  appName: 'FocusHero',
  webDir: 'dist',
  backgroundColor: '#141114',
  android: {
    backgroundColor: '#141114',
    allowMixedContent: false,
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'css',
      style: 'DARK',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_focushero',
      iconColor: '#E88C7D',
    },
  },
};

export default config;
