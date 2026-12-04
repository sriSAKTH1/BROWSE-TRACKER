import { defineManifest } from '@crxjs/vite-plugin';

export default defineManifest({
  manifest_version: 3,
  name: 'BrowseTrack',
  description: 'A private, local-first browser activity tracker.',
  version: '0.1.0',
  action: {
    default_title: 'BrowseTrack',
    default_popup: 'src/popup/index.html',
    default_icon: 'icons/browsetrack-32.png',
  },
  options_ui: {
    page: 'src/options/index.html',
    open_in_tab: true,
  },
  background: {
    service_worker: 'src/background/service-worker.ts',
    type: 'module',
  },
  permissions: ['tabs', 'windows', 'idle', 'alarms', 'storage', 'notifications'],
  host_permissions: ['<all_urls>'],
  content_security_policy: {
    extension_pages: "script-src 'self'; object-src 'self'; img-src 'self' data: https:",
  },
  icons: {
    16: 'icons/browsetrack-16.png',
    32: 'icons/browsetrack-32.png',
    48: 'icons/browsetrack-48.png',
    128: 'icons/browsetrack-128.png',
  },
});
