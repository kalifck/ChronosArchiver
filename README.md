# ⏳ ChronosArchiver — Unlimited Local Chrome History, Search & Analytics (Beyond 90 Days)

> **Save Your Chrome Browsing History Forever — 100% Offline, Zero-Cloud IndexedDB Vault, Instant Operator Search, Session Analytics & CSV/JSON Backup**

**ChronosArchiver** is a fast, open-source, **100% local-first** Google Chrome Extension (Manifest V3) that **prevents Chrome from auto-deleting your browsing history after 90 days (3 months)**. Every page visit is archived permanently on your own device inside an uncapped local IndexedDB vault—with **zero external servers, zero accounts, zero cloud sync, and zero telemetry**—paired with a 60FPS virtualized search chronicle, hourly heatmaps, privacy-safe cognitive flow analytics, and one-click CSV/JSON exports.

---

## 🚀 What's New in Version 2.0.0

* **🧠 Privacy-Safe Dual-Lens 2D Mind Observatory (`⚡ Thought Loom` + `🌊 Focus Horizon`)**: Replaces decorative 3D geometry (`-600 KB` bundle reduction) with two event-driven (`0%` idle CPU), **100% domain-free** 2D HiDPI cognitive lenses anchored above the **Sprint-Dip Refractory Wave**—never exposing personal URLs, domain names, or search queries on screen or in shareable exports:
  * **⚡ Thought Loom (`Entry Spark → Cognitive Hub → Session Fate`)**: Interactive 3-stage Alluvial/Sankey loom mapping how browsing sessions begin (`🔍 Search`, `💬 Social/Forum`, `⚡ Direct/Local Tool`) and whether they end in **`🔥 Deep Focus Chains`**, **`🎯 Surgical Lookups`**, or **`🍿 Tangential Drift`**.
  * **🌊 Focus Horizon (Multi-Month Cognitive Balance Stream)**: Centered 6-category smooth streamgraph across `30D | 90D | 6M | All` with a luminous **Focus Purity Crest** and the gold **`🏛️ 90D Rescued`** horizon marker.
* **⏱️ Engaged Focus Time vs. Raw Visits (`⏱️ Focus Time` | `🖱️ Visits`) & AI-Era Workflow Rules**: Weights categories and Focus Purity by real inter-visit session dwell time (capped fairly at `10m/tab`) so rapid shopping/feed click-spam doesn't drown out deep reading, docs, external AI/IDE surgical lookups, or `localhost` / `127.0.0.1` lab servers—paired with built-in AI/CAD/Hardware-Sourcing detection and **1-Click Opt-In Workflow Packs** in `🎯 Rules`.
* **⚡ Zero-String Rollup Engine & Lazy Tab Hydration (`180,000+` Visits Ready)**: Instant `< 35ms` interactive Chronicle boot, zero-string pre-midnight daily/session rollups (`< 5ms` warm reloads), and progressive `5,000`-row grouping windows.
* **🧵 3-Mode Browsing Chronicle (`📄 Stream` | `🧵 Sessions` | `🔗 Unique Pages`)**: Switch seamlessly on a flat fixed-`72px` $O(1)$ 60FPS virtual tape between the raw chronological stream, collapsible **Rabbit-Hole Session Chapters** (`≤ 25m` idle gap with Focus % & Root Spark), and deduplicated **Unique Pages** (`×N visits` & `First → Last` date span).
* **🏛️ `>90D Rescued Vault` Moat & Multi-Month Horizons (`6M | 1Y | All`)**: Live header counter and 1-click filter for every historical visit saved past Chrome's 90-day deletion cliff, plus `6M`, `1Y`, and `All-Time` rolling toggles across **When (Heatmap)**, **Trends** (auto-bucketed weekly past 90D), **Who (Domains)**, and **Mind**.
* **⚡ Inline Power Search Compiler (`/`, `Ctrl+K`) & Truncation-Proof Multi-Word Index**: Supports `site:github.com`, `cat:tech`, `is:vault`, `is:search`, `"exact phrase"`, `-exclude`, `after:YYYY-MM-DD`, and `before:YYYY-MM-DD` with entity-safe `<mark>` highlighting and multi-word `*keywords` index set intersection that never truncates recent months past 30,000 matches.
* **🛡️ Idempotent Ingestion, Title Upgrade & $O(N)$ Streaming Backups**: 15s exact-URL SPA burst cooldown, automatic 5s `"Untitled Page"` title resolution, duplicate-proof `[url+timestamp]` imports/re-syncs, and low-RAM keyset-streamed JSON database exports.
* **🎞️ 2D Weekly Mind GIF & PNG Studio**: Export a seamless 32-frame animated pulse `.gif` or instant clipboard `.png` of your active 2D Mind Observatory lens and weekly focus telemetry—100% offline with zero new Chrome permissions.

---

## 🌟 Core Features

* **🔒 100% Local & Private First**: All indexing and storage occurs entirely on your device using IndexedDB. Zero external network calls, zero tracking, zero data collections.
* **🧠 Privacy-Safe Mind Observatory**: Real-time 2D `⚡ Thought Loom` and `🌊 Focus Horizon` visualizations that reveal your deep-work mechanics and multi-month cognitive balance without ever displaying visited domain lists on the overview canvas.
* **🏷️ Multi-Signal Categorizer, 125+ Edu-YouTube Creators & 1-Click Workflow Packs**: Automatically routes 125+ science, math, engineering, maker & history creators (`Veritasium`, `Vsauce`, `Kurzgesagt`, `3Blue1Brown`, `Steve Mould`, `NileRed`, `Practical Engineering`, `Technology Connections`, `LEMMiNO`, `CNC Kitchen`, etc.) and science-explainer titles to **`Tech & Learning`** (displaying a crisp `● Learning` row badge), alongside `localhost`/`127.0.0.1` dev servers, AI platforms, and R&D hardware sourcing on marketplaces—plus transparent 1-click user override rules.
* **🌊 Cognitive Rhythm & Sprint-Dip Meter**: Mathematical refractory model explaining browsing momentum and focus waves—detecting when you are in a **Hyperfocus Sprint** vs. a **Recovery Dip** phase.
* **📂 Uncapped Persistent Storage**: Holds 500,000+ visit records seamlessly by utilizing Dexie's index-only cursor scans to perform statistics and search queries without loading bulk rows into RAM.
* **⚡ 60FPS DOM Virtual Scroll**: Custom-engineered virtualized list chronicle that renders only 20–30 DOM rows in the viewport, pulling records by primary key dynamically during scrolls to prevent browser lag.
* **📅 Interactive "When" Heatmap**: A custom HTML/CSS Grid (7 days × 24 hours) showing hourly density. Click any cell to instantly filter your entire history to visits that occurred during that specific hour and weekday.
* **🔍 "What" Multi-Word Keyword Search with Rolling Windows**: Uses a dynamic multi-entry prefix index (`*keywords`) with quick time-range toggles (**30D | 90D | 1Y | All Time**) to pinpoint evolving search interests over time.
* **📈 Stacked Interest Trends (14D | 30D | 90D)**: Interactive line chart displaying topic interest spikes (*Tech & Learning, Entertainment, Forums, Shopping, and Search Engines*) over customizable rolling timelines.
* **🍩 Domain & Subpath Drill-Down**: Interactive doughnut chart showing top domains. Click a slice to filter, revealing an active drill-down pane that parses and ranks the top subdirectories you browse (e.g., specific subreddits or GitHub repositories).
* **📤 Instant JSON & CSV Migrations**: Export your custom query segments to a CSV instantly via Chrome's native downloads API, or drag-and-drop chunked JSON backups to move your database to a new system.
* **🇲🇦 Built with Antigravity in Morocco**: Engineered with **⚡ Google Antigravity**, featuring a warm greeting and an animated **"Confetti & Emoji Spawner"** easter egg when copying support addresses!

---

## 🛠️ Technology Stack

1. **Database Layer**: [Dexie.js](https://dexie.org/) — a highly optimized, promise-based wrapper around IndexedDB.
2. **Visualizations**: [Chart.js](https://www.chartjs.org/) — local, responsive vector canvas drawing.
3. **CSV Ingestion Engine**: [PapaParse](https://www.papaparse.com/) — multi-threaded stream parsing offloaded to a dedicated Web Worker (`import-worker.js`) to prevent main-thread UI blockage.
4. **Front-End Styling**: Vanilla CSS — modern glassmorphism, responsive flex grids, linear gradients, and scale-fade entry animations.

---

## 📂 File Architecture

```bash
├── manifest.json         # Extension Manifest V3 metadata and permissions config (v2.0.0)
├── background.js         # Debounced worker with 15s burst cooldown & 5s title resolution
├── db.js                 # Database schema (Dexie v3), idempotent [url+timestamp] dedupe & indexer
├── import-worker.js      # Multi-threaded streaming Web Worker for CSV parser
├── dashboard.html        # Main dashboard interface, 3-mode Chronicle & top-layer studios
├── dashboard.css         # Styling system, fixed-72px virtual tape & responsive glass layouts
├── dashboard.js          # Privacy-safe 2D Mind Observatory (Loom + Horizon), dwell rollup & virtual tape
├── options.html          # Settings, O(N) streaming backup migration panel & Moroccan support card
├── options.css           # Option styles, drag-and-drop drop zones, custom success indicators
├── options.js            # Keyset streaming JSON backup engine, restore & interactive copy burst
├── LICENSE               # Permissive open-source MIT License
├── README.md             # Repository documentation
├── icons/                # High-fidelity transparent suite
│   ├── icon16.png        # 16x16 pixels
│   ├── icon48.png        # 48x48 pixels
│   ├── icon128.png       # 128x128 pixels
│   └── Designer (24).png # Original transparent master logo
└── vendor/               # Local library bundles (100% offline, CSP-compliant, zero remote CDNs)
    ├── dexie.min.js
    ├── chart.umd.js
    ├── gif-encoder.js
    └── papaparse.min.js
```

---

## 🚀 Installation & Local Development

To run **ChronosArchiver** locally as an unpacked extension:

1. Clone or download this repository to your local system:
   ```bash
   git clone https://github.com/kalifck/ChronosArchiver.git
   ```
2. Open Google Chrome (or Brave, Edge, Arc, Vivaldi, or any Chromium browser) and navigate to **`chrome://extensions/`**.
3. Toggle the **Developer mode** switch in the top-right corner.
4. Click **Load unpacked** in the top-left.
5. Select the `ChronosArchiver` repository folder.
6. The extension is now active! Click the extension pin in your toolbar to launch your local history vault dashboard.

---

## 📊 Why ChronosArchiver? (Comparison vs. Native Chrome History)

| Capability | Native Chrome (`chrome://history`) | Cloud History Trackers | **ChronosArchiver (v2.0)** |
| :--- | :--- | :--- | :--- |
| **History Retention Limit** | ❌ Auto-deleted after **90 days** | Varies (paid tiers) | ✅ **Unlimited / Forever** (`>90D Rescued Vault`) |
| **Privacy & Data Storage** | Google Account Sync | ❌ Remote cloud servers | ✅ **100% Offline Local IndexedDB** (Zero network calls) |
| **Large Vault Performance** | Lags on multi-week scroll | Web dashboard latency | ✅ **60FPS O(1) Virtual Scroll** (`180,000–500,000+` visits) |
| **Advanced Search Operators** | Basic text match only | Basic tags | ✅ `site:`, `cat:`, `"exact"`, `-exclude`, `is:vault`, `is:search`, `after:`, `before:` |
| **Session & Unique Grouping** | Flat list only | Paid analytics | ✅ **3 Modes**: `📄 Stream`, `🧵 Rabbit-Hole Sessions`, `🔗 Unique Pages` |
| **Visual Time & Focus Analytics** | ❌ None | Basic domain pie chart | ✅ **7×24 Heatmap**, **Thought Loom**, **Focus Horizon**, **Engaged Focus Time** |
| **Full History Export & Backup** | ❌ Requires Google Takeout | Often locked | ✅ **Instant CSV Export** (UTF-8 BOM) & **Streaming JSON Backup/Restore** |
| **Manifest V3 & Permissions** | Built-in | Heavy host permissions | ✅ **Strict MV3** (`history`, `unlimitedStorage`, `downloads` only) |

---

## ❓ Frequently Asked Questions (FAQ)

### How do I keep Chrome history forever past the 90-day limit?
Google Chrome automatically purges local `chrome://history` entries older than 90 days. **ChronosArchiver** listens to `chrome.history.onVisited` in real time (and backfills your existing 90 days on install), writing every visit into an independent local IndexedDB database (`LocalHistoryDB`) protected by Chrome's `unlimitedStorage` permission so your history is **never auto-deleted**.

### Is ChronosArchiver 100% offline and private?
Yes. ChronosArchiver makes **zero external HTTP requests**—not even to external font CDNs. All vendor libraries (`Dexie.js`, `Chart.js`, `PapaParse`, and the GIF encoder) are bundled locally inside `vendor/`, and your browsing history never leaves your computer.

### How can I export my entire Chrome history to CSV or JSON?
Open the ChronosArchiver dashboard to export any filtered search, domain, category, or date range directly to **Excel-ready CSV (`UTF-8 BOM`)**, or open **Settings (`options.html`)** to stream a full **JSON backup** of 200,000+ visits that can be restored via drag-and-drop on a new machine (or imported from Google Takeout / CSV).

### Does it work on Brave, Microsoft Edge, Arc, and Vivaldi?
Yes—ChronosArchiver uses standard Chromium Manifest V3 APIs (`history`, `unlimitedStorage`, `downloads`) and runs seamlessly across Chrome, Brave, Edge, Arc, Opera, and Vivaldi.

---

## ☕ Support the Project

ChronosArchiver is free and open-source. If thispersistent offline vault has saved your digital browsing footprint and helped you explore your memory, feel free to support the developer!

* 💎 **Ethereum (ETH) Address**: `0xA3f17d559900FEA12C18C184C2483E53626FED62`
* 🌐 **ENS Domain**: `charif.eth`

*Built with 💻, ⚡ Google Antigravity, ☕, and love in **Morocco 🇲🇦 Salam!***

---

## 📄 License

Distributed under the permissive MIT License. See [LICENSE](LICENSE) for details.
