# LinkedIn Job Scraper Chrome Extension - Foundation

This is the architectural foundation for a production-grade LinkedIn Job Scraper Google Chrome Extension built using **Manifest Version 3 (MV3)**.

## Project Structure

```
├── manifest.json        # Extension configuration (MV3)
├── background.js       # Service worker (Event router)
├── assets/
│   └── icons/          # Extension icon assets (16x16, 48x48, 128x128)
├── content/
│   └── scraper.js      # Content script injected into LinkedIn pages
├── popup/
│   ├── popup.html      # Popup UI
│   ├── popup.css       # Premium style layout
│   └── popup.js        # UI controller and event handler
└── utils/
    ├── constants.js    # Shared action/state definitions
    ├── helpers.js      # General helpers (delay, string manipulation)
    ├── messaging.js    # Chrome runtime/tab messaging API wrappers
    ├── storage.js      # chrome.storage.local abstraction layer
    └── excel.js        # Document exporting helper (CSV & XML Excel)
```

## Setup & Installation

1. Open Google Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** using the toggle in the top-right corner.
3. Click the **Load unpacked** button in the top-left corner.
4. Browse to and select the project directory (`Extention`).
5. The extension will install and appear in your browser's toolbar.

## Architectural Design

* **ES6 Modules Support**: The background worker and the popup scripts run under modern modular configurations (`"type": "module"`), allowing reuse of utilities inside `/utils` without bundlers.
* **Resource-Friendly Lifecycle**: Follows Manifest V3 service worker lifecycle guidelines. It stays idle until awakened by messaging events.
* **Abstraction Layers**: Native Chrome storage, downloads, and message-routing utilities are wrapped inside the `/utils` module layer, facilitating simple extension scaling as scrapers are built.
