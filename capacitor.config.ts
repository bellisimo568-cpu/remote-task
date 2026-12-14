
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.remotetask.app',
  appName: 'Taskwatch',
  webDir: 'www',
  server: {
    url: 'https://remote-task-pro.base44.app/',
    cleartext: false
  }
};

export default config;
