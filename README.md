# BrowseTrack

<p align="center">
  <img src="./public/browsetrack-icon.png" alt="BrowseTrack logo" width="128">
</p>

BrowseTrack is a privacy-first Chrome extension that measures browser activity locally. It tracks active web-domain sessions, ignores idle time, and shows an overview dashboard and compact popup without transmitting browsing data to a server.

## Current implementation

- Manifest V3 extension with popup, dashboard, and background service worker
- Timestamp-based active-tab, focus, navigation, and idle tracking
- Session recovery state persisted through service-worker restarts
- Local IndexedDB stores for websites, sessions, activity logs, categories, goals, and settings
- Light and dark productivity dashboard backed by real local data
- Website names and favicons throughout the popup and dashboard, with a local monogram fallback
- Quick pause/resume control from the extension popup

## Local development

```bash
npm install
npm run typecheck
npm test
npm run build
```

Load the generated `dist` directory from **Chrome → Extensions → Developer mode → Load unpacked**.

## Privacy model

BrowseTrack stores domain-level activity locally. It does not record page content, form data, passwords, screenshots, or send tracking data to external servers.

## Next work

The next feature slices are the Websites and Timeline pages, category assignment, goals and notifications, reports/import-export, then end-to-end Chrome testing.
