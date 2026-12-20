/**
 * dashboard.js
 * Main dashboard logic. Implements high-performance IndexedDB queries,
 * Chart.js rendering, interactive chart filtering, custom DOM Virtual Scrolling,
 * and filtered data exporting.
 */

document.addEventListener('DOMContentLoaded', async () => {
    // UI Elements
    const searchInput = document.getElementById('search-input');
    const btnClearSearch = document.getElementById('btn-clear-search');
    const sortSelect = document.getElementById('sort-select');
    const filterStartDate = document.getElementById('filter-start-date');
    const filterEndDate = document.getElementById('filter-end-date');
    const btnResetFilters = document.getElementById('btn-reset-filters');
    const btnExportFiltered = document.getElementById('btn-export-filtered');
    const chipsContainer = document.getElementById('chips-container');
    const chipsList = document.getElementById('chips-list');
    
    // Stats Elements
    const statTotalVisits = document.getElementById('stat-total-visits');
    const statUniqueDomains = document.getElementById('stat-unique-domains');
    const statDailyAvg = document.getElementById('stat-daily-avg');
    const statRescuedVisits = document.getElementById('stat-rescued-visits');
    const statRescuedCard = document.getElementById('stat-rescued-card');
    const btnToggleRescued = document.getElementById('btn-toggle-rescued');
    const searchKbdHint = document.getElementById('search-kbd-hint');

    // Virtual Scroll Elements
    const vsViewport = document.getElementById('virtual-scroll-viewport');
    const vsSpacer = document.getElementById('virtual-scroll-spacer');
    const vsContent = document.getElementById('virtual-scroll-content');
    const emptyState = document.getElementById('history-empty-state');

    // Chart Canvas Elements
    const canvasDomains = document.getElementById('chart-top-domains');
    const canvasTrends = document.getElementById('chart-visits-trend');
    const placeholderDomains = document.getElementById('domain-chart-placeholder');
    const placeholderTrends = document.getElementById('trend-chart-placeholder');
    
    // New Advanced Selectors
    const canvasKeywords = document.getElementById('chart-top-keywords');
    const placeholderKeywords = document.getElementById('keywords-chart-placeholder');
    const heatmapGridContainer = document.getElementById('heatmap-grid-container');
    
    const drilldownPanel = document.getElementById('drilldown-panel');
    const drilldownDomainLabel = document.getElementById('drilldown-domain-label');
    const btnCloseDrilldown = document.getElementById('btn-close-drilldown');
    const drilldownPillsList = document.getElementById('drilldown-pills-list');
    
    const insightPeakTime = document.getElementById('insight-peak-time');
    const insightActiveDay = document.getElementById('insight-active-day');
    const insightSearchVelocity = document.getElementById('insight-search-velocity');
    const insightFocusCategory = document.getElementById('insight-focus-category');
    const insightRescuedShare = document.getElementById('insight-rescued-share');

    // Diagnostic Elements
    const diagnosticBanner = document.getElementById('diagnostic-banner');
    const diagnosticText = document.getElementById('diagnostic-text');

    // State Variables
    let activeDomainFilter = null;
    let activeCategoryFilter = null;
    let activeBundleFilter = null;  // Legacy / sub-topic filter descriptor
    let activeHorizonFilter = null; // { id, label, category, startTs, endTs } from 🌊 Focus Horizon
    let activeLoomFilter = null;    // { id, label, spark, hub, fate } from ⚡ Causal Thought Loom
    let activeRescuedFilter = false; // Isolates visits > 90 days old rescued from Chrome auto-deletion
    let startDateFilter = null;
    let endDateFilter = null;
    let sortOrder = 'desc'; // 'desc' (newest) or 'asc' (oldest)
    let chronicleViewMode = 'stream'; // 'stream' | 'sessions' | 'unique'
    const expandedSessionIds = new Set();
    let currentSessionGroups = [];
    let currentUniqueGroups = [];
    let activeHighlightTerms = [];

    // Progressive hydration caps for instant 175k+ vault responsiveness
    const DEFAULT_UNFILTERED_GROUP_CAP = 5000;
    const FILTERED_HYDRATE_CAP = 18000;
    let unfilteredGroupHydrateCap = DEFAULT_UNFILTERED_GROUP_CAP;
    let isChronicleGroupTruncated = false;
    
    // Interactive Heatmap Filters
    let activeDayOfWeekFilter = null; // 0-6 (Mon-Sun) or null
    let activeHourOfDayFilter = null; // 0-23 or null

    // Cached lightweight metrics for zero-deserialization insights & lazy tab hydration
    let lastComputedHeatmap = null;
    let lastDomainCounts = null;
    let domainScanPromise = null;
    let lastRhythmCategorySums = null;
    let lastRhythmCategoryDwellSec = null;
    let rescuedVisitsCount = 0;
    let cachedTotalVisitsCount = 0;
    let renderTicket = 0; // Guard against out-of-order async render frames

    let activeAnalyticsTab = 'tab-heatmap';
    const tabDirty = {
        'tab-heatmap': true,
        'tab-keywords': true,
        'tab-trends': true,
        'tab-mind': true,
        'tab-domains': true,
        'tab-insights': true
    };

    // Time-window state for dynamic rolling queries (unlocked across multi-month horizons!)
    let heatmapTimeRange = 90;     // 90, 180, 365, 'all'
    let keywordsTimeRange = 30;    // 30, 90, 365, 'all'
    let trendsTimeRange = 14;      // 14, 30, 90, 180, 365, 'all'
    let domainsTimeRange = 'all';  // 30, 90, 180, 365, 'all'
    let rhythmWindowDays = 30;     // 14, 30, 60, 90 local-midnight calibration window

    // User Custom Category Override Rules (persisted in db.meta)
    let customCategoryRules = [];
    const domainCatCache = new Map();
    let hasContentScopedCustomRules = false;

    // Dual-Lens Privacy-Safe 2D Mind Observatory State (0% Idle CPU, Zero Raw Domains Exposed)
    let isMindTabActive = false;
    let mindLensMode = 'loom';     // 'loom' (⚡ Thought Loom — Default) | 'horizon' (🌊 Focus Horizon)
    let mindMetricMode = 'dwell';  // 'dwell' (⏱️ Engaged Focus Time — Default) | 'hits' (🖱️ Raw Visits)
    let mindTimeRange = 90;        // 30, 90, 180, 'all'
    let isMindExpanded = false;
    let focusedMindCategory = null;
    let mindscapeAnimFrameId = null;

    // Chart.js instances
    let chartDomains = null;
    let chartTrends = null;
    let chartKeywords = null;

    // High-performance fixed-72px O(1) virtual tape state
    let matchedIds = [];   // Active numeric primary keys (used by CSV export & stream mode)
    let virtualRows = [];  // Flat 72px virtual tape entries across Stream, Sessions & Unique Pages
    const ITEM_HEIGHT = 72; // Mandatory fixed height in CSS (var(--virtual-item-height))
    const MAX_SPACER_PX = 16000000; // Safe scroll-height ceiling below Chromium's 33.5M px DOM cap
    const SESSION_GAP_MS = 25 * 60 * 1000; // 25-minute idle gap defines a Rabbit-Hole Session chapter
    const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;
    const DEFAULT_VIEWPORT_HEIGHT = 520;
    const BUFFER_COUNT = 5; // buffer items above and below visible window to prevent white flashing

    // ----------------------------------------------------
    // INITIALIZATION, DIAGNOSTICS & DYNAMIC STATISTICS
    // ----------------------------------------------------

    function showDiagnostic(type, msg) {
        if (!diagnosticBanner || !diagnosticText) return;
        diagnosticBanner.className = `diagnostic-banner ${type}`;
        diagnosticBanner.classList.remove('hidden');
        diagnosticText.textContent = msg;
    }

    async function initDashboard() {
        console.log('[ChronosDashboard] Initializing dashboard...');
        showDiagnostic('success', 'Checking Database Connection...');
        
        try {
            await db.open();
            const count = await db.visits.count();
            cachedTotalVisitsCount = count;
            showDiagnostic('success', `Vault Connected. Local database contains ${count.toLocaleString()} browsing records.`);
            if (count === 0) {
                showDiagnostic('success', 'Vault Connected (Empty). Ingesting past 3 months of Chrome history in the background...');
            }
        } catch (e) {
            console.error('[ChronosDashboard] Diagnostics error:', e);
            showDiagnostic('error', `IndexedDB Connection Failed: ${e.message}. Please click the circular Reload button in chrome://extensions.`);
            document.getElementById('record-count-label').textContent = 'Error: DB offline';
            return;
        }

        try {
            // 1. Load custom rules & bind interactive controls IMMEDIATELY (zero DB scan blocking!)
            await loadCustomCategoryRules();
            initCognitiveMindscape();
            setupEventListeners();

            // 2. Hydrate visible Browsing Chronicle, fast index stats & visible active tab (When / Heatmap) in parallel
            await Promise.all([
                runFilterAndQuery(),
                updateSummaryStats(),
                ensureAnalyticsTabHydrated(activeAnalyticsTab)
            ]);

            // 3. Warm shared pre-midnight rollup & domain counts quietly in background idle time
            setTimeout(() => {
                ensureAllDomainCounts().catch(() => {});
                refreshMindObservatory(false).catch(() => {});
            }, 60);
        } catch (e) {
            console.error('[ChronosDashboard] Initialization error:', e);
            showDiagnostic('error', `Dashboard Render Failure: ${e.message}`);
        }
    }

    /**
     * Single-pass index-only domain counter shared by Header Unique Domains & Top Domains Doughnut.
     * Eliminates duplicate 178,000-key index walks!
     */
    async function ensureAllDomainCounts(force = false) {
        if (lastDomainCounts && !force) return lastDomainCounts;
        if (domainScanPromise && !force) return domainScanPromise;

        domainScanPromise = (async () => {
            const domainCounts = {};
            let uniqueCount = 0;
            await db.visits.orderBy('domain').eachKey(domain => {
                if (domain && domain !== 'unknown') {
                    if (domainCounts[domain] === undefined) {
                        domainCounts[domain] = 1;
                        uniqueCount++;
                    } else {
                        domainCounts[domain]++;
                    }
                }
            });
            lastDomainCounts = domainCounts;
            if (statUniqueDomains) {
                statUniqueDomains.textContent = uniqueCount.toLocaleString();
            }
            domainScanPromise = null;
            return domainCounts;
        })();

        return domainScanPromise;
    }

    /**
     * Queries summary statistics using fast O(1)/O(log N) index counts without deserializing full rows.
     */
    async function updateSummaryStats() {
        try {
            const totalVisits = await db.visits.count();
            cachedTotalVisitsCount = totalVisits;
            statTotalVisits.textContent = totalVisits.toLocaleString();

            if (totalVisits === 0) {
                statUniqueDomains.textContent = '0';
                statDailyAvg.textContent = '0';
                if (statRescuedVisits) statRescuedVisits.textContent = '0';
                rescuedVisitsCount = 0;
                return;
            }

            // Rescued Beyond 90 Days count + oldest/newest bounds in parallel (< 5ms)
            const cutoff90d = Date.now() - NINETY_DAYS_MS;
            const [rescuedCount, oldestRecord, newestRecord] = await Promise.all([
                db.visits.where('timestamp').belowOrEqual(cutoff90d).count(),
                db.visits.orderBy('timestamp').limit(1).toArray(),
                db.visits.orderBy('timestamp').reverse().limit(1).toArray()
            ]);

            rescuedVisitsCount = rescuedCount;
            if (statRescuedVisits) {
                statRescuedVisits.textContent = rescuedCount.toLocaleString();
            }

            if (oldestRecord.length > 0 && newestRecord.length > 0) {
                const spanMs = newestRecord[0].timestamp - oldestRecord[0].timestamp;
                const spanDays = Math.max(1, Math.ceil(spanMs / (1000 * 60 * 60 * 24)));
                const avg = Math.round(totalVisits / spanDays);
                statDailyAvg.textContent = avg.toLocaleString();
            } else {
                statDailyAvg.textContent = totalVisits.toLocaleString();
            }

            // Kick off single-pass domain index count without blocking Chronicle paint on 178k+ vaults
            if (totalVisits <= 25000) {
                await ensureAllDomainCounts();
            } else {
                if (!lastDomainCounts && statUniqueDomains.textContent === '-') {
                    statUniqueDomains.textContent = '…';
                }
                ensureAllDomainCounts().catch(() => {});
            }

        } catch (e) {
            console.error('[ChronosDashboard] Error loading summary statistics:', e);
        }
    }

    // ----------------------------------------------------
    // LAZY TAB HYDRATION & SHARED ROLLUP ANALYTICS
    // ----------------------------------------------------

    function markAnalyticsTabsDirty(tabs = null) {
        const list = tabs || Object.keys(tabDirty);
        for (const t of list) {
            if (t in tabDirty) tabDirty[t] = true;
        }
    }

    async function ensureAnalyticsTabHydrated(tabId) {
        if (!tabId) return;
        const total = cachedTotalVisitsCount || await db.visits.count();
        cachedTotalVisitsCount = total;

        if (total === 0) {
            placeholderDomains?.classList.remove('hidden');
            placeholderTrends?.classList.remove('hidden');
            placeholderKeywords?.classList.remove('hidden');
            return;
        }

        if (!tabDirty[tabId]) return;
        tabDirty[tabId] = false;

        try {
            if (tabId === 'tab-heatmap') {
                await renderHeatmap(heatmapTimeRange);
            } else if (tabId === 'tab-domains') {
                placeholderDomains?.classList.add('hidden');
                await renderTopDomainsChart(domainsTimeRange);
            } else if (tabId === 'tab-trends') {
                placeholderTrends?.classList.add('hidden');
                await renderTrendsChart(trendsTimeRange);
            } else if (tabId === 'tab-mind') {
                await refreshMindObservatory(false);
                await analyzeCognitiveRhythm(rhythmWindowDays);
                drawMindObservatoryCanvas();
                renderRhythmWaveCanvas();
            } else if (tabId === 'tab-keywords') {
                placeholderKeywords?.classList.add('hidden');
                await renderKeywordsChart(keywordsTimeRange);
            } else if (tabId === 'tab-insights') {
                if (!lastComputedHeatmap) await renderHeatmap(heatmapTimeRange);
                if (!observatoryData) await refreshMindObservatory(false);
                if (!lastRhythmCategorySums) await analyzeCognitiveRhythm(rhythmWindowDays);
                await updateInsights();
            }
        } catch (e) {
            tabDirty[tabId] = true;
            console.error(`[ChronosDashboard] Error hydrating ${tabId}:`, e);
        }
    }

    async function updateCharts() {
        markAnalyticsTabsDirty();
        await ensureAnalyticsTabHydrated(activeAnalyticsTab);
    }

    /**
     * Extracts top domains over rolling timeframes (30D, 90D, 6M, 1Y, or All-Time).
     */
    async function renderTopDomainsChart(days = domainsTimeRange) {
        let domainCounts = {};

        if (days === 'all') {
            domainCounts = await ensureAllDomainCounts();
        } else {
            const since = Date.now() - (Number(days) * 24 * 60 * 60 * 1000);
            await db.visits.where('timestamp').above(since).each(item => {
                if (item && item.domain && item.domain !== 'unknown') {
                    domainCounts[item.domain] = (domainCounts[item.domain] || 0) + 1;
                }
            });
            if (!lastDomainCounts) lastDomainCounts = domainCounts;
        }

        // Sort domains by visit count
        const sortedDomains = Object.entries(domainCounts)
            .sort((a, b) => b[1] - a[1]);

        if (sortedDomains.length === 0) {
            placeholderDomains.classList.remove('hidden');
            if (chartDomains) chartDomains.destroy();
            return;
        }
        placeholderDomains.classList.add('hidden');

        // Group into top 8 and label the rest as "Other"
        const topCount = Math.min(8, sortedDomains.length);
        const labels = [];
        const data = [];
        let otherSum = 0;

        for (let i = 0; i < sortedDomains.length; i++) {
            if (i < topCount) {
                labels.push(sortedDomains[i][0]);
                data.push(sortedDomains[i][1]);
            } else {
                otherSum += sortedDomains[i][1];
            }
        }

        if (otherSum > 0) {
            labels.push('Other Domains');
            data.push(otherSum);
        }

        // Destroy previous chart if it exists
        if (chartDomains) {
            chartDomains.destroy();
        }

        // Render Doughnut Chart
        chartDomains = new Chart(canvasDomains, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: data,
                    backgroundColor: [
                        '#818CF8', '#A78BFA', '#34D399', '#60A5FA', 
                        '#F472B6', '#FB7185', '#F59E0B', '#10B981', '#4B5563'
                    ],
                    borderWidth: 1,
                    borderColor: 'rgba(17, 24, 39, 0.8)'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'right',
                        labels: {
                            color: '#F9FAFB',
                            font: { family: 'Inter', size: 11 },
                            padding: 12
                        }
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                const val = context.raw;
                                const percent = ((val / data.reduce((a,b)=>a+b,0)) * 100).toFixed(1);
                                return ` ${context.label}: ${val.toLocaleString()} visits (${percent}%)`;
                            }
                        }
                    }
                },
                // CLICK INTERACTION: Clicking on a domain filters the history immediately!
                onClick: (event, elements) => {
                    if (elements.length > 0) {
                        const index = elements[0].index;
                        const clickedDomain = labels[index];
                        if (clickedDomain && clickedDomain !== 'Other Domains') {
                            setDomainFilter(clickedDomain);
                        }
                    }
                }
            }
        });
    }

    // ----------------------------------------------------
    // MULTI-SIGNAL CONTEXT CATEGORIZER & CUSTOM RULES ENGINE
    // ----------------------------------------------------

    const CATEGORY_ORDER = [
        'Tech & Learning',
        'News & World',
        'Search Engines',
        'Entertainment',
        'Social & Forums',
        'Shopping & Life'
    ];

    const CATEGORY_META = {
        'Tech & Learning': {
            short: 'Tech', lobe: 'Tech & Learning', color: '#10B981', hex: 0x10B981,
            rgb: '16, 185, 129', focusWeight: 1.0, isDeepFocus: true
        },
        'News & World': {
            short: 'News', lobe: 'News & World', color: '#F59E0B', hex: 0xF59E0B,
            rgb: '245, 158, 11', focusWeight: 0.85, isDeepFocus: true
        },
        'Search Engines': {
            short: 'Search', lobe: 'Search Engines', color: '#38BDF8', hex: 0x38BDF8,
            rgb: '56, 189, 248', focusWeight: 0.75, isDeepFocus: true
        },
        'Entertainment': {
            short: 'Media', lobe: 'Entertainment', color: '#818CF8', hex: 0x818CF8,
            rgb: '129, 140, 248', focusWeight: 0.25, isDeepFocus: false
        },
        'Social & Forums': {
            short: 'Social', lobe: 'Social & Forums', color: '#F472B6', hex: 0xF472B6,
            rgb: '244, 114, 182', focusWeight: 0.30, isDeepFocus: false
        },
        'Shopping & Life': {
            short: 'Life', lobe: 'Life & Shop', color: '#A78BFA', hex: 0xA78BFA,
            rgb: '167, 139, 250', focusWeight: 0.35, isDeepFocus: false
        }
    };

    const TECH_DOMAINS = new Set([
        'github.com', 'gitlab.com', 'bitbucket.org', 'stackoverflow.com', 'stackexchange.com',
        'superuser.com', 'serverfault.com', 'askubuntu.com', 'dev.to', 'hashnode.com',
        'wikipedia.org', 'wikimedia.org', 'wiktionary.org', 'mdn.mozilla.org', 'developer.mozilla.org',
        'web.dev', 'developer.chrome.com', 'developers.google.com', 'cloud.google.com',
        'colab.research.google.com', 'scholar.google.com', 'docs.google.com', 'gemini.google.com',
        'aistudio.google.com', 'notebooklm.google.com', 'idx.google.com', 'antigravity.google',
        'firebase.google.com', 'ai.google.dev', 'chromestatus.com', 'w3schools.com', 'npmjs.com',
        'pypi.org', 'crates.io', 'pkg.go.dev', 'pub.dev', 'openscad.org', 'freecad.org',
        'printables.com', 'thingiverse.com', 'makerworld.com', 'thangs.com', 'cults3d.com',
        'myminifactory.com', 'grabcad.com', 'onshape.com', 'autodesk.com', 'tinkercad.com',
        'shapr3d.com', 'klipper3d.org', 'vorondesign.com', 'octoprint.org', 'mainsail.xyz',
        'fluidd.xyz', 'prusa3d.com', 'bambulab.com', 'creality.com', 'crealitycloud.com',
        'orca-slicer.com', 'cnckitchen.com', 'all3dp.com', 'hackaday.com', 'instructables.com',
        'kicad.org', 'easyeda.com', 'oshwlab.com', 'jlcpcb.com', 'pcbway.com', 'oshpark.com',
        'digikey.com', 'mouser.com', 'lcsc.com', 'adafruit.com', 'sparkfun.com', 'seeedstudio.com',
        'waveshare.com', 'pololu.com', 'arxiv.org', 'nature.com', 'science.org', 'sciencedirect.com',
        'ieee.org', 'acm.org', 'researchgate.net', 'ncbi.nlm.nih.gov', 'pubmed.ncbi.nlm.nih.gov',
        'notion.so', 'obsidian.md', 'chatgpt.com', 'openai.com', 'claude.ai', 'anthropic.com',
        'deepseek.com', 'grok.com', 'x.ai', 'mistral.ai', 'openrouter.ai', 'ollama.com',
        'huggingface.co', 'replicate.com', 'together.ai', 'fireworks.ai', 'groq.com', 'cohere.com',
        'cursor.com', 'cursor.sh', 'windsurf.com', 'codeium.com', 'v0.dev', 'bolt.new', 'lovable.dev',
        'poe.com', 'civitai.com', 'comfy.org', 'langchain.com', 'llamaindex.ai',
        'modelcontextprotocol.io', 'smithery.ai', 'kaggle.com', 'codepen.io', 'jsfiddle.net',
        'codesandbox.io', 'stackblitz.com', 'replit.com', 'coursera.org', 'edx.org', 'udemy.com',
        'khanacademy.org', 'brilliant.org', 'freecodecamp.org', 'leetcode.com', 'hackerrank.com',
        'codewars.com', 'css-tricks.com', 'geeksforgeeks.org', 'sublimehq.com', 'jetbrains.com',
        'vercel.com', 'netlify.com', 'cloudflare.com', 'supabase.com', 'docker.com', 'railway.app',
        'render.com', 'fly.io', 'digitalocean.com', 'hetzner.com', 'aws.amazon.com',
        'developer.amazon.com', 'portal.azure.com', 'tailscale.com', 'ngrok.com', 'postman.com',
        'linear.app', 'excalidraw.com', 'mermaid.live', 'regex101.com', 'caniuse.com',
        'bundlephobia.com', 'archive.org', 'readthedocs.io', 'gitbook.io', 'figma.com',
        'nebula.tv', 'curiositystream.com', 'news.ycombinator.com', 'lobste.rs'
    ]);

    const NEWS_DOMAINS = new Set([
        'reuters.com', 'apnews.com', 'bbc.com', 'bbc.co.uk', 'nytimes.com', 'wsj.com', 'ft.com',
        'economist.com', 'bloomberg.com', 'cnbc.com', 'theguardian.com', 'washingtonpost.com',
        'aljazeera.com', 'dw.com', 'france24.com', 'politico.com', 'politico.eu', 'axios.com',
        'npr.org', 'pbs.org', 'theatlantic.com', 'newyorker.com', 'time.com', 'forbes.com',
        'fortune.com', 'businessinsider.com', 'marketwatch.com', 'finance.yahoo.com',
        'tradingview.com', 'coingecko.com', 'coinmarketcap.com', 'coincodex.com', 'defillama.com',
        'dune.com', 'etherscan.io', 'bscscan.com', 'arbiscan.io', 'basescan.org', 'solscan.io',
        'dexscreener.com', 'investopedia.com', 'seekingalpha.com', 'morningstar.com', 'investing.com',
        'polymarket.com', 'kalshi.com', 'techcrunch.com', 'theverge.com', 'arstechnica.com',
        'wired.com', 'engadget.com', '9to5mac.com', '9to5google.com', 'macrumors.com',
        'tomshardware.com', 'anandtech.com', 'lemonde.fr', 'spiegel.de', 'elpais.com',
        'hespress.com', 'medias24.com', 'le360.ma', 'telquel.ma', 'mapnews.ma',
        'ground.news', 'semafor.com', 'propublica.org', 't.co'
    ]);

    const SEARCH_DOMAINS = new Set([
        'bing.com', 'duckduckgo.com', 'ddg.gg', 'yahoo.com', 'baidu.com', 'ecosia.org',
        'kagi.com', 'search.brave.com', 'brave.com', 'startpage.com', 'searx.be', 'searx.me',
        'qwant.com', 'yandex.ru', 'yandex.com', 'perplexity.ai'
    ]);

    const ENT_DOMAINS = new Set([
        'netflix.com', 'twitch.tv', 'disneyplus.com', 'hulu.com', 'max.com', 'hbomax.com',
        'primevideo.com', 'crunchyroll.com', 'myanimelist.net', 'anilist.co', 'imdb.com',
        'letterboxd.com', 'rottentomatoes.com', 'steampowered.com', 'steamcommunity.com',
        'epicgames.com', 'gog.com', 'itch.io', 'ign.com', 'gamespot.com', 'kotaku.com',
        'polygon.com', 'pcgamer.com', 'eurogamer.net', 'chess.com', 'lichess.org',
        'openfront.io', 'agar.io', 'slither.io', 'krunker.io', 'skribbl.io', 'diep.io',
        'geoguessr.com', 'character.ai', 'janitorai.com', 'crushon.ai',
        'soundcloud.com', 'deezer.com', 'music.apple.com', 'music.youtube.com', 'bandcamp.com',
        'last.fm', '9gag.com'
    ]);

    const SOCIAL_DOMAINS = new Set([
        'quora.com', 'discord.com', 'discord.gg', 'facebook.com', 'fb.com',
        'linkedin.com', 'instagram.com', 'tiktok.com', 'threads.net', 'pinterest.com',
        'tumblr.com', 'bluesky.app', 'bsky.app', 'mastodon.social', 'telegram.org',
        'web.telegram.org', 't.me', 'whatsapp.com', 'web.whatsapp.com', 'messenger.com',
        'wechat.com', 'weibo.com', 'vk.com', 'discourse.org', 'slack.com'
    ]);

    const SHOP_DOMAINS = new Set([
        'ebay.com', 'aliexpress.com', 'alibaba.com', 'etsy.com', 'shopify.com', 'walmart.com',
        'taobao.com', 'target.com', 'bestbuy.com', 'costco.com', 'temu.com', 'shein.com',
        'ikea.com', 'newegg.com', 'craigslist.org', 'jumia.ma', 'avito.ma', 'booking.com',
        'airbnb.com', 'expedia.com', 'paypal.com', 'stripe.com', 'wise.com', 'revolut.com',
        'mail.google.com', 'gmail.com', 'calendar.google.com', 'drive.google.com', 'outlook.live.com'
    ]);

    const TECH_SUBREDDITS = new Set([
        'programming', 'learnprogramming', 'coding', 'webdev', 'javascript', 'typescript',
        'reactjs', 'vuejs', 'sveltejs', 'angular', 'node', 'python', 'learnpython', 'rust',
        'golang', 'cpp', 'csharp', 'java', 'flutterdev', 'androiddev', 'iosprogramming',
        'linux', 'archlinux', 'ubuntu', 'selfhosted', 'homelab', 'devops', 'docker',
        'kubernetes', 'aws', 'netsec', 'cybersecurity', 'machinelearning', 'localllama',
        'artificial', 'openai', 'claudeai', 'chatgpt', 'singularity', 'datascience',
        'statistics', 'math', 'learnmath', 'physics', 'askphysics', 'science', 'askscience',
        'chemistry', 'biology', 'askhistorians', 'history', 'philosophy', 'linguistics',
        'engineering', 'askengineers', 'electronics', 'arduino', 'raspberry_pi', 'esp32',
        '3dprinting', 'functionalprint', 'cad', 'openscad', 'freecad', 'blender', 'gamedev',
        'godot', 'threejs', 'compsci', 'algorithms', 'experienceddevs', 'cscareerquestions'
    ]);

    const NEWS_SUBREDDITS = new Set([
        'news', 'worldnews', 'geopolitics', 'anime_titties', 'economics', 'badeconomics',
        'finance', 'investing', 'stocks', 'europe', 'ukpolitics', 'politics', 'neutralpolitics',
        'credibledefense', 'journalism', 'qualitynews', 'technews', 'hardware', 'futurology',
        'environment', 'energy'
    ]);

    const ENT_SUBREDDITS = new Set([
        'movies', 'television', 'gaming', 'games', 'pcgaming', 'ps5', 'xbox', 'nintendo',
        'anime', 'manga', 'music', 'hiphopheads', 'funny', 'memes', 'dankmemes', 'videos',
        'netflix', 'marvelstudios', 'starwars', 'soccer', 'nba', 'nfl', 'formula1', 'mma'
    ]);

    // 125+ Curated Educational, Science, Math, Engineering, Maker, CS & History Creators (matches titles, @handles & queries)
    const TECH_STRONG_RE = /\b(veritas[ei]um|vsauce\d?|michael\s?stevens|3blue1brown|smarter\s?every\s?day|kurzgesagt|in\s?a\s?nutshell|mark\s?rober|crunchlabs|steve\s?mould|nile\s?red|nile\s?blue|applied\s?science|ben\s?krasnow|tom\s?scott|cgp\s?grey|technology\s?connections|practical\s?engineering|real\s?engineering|stuff\s?made\s?here|colin\s?furze|hacksmith|james\s?bruton|simone\s?giertz|adam\s?savage|wintergatan|diy\s?perks|great\s?scott|eevblog|big\s?clive|louis\s?rossmann|strange\s?parts|marco\s?reps|jeff\s?geerling|network\s?chuck|david\s?bombal|lawrence\s?systems|hardware\s?haven|cnc\s?kitchen|teaching\s?tech|maker'?s\s?muse|thomas\s?sanladerer|made\s?with\s?layers|zack\s?freedman|voidstar\s?lab|slant\s?3d|this\s?old\s?tony|inheritance\s?machining|blondihacks|clickspring|my\s?mechanics|baumgartner\s?restoration|project\s?farm|engineering\s?explained|chrisfix|driving\s?4\s?answers|fortnine|branch\s?education|asianometry|gamers\s?nexus|der8auer|digital\s?foundry|welch\s?labs|art\s?of\s?the\s?problem|two\s?minute\s?papers|yannic\s?kilcher|ai\s?explained|karpathy|andrej\s?karpathy|fireship|theprimeagen|primetimeagen|sebastian\s?lague|freya\s?holm[eé]r|inigo\s?quilez|acerola|simondev|coding\s?train|daniel\s?shiffman|game\s?maker'?s\s?toolkit|gmtk|masahiro\s?sakurai|blender\s?guru|ian\s?hubert|polyfjord|grant\s?abbitt|freecodecamp|traversy|web\s?dev\s?simplified|kevin\s?powell|corey\s?schafer|tech\s?with\s?tim|jack\s?herrington|net\s?ninja|academind|ben\s?eater|electro\s?boom|numberphile|computerphile|sixty\s?symbols|periodic\s?videos|stand-?up\s?maths|matt\s?parker|mathologer|tibees|blackpenredpen|michael\s?penn|trefor\s?bazett|zach\s?star|minute\s?physics|minute\s?earth|scishow|pbs\s?space\s?time|pbs\s?eons|pbs\s?terra|deep\s?look|microcosmos|ze\s?frank|physics\s?girl|be\s?smart|okay\s?to\s?be\s?smart|sabine\s?hossenfelder|statquest|khan\s?academy|mit\s?opencourseware|stanford\s?online|cs50|crash\s?course|ted-?ed|lex\s?fridman|dwarkesh|huberman\s?lab|andrew\s?huberman|peter\s?attia|chubbyemu|institute\s?of\s?human\s?anatomy|medlife\s?crisis|lemmino|melodysheep|exurb1a|wendover|half\s?as\s?interesting|not\s?just\s?bikes|city\s?beautiful|rmtransit|the\s?b1m|oceanliner\s?designs|historia\s?civilis|fall\s?of\s?civilizations|oversimplified|kings\s?and\s?generals|epic\s?history|invicta|history\s?marche|told\s?in\s?stone|academy\s?of\s?ideas|alex\s?o'?connor|cosmic\s?skeptic|einzelg[aä]nger|y\s?combinator)\b/i;

    // Science, Physics, Math, Engineering & Historical Explainer Concepts (catches educational YouTube titles without channel names)
    const SCIENCE_CURIOSITY_RE = /\b(speed of light|black hole|black holes|general relativity|special relativity|quantum mechanics|schr[oö]dinger|heisenberg|einstein|feynman|nikola tesla|isaac newton|entropy|electromagnetism|electromagnetic|aerodynamics|fluid dynamics|nuclear reactor|nuclear fusion|nuclear fission|particle accelerator|james webb|exoplanet|supernova|neutron star|banach-tarski|riemann|prime numbers|game theory|prisoner'?s dilemma|thought experiment|periodic table|chemical reaction|semiconductor|semiconductors|lithography|microprocessor|internal combustion|jet engine|orbital mechanics|structural engineering|civil engineering|roman empire|ancient egypt|bronze age|industrial revolution|archaeology|paleontology|bacteriophage|crispr|how [a-z0-9\s'-]{2,28} actually works?|the (?:science|physics|math|mathematics|chemistry|biology|engineering) of)\b/i;

    const TECH_TOKEN_RE = /\b(tutorial|tutorials|full course|lecture|lectures|masterclass|bootcamp|how to build|how to code|for beginners|beginner'?s guide|deep dive|introduction to|intro to|fundamentals of|under the hood|from scratch|system design|live coding|code review|conference talk|keynote|research paper|programming|coding|javascript|typescript|python|rustlang|golang|c\+\+|flutter|dart|reactjs|nextjs|svelte|nodejs|webgl|three\.?js|shader|shaders|glsl|opengl|vulkan|algorithm|algorithms|data structures|leetcode|indexeddb|postgresql|sql|docker|kubernetes|linux|neovim|devops|cybersecurity|cryptography|machine learning|deep learning|neural network|neural networks|transformer|transformers|llm|llms|rag|mcp|ai agent|ai agents|agentic|prompt engineering|claude|gemini|chatgpt|anthropic|cursor|antigravity|pytorch|tensorflow|calculus|linear algebra|differential equations|quantum|astrophysics|thermodynamics|organic chemistry|neuroscience|molecular|mathematics|physics|chemistry|biology|engineering|philosophy|linguistics|stanford|harvard|oxford|cambridge|documentation|compiler|openscad|freecad|fusion 360|solidworks|onshape|3d printing|slicercraft|slicer|gcode|klipper|voron|orca\s?slicer|arduino|raspberry pi|esp32|stm32|microcontroller|pcb design|robotics|geometry nodes|chrome extension|manifest v3)\b/i;

    const TECH_SOFT_GLOBAL_RE = /\b(course|lesson|workshop|explained|how to|science|architecture|history of|documentary|tedx|mit|yale|api|sdk|cli|git|github|blender|cad|electronics|firmware|shader|canvas|vite|tailwind|supabase|firebase|cloudflare|oauth|webhook)\b/gi;

    // Hardware, Electronics, 3D Printing & R&D Lab Sourcing disambiguator for Marketplaces (Amazon / AliExpress / eBay)
    const HARDWARE_LAB_RE = /\b(esp32|esp8266|stm32|rp2040|arduino|raspberry\s?pi|orange\s?pi|jetson|lifepo4|18650|21700|bms|buck\s?converter|boost\s?converter|step[\s-]?down|mosfet|optocoupler|soldering|flux|oscilloscope|multimeter|logic\s?analyzer|crimper|jst|dupont|breadboard|pcb|smd|smt|capacitor|resistor|transistor|stepper|nema\s?17|nema\s?23|tmc2209|tmc2208|linear\s?rail|mgn9|mgn12|gt2|leadscrew|ball\s?screw|hotend|nozzle|extruder|orbiter|sherpa|klipper|voron|bambu|prusa|creality|ender|filament|pla\+?|petg|asa|tpu|pei\s?sheet|build\s?plate|ptfe|bowden|thermistor|caliper|calipers|micrometer|cnc|heat[\s-]?set\s?insert|608zz|bearing|servo|lidar|imu|lora|zigbee|homelab|poe\s?switch|nvme\s?enclosure)\b/i;

    const LOCAL_PRIVATE_IP_RE = /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\]|::1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/;
    const TECH_DOMAIN_TOKEN_RE = /(^|[.-])(dev|docs|doc|wiki|tech|code|git|api|sdk|cli|ai|llm|ml|cad|3d|maker|lab|labs|cloud|compute)([.-]|$)/;
    const SHOP_DOMAIN_TOKEN_RE = /(^|[.-])(shop|store|mart|mall|cart|checkout|bank|pay|gov)([.-]|$)/;

    function isLocalOrLabHost(d, urlLower) {
        if (!d && !urlLower) return false;
        if (
            urlLower.startsWith('chrome-extension://') ||
            urlLower.startsWith('devtools://') ||
            urlLower.startsWith('file://') ||
            urlLower.startsWith('chrome://extensions') ||
            urlLower.startsWith('chrome://inspect')
        ) {
            return true;
        }
        if (!d) return false;
        const cleanHost = d.split(':')[0];
        if (LOCAL_PRIVATE_IP_RE.test(cleanHost)) return true;
        if (
            cleanHost.endsWith('.localhost') ||
            cleanHost.endsWith('.local') ||
            cleanHost.endsWith('.lan') ||
            cleanHost.endsWith('.internal') ||
            cleanHost.endsWith('.test') ||
            cleanHost.endsWith('.home.arpa')
        ) {
            return true;
        }
        return false;
    }

    function isMarketplaceDomain(d) {
        return (
            d === 'ebay.com' || d.startsWith('ebay.') || d.includes('.ebay.') ||
            d === 'aliexpress.com' || d.endsWith('.aliexpress.com') || d.startsWith('aliexpress.') ||
            d === 'alibaba.com' || d.endsWith('.alibaba.com') ||
            d === 'newegg.com' || d.endsWith('.newegg.com') ||
            d === 'banggood.com' || d.endsWith('.banggood.com') ||
            ((d.startsWith('amazon.') || d.includes('.amazon.')) && !d.endsWith('aws.amazon.com') && !d.includes('.aws.amazon.') && d !== 'developer.amazon.com')
        );
    }

    const NEWS_STRONG_RE = /\b(reuters|associated press|bbc news|dw news|dw documentary|france 24|al jazeera|pbs newshour|the economist|bloomberg|cnbc|financial times|wall street journal|sky news|euronews|nhk world|channel 4 news|tldr news|caspianreport|visualpolitik|reallifelore|polymatter|patrick boyle|plain bagel|perun|frontline)\b/i;

    const NEWS_TOKEN_RE = /\b(breaking news|breaking:|live news|world news|evening news|press conference|press briefing|parliament|senate hearing|supreme court|united nations|geopolitics|geopolitical|foreign policy|ceasefire|sanctions|referendum|central bank|federal reserve|interest rates|inflation|recession|tariffs|gdp|market recap|stock market|election results|investigative report|journalism)\b/i;

    const ENT_GUARD_RE = /\b(official music video|official video|official audio|lyric video|\(lyrics\)|karaoke|full album|soundtrack|gameplay|let'?s play|playthrough|walkthrough part|speedrun|boss fight|kill montage|funny moments|try not to laugh|prank|asmr|mukbang|unboxing|celebrity|gossip|official trailer|movie trailer|teaser trailer|ending explained|episode \d+|highlights vs|full match|reacts to|tier list)\b/i;

    function domainMatchesSet(d, domainSet) {
        if (domainSet.has(d)) return true;
        let idx = d.indexOf('.');
        while (idx !== -1) {
            const sub = d.slice(idx + 1);
            if (domainSet.has(sub)) return true;
            idx = d.indexOf('.', idx + 1);
        }
        return false;
    }

    function normalizeCategoryName(cat) {
        if (cat === 'Shopping') return 'Shopping & Life';
        return CATEGORY_META[cat] ? cat : 'Shopping & Life';
    }

    function refreshCustomRulesCacheState() {
        domainCatCache.clear();
        hasContentScopedCustomRules = customCategoryRules.some(r => {
            if (r.scope === 'domain') return false;
            if (r.scope === 'keyword' || r.scope === 'url') return true;
            const p = r.patternLower || '';
            return p.includes(' ') || p.includes('/') || p.startsWith('@') || !p.includes('.');
        });
    }

    async function loadCustomCategoryRules() {
        try {
            const entry = await db.meta.get('customCategoryRules');
            if (entry && Array.isArray(entry.value)) {
                customCategoryRules = entry.value.map(r => ({
                    id: r.id || String(Date.now() + Math.random()),
                    pattern: String(r.pattern || '').trim(),
                    patternLower: String(r.pattern || '').trim().toLowerCase(),
                    scope: r.scope || 'auto',
                    category: normalizeCategoryName(r.category)
                })).filter(r => r.patternLower.length > 0);
            } else {
                customCategoryRules = [];
            }
            refreshCustomRulesCacheState();
            updateRulesBadgeCount();
        } catch (e) {
            console.warn('[ChronosDashboard] Could not load custom category rules:', e);
            customCategoryRules = [];
            refreshCustomRulesCacheState();
        }
    }

    async function saveCustomCategoryRules() {
        try {
            const cleanToSave = customCategoryRules.map(r => ({
                id: r.id,
                pattern: r.pattern,
                scope: r.scope,
                category: r.category
            }));
            await db.meta.put({ key: 'customCategoryRules', value: cleanToSave });
            refreshCustomRulesCacheState();
            updateRulesBadgeCount();
        } catch (e) {
            console.error('[ChronosDashboard] Error saving custom category rules:', e);
        }
    }

    function updateRulesBadgeCount() {
        const badge = document.getElementById('rules-count-badge');
        if (!badge) return;
        if (customCategoryRules.length > 0) {
            badge.textContent = String(customCategoryRules.length);
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }

    function matchCustomRules(d, urlLower, titleLower, queryLower) {
        for (let i = 0; i < customCategoryRules.length; i++) {
            const r = customCategoryRules[i];
            const p = r.patternLower;
            if (!p) continue;

            if (r.scope === 'domain') {
                const cleanDom = p.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
                if (d === cleanDom || d.endsWith('.' + cleanDom)) return r;
            } else if (r.scope === 'url') {
                if (urlLower.includes(p)) return r;
            } else if (r.scope === 'keyword') {
                if (titleLower.includes(p) || queryLower.includes(p) || urlLower.includes(p)) return r;
            } else {
                // 'auto' smart matching
                const looksLikeDomain = !p.includes(' ') && !p.includes('/') && !p.startsWith('@') && p.includes('.');
                if (looksLikeDomain) {
                    const cleanDom = p.replace(/^www\./, '');
                    if (d === cleanDom || d.endsWith('.' + cleanDom) || urlLower.includes(cleanDom)) return r;
                } else if (titleLower.includes(p) || urlLower.includes(p) || queryLower.includes(p) || d.includes(p)) {
                    return r;
                }
            }
        }
        return null;
    }

    function scoreTextSignals(haystack) {
        if (!haystack) return { tech: 0, news: 0, entGuard: 0, creatorHit: false };
        let tech = 0;
        let news = 0;
        let entGuard = 0;
        const creatorHit = TECH_STRONG_RE.test(haystack);

        if (creatorHit) tech += 4.5;
        if (TECH_TOKEN_RE.test(haystack)) tech += 3;
        if (SCIENCE_CURIOSITY_RE.test(haystack)) tech += 3;
        const softMatches = haystack.match(TECH_SOFT_GLOBAL_RE);
        if (softMatches && softMatches.length > 0) {
            const uniqueSoft = new Set(softMatches.map(s => s.toLowerCase())).size;
            tech += Math.min(4.5, uniqueSoft * 1.5);
        }

        if (NEWS_STRONG_RE.test(haystack)) news += 4;
        if (NEWS_TOKEN_RE.test(haystack)) news += 3;

        if (ENT_GUARD_RE.test(haystack)) entGuard += 3.5;

        return { tech, news, entGuard, creatorHit };
    }

    /**
     * Multi-signal visit classifier inspecting domain, URL path/subreddits/handles,
     * page title, search queries, and user custom override rules.
     */
    function classifyVisitDetailed(visitOrDomain) {
        let d = '';
        let urlStr = '';
        let titleStr = '';
        let queryStr = '';

        if (typeof visitOrDomain === 'string') {
            d = visitOrDomain.toLowerCase().trim().replace(/^www\./, '');
        } else if (visitOrDomain && typeof visitOrDomain === 'object') {
            urlStr = visitOrDomain.url || '';
            titleStr = visitOrDomain.title || '';
            queryStr = visitOrDomain.searchQuery || '';
            d = (visitOrDomain.domain || '').toLowerCase().trim().replace(/^www\./, '');
            if ((!d || d === 'unknown') && urlStr) {
                try {
                    d = new URL(urlStr).hostname.toLowerCase().replace(/^www\./, '');
                } catch (_) {}
            }
        }

        const urlLower = urlStr.toLowerCase();
        const titleLower = titleStr.toLowerCase();
        const queryLower = queryStr.toLowerCase();

        // 0. Check User Custom Override Rules first
        if (customCategoryRules.length > 0) {
            const matchedRule = matchCustomRules(d, urlLower, titleLower, queryLower);
            if (matchedRule) {
                return {
                    category: matchedRule.category,
                    reason: `Custom Rule ("${matchedRule.pattern}")`
                };
            }
        }

        // 0.5. Localhost, Private LAN Servers, Extensions & DevTools -> Tech & Learning (fixes 127.0.0.1 SlicerCraft / Vite / Klipper / Ollama!)
        if (isLocalOrLabHost(d, urlLower)) {
            return { category: 'Tech & Learning', reason: 'Local Dev / Lab Server' };
        }

        if (!d || d === 'unknown') {
            const sig = scoreTextSignals(`${titleLower} ${queryLower}`);
            if (sig.tech >= 2.5 && sig.tech >= sig.news) return { category: 'Tech & Learning', reason: 'Educational Title Signals' };
            if (sig.news >= 2.5) return { category: 'News & World', reason: 'News Title Signals' };
            return { category: 'Shopping & Life', reason: 'General Web Fallback' };
        }

        // Fast O(1) pure-domain cache hit for deterministic domains when no content-scoped custom rules exist
        if (!hasContentScopedCustomRules && domainCatCache.has(d)) {
            return domainCatCache.get(d);
        }

        // 1. Hybrid Video & Audio Platforms (YouTube, Vimeo, Dailymotion, Spotify)
        const isYouTube = (d === 'youtube.com' || d.endsWith('.youtube.com') || d === 'youtu.be') && d !== 'music.youtube.com';
        const isOtherHybridVideo = d === 'vimeo.com' || d === 'dailymotion.com' || d === 'spotify.com' || d === 'open.spotify.com';

        if (isYouTube || isOtherHybridVideo) {
            let decodedUrl = urlLower;
            try { decodedUrl = decodeURIComponent(urlLower); } catch (_) {}
            const haystack = `${titleLower} ${decodedUrl} ${queryLower}`;
            const sig = scoreTextSignals(haystack);

            if (sig.tech >= 2.5 && sig.tech >= sig.news && sig.tech > sig.entGuard) {
                return {
                    category: 'Tech & Learning',
                    badge: 'Learning',
                    reason: sig.creatorHit
                        ? (isYouTube ? 'Edu & Science Creator' : 'Educational Creator')
                        : (isYouTube ? 'Science & Learning YouTube' : 'Educational Media')
                };
            }
            if (sig.news >= 2.5 && sig.news > sig.entGuard) {
                return { category: 'News & World', reason: isYouTube ? 'News & Analysis YouTube' : 'News Podcast/Media' };
            }
            return { category: 'Entertainment', reason: isYouTube ? 'Entertainment YouTube' : 'Media & Streaming' };
        }

        // 2. Reddit Subreddit + Title Disambiguation
        if (d === 'reddit.com' || d.endsWith('.reddit.com') || d === 'redd.it') {
            const subMatch = urlLower.match(/\/r\/([a-z0-9_]+)/);
            if (subMatch && subMatch[1]) {
                const sub = subMatch[1];
                if (TECH_SUBREDDITS.has(sub)) return { category: 'Tech & Learning', reason: `r/${sub}` };
                if (NEWS_SUBREDDITS.has(sub)) return { category: 'News & World', reason: `r/${sub}` };
                if (ENT_SUBREDDITS.has(sub)) return { category: 'Entertainment', reason: `r/${sub}` };
            }
            const sig = scoreTextSignals(`${titleLower} ${urlLower}`);
            if (sig.tech >= 3 && sig.tech >= sig.news && sig.tech > sig.entGuard) {
                return { category: 'Tech & Learning', reason: 'Technical Reddit Thread' };
            }
            if (sig.news >= 3 && sig.news > sig.entGuard) {
                return { category: 'News & World', reason: 'News Reddit Thread' };
            }
            return { category: 'Social & Forums', reason: 'Reddit Community' };
        }

        // 3. Hybrid Publishing & Microblogging (Medium, Substack, X/Twitter)
        if (d === 'medium.com' || d.endsWith('.medium.com') || d === 'substack.com' || d.endsWith('.substack.com')) {
            const sig = scoreTextSignals(`${titleLower} ${urlLower}`);
            if (sig.news >= 3 && sig.news > sig.tech) return { category: 'News & World', reason: 'Journalism / Newsletter' };
            if (sig.tech >= 1.5 || d.includes('medium.com')) return { category: 'Tech & Learning', reason: 'Technical Article' };
            return { category: 'News & World', reason: 'Substack Essay' };
        }

        if (d === 'x.com' || d === 'twitter.com' || d.endsWith('.twitter.com')) {
            const sig = scoreTextSignals(`${titleLower} ${urlLower}`);
            if (sig.tech >= 3.0 && sig.tech > sig.news) return { category: 'Tech & Learning', reason: 'Tech Post on X' };
            return { category: 'News & World', reason: 'Real-Time News / X' };
        }

        const memoDomainResult = (res) => {
            if (!hasContentScopedCustomRules && d !== 'yahoo.com') {
                if (domainCatCache.size > 4000) domainCatCache.clear();
                domainCatCache.set(d, res);
            }
            return res;
        };

        // 4. Dedicated Tech & Learning (checked BEFORE generic google.* / amazon.* so docs/colab/gemini/aws stay Tech!)
        if (domainMatchesSet(d, TECH_DOMAINS)) return memoDomainResult({ category: 'Tech & Learning', reason: 'Knowledge / Builder Domain' });
        if (
            d.endsWith('.edu') ||
            d.includes('.ac.') ||
            d.startsWith('docs.') ||
            d.startsWith('developer.') ||
            d.startsWith('developers.') ||
            d.startsWith('learn.') ||
            d.startsWith('console.') ||
            d.startsWith('wiki.')
        ) {
            return memoDomainResult({ category: 'Tech & Learning', reason: 'Academic / Docs / Console Domain' });
        }

        // 4.5. Marketplace Hardware & Lab Sourcing Disambiguation (AliExpress / Amazon / eBay / Newegg)
        // Never memoize marketplaces by bare domain so ESP32/Klipper/Filament/PCB orders promote to Tech while everyday shopping stays Life!
        if (isMarketplaceDomain(d)) {
            if (titleLower || urlLower || queryLower) {
                let decodedMktUrl = urlLower;
                try { decodedMktUrl = decodeURIComponent(urlLower); } catch (_) {}
                if (HARDWARE_LAB_RE.test(`${titleLower} ${decodedMktUrl} ${queryLower}`)) {
                    return { category: 'Tech & Learning', reason: 'Hardware & Lab Sourcing' };
                }
            }
            return { category: 'Shopping & Life', reason: 'Marketplace' };
        }

        // 5. Dedicated Shopping & Life (checked before generic google.* so mail.google.com / drive / calendar stay Life unless overridden!)
        if (domainMatchesSet(d, SHOP_DOMAINS)) return memoDomainResult({ category: 'Shopping & Life', reason: 'Commerce / Utility Domain' });

        // 6. Dedicated News, World & Markets Research
        if (domainMatchesSet(d, NEWS_DOMAINS)) return memoDomainResult({ category: 'News & World', reason: 'News & Markets Research' });
        if (d.startsWith('news.') || d.endsWith('.news') || d.includes('newspaper') || (d === 'yahoo.com' && urlLower.includes('/news'))) {
            const res = { category: 'News & World', reason: 'News Portal' };
            return d === 'yahoo.com' ? res : memoDomainResult(res);
        }

        // 7. Search Engines
        if (domainMatchesSet(d, SEARCH_DOMAINS)) return memoDomainResult({ category: 'Search Engines', reason: 'Search Engine' });
        if (d.startsWith('google.') || d.includes('.google.') || d.startsWith('yandex.')) {
            return memoDomainResult({ category: 'Search Engines', reason: 'Search Portal' });
        }

        // 8. Dedicated Entertainment & Browser Games
        if (domainMatchesSet(d, ENT_DOMAINS)) return memoDomainResult({ category: 'Entertainment', reason: 'Entertainment / Game Platform' });
        if (d.includes('stream') || d.includes('anime') || d.includes('manga') || d.includes('movie') || d.includes('cinema')) {
            return memoDomainResult({ category: 'Entertainment', reason: 'Media Domain' });
        }

        // 9. Dedicated Social & Forums
        if (domainMatchesSet(d, SOCIAL_DOMAINS)) return memoDomainResult({ category: 'Social & Forums', reason: 'Social Platform' });
        if (d.includes('forum') || d.includes('community') || d.includes('discuss')) {
            return memoDomainResult({ category: 'Social & Forums', reason: 'Community Forum' });
        }

        // 10. Token-Safe Domain Heuristics + Modern Builder TLDs (.ai, .dev, .sh) + Content Signal Rescue
        if (SHOP_DOMAIN_TOKEN_RE.test(d) || d.endsWith('.shop') || d.endsWith('.store') || d.endsWith('.gov')) {
            return memoDomainResult({ category: 'Shopping & Life', reason: 'Commerce / Service' });
        }
        if (TECH_DOMAIN_TOKEN_RE.test(d) || d.endsWith('.ai') || d.endsWith('.dev') || d.endsWith('.sh')) {
            return memoDomainResult({ category: 'Tech & Learning', reason: 'AI / Builder Domain' });
        }

        const fallbackSig = scoreTextSignals(`${titleLower} ${urlLower}`);
        if (fallbackSig.tech >= 2.0 && fallbackSig.tech >= fallbackSig.news) {
            return { category: 'Tech & Learning', reason: 'Educational / Technical Content' };
        }
        if (fallbackSig.news >= 2.5) {
            return { category: 'News & World', reason: 'News Page Content' };
        }

        // Unrecognized general web sites land in Shopping & Life instead of inflating Tech & Learning
        return { category: 'Shopping & Life', reason: 'General Web & Life' };
    }

    function classifyVisit(visitOrDomain) {
        return classifyVisitDetailed(visitOrDomain).category;
    }

    // Backwards-compatible alias
    function getCategory(visitOrDomain) {
        return classifyVisit(visitOrDomain);
    }

    /**
     * Computes a human-readable Sub-Assembly / Bundle key for a visit within its category,
     * powering the internal planetary gears inside each 3D Brain Lobe!
     */
    function extractVisitBundleInfo(visit, category) {
        const d = (visit.domain || '').toLowerCase().trim().replace(/^www\./, '');
        const urlLower = (visit.url || '').toLowerCase();

        if (d === 'youtube.com' || d.endsWith('.youtube.com') || d === 'youtu.be') {
            const shortTag = CATEGORY_META[category] ? CATEGORY_META[category].short : 'Video';
            return {
                key: `yt:${category}`,
                label: `YouTube • ${shortTag}`,
                category,
                domainMatch: 'youtube',
                subreddit: null,
                searchTerm: null
            };
        }

        if (d === 'reddit.com' || d.endsWith('.reddit.com') || d === 'redd.it') {
            const m = urlLower.match(/\/r\/([a-z0-9_]+)/);
            if (m && m[1]) {
                return {
                    key: `sub:${m[1]}`,
                    label: `r/${m[1]}`,
                    category,
                    domainMatch: 'reddit',
                    subreddit: m[1],
                    searchTerm: null
                };
            }
            return {
                key: `reddit:${category}`,
                label: `Reddit • ${CATEGORY_META[category]?.short || 'Feed'}`,
                category,
                domainMatch: 'reddit',
                subreddit: null,
                searchTerm: null
            };
        }

        if (category === 'Search Engines' && visit.searchQuery && visit.searchQuery.trim().length >= 2) {
            const q = visit.searchQuery.trim().toLowerCase().slice(0, 18);
            return {
                key: `q:${q}`,
                label: `🔍 ${q}`,
                category,
                domainMatch: null,
                subreddit: null,
                searchTerm: q
            };
        }

        const cleanDom = d || 'local-page';
        return {
            key: `dom:${cleanDom}:${category}`,
            label: cleanDom.length > 20 ? cleanDom.slice(0, 18) + '…' : cleanDom,
            category,
            domainMatch: cleanDom,
            subreddit: null,
            searchTerm: null
        };
    }

    function matchesBundleFilter(visit, bundle) {
        if (!bundle) return true;
        if (classifyVisit(visit) !== bundle.category) return false;
        const d = (visit.domain || '').toLowerCase().trim().replace(/^www\./, '');
        const urlLower = (visit.url || '').toLowerCase();

        if (bundle.subreddit) {
            return urlLower.includes(`/r/${bundle.subreddit}`);
        }
        if (bundle.searchTerm) {
            const q = (visit.searchQuery || '').toLowerCase();
            return q.includes(bundle.searchTerm) || (visit.title || '').toLowerCase().includes(bundle.searchTerm);
        }
        if (bundle.domainMatch === 'youtube') {
            return d === 'youtube.com' || d.endsWith('.youtube.com') || d === 'youtu.be';
        }
        if (bundle.domainMatch === 'reddit') {
            return d === 'reddit.com' || d.endsWith('.reddit.com') || d === 'redd.it';
        }
        if (bundle.domainMatch) {
            return d === bundle.domainMatch || d.endsWith('.' + bundle.domainMatch);
        }
        return true;
    }

    /**
     * Computes exact integer local-calendar-day difference (DST-safe).
     */
    function getLocalDayOrdinal(ts) {
        const dt = new Date(ts);
        return Math.floor(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()) / 86400000);
    }

    /**
     * Formats engaged dwell seconds into crisp human-readable duration strings ("45m", "3.4h").
     */
    function formatFocusDuration(sec) {
        const s = Math.max(0, Math.round(sec || 0));
        if (s < 60) return `${s}s`;
        if (s < 3600) return `${Math.round(s / 60)}m`;
        const hrs = s / 3600;
        return hrs >= 10 ? `${Math.round(hrs)}h` : `${hrs.toFixed(1)}h`;
    }

    /**
     * Generates a stacked area category spikes chart over 14D, 30D, 90D, 6M, 1Y, or All-Time.
     * Reads directly from the unified daily rollup (`observatoryData.daysMap`) in <2ms with ZERO full-table scans!
     */
    async function renderTrendsChart(range = trendsTimeRange) {
        const labels = [];
        const nowDate = new Date();
        const todayOrd = getLocalDayOrdinal(nowDate.getTime());

        try {
            await refreshMindObservatory(false);

            let daysCount = range === 'all' ? 180 : Number(range);
            if (range === 'all' && observatoryData) {
                daysCount = Math.max(14, (todayOrd - observatoryData.minDayOrd) + 1);
            }

            const startOrd = todayOrd - daysCount + 1;
            const bucketDays = daysCount > 90 ? 7 : 1;
            const bucketCount = Math.max(2, Math.ceil(daysCount / bucketDays));
            const bucketCounts = {};
            for (const cat of CATEGORY_ORDER) {
                bucketCounts[cat] = Array(bucketCount).fill(0);
            }

            if (observatoryData && observatoryData.daysMap) {
                for (let dOffset = 0; dOffset < daysCount; dOffset++) {
                    const ord = startOrd + dOffset;
                    const dayRec = observatoryData.daysMap.get(ord);
                    if (!dayRec) continue;
                    const bIdx = Math.min(bucketCount - 1, Math.floor(dOffset / bucketDays));
                    for (let cIdx = 0; cIdx < CATEGORY_ORDER.length; cIdx++) {
                        const cat = CATEGORY_ORDER[cIdx];
                        bucketCounts[cat][bIdx] += dayRec.hits[cIdx] || 0;
                    }
                }
            }

            const labelStride = bucketCount > 36 ? Math.ceil(bucketCount / 10) : (bucketCount > 18 ? 3 : 1);
            for (let b = 0; b < bucketCount; b++) {
                const dayOffsetFromStart = Math.min(daysCount - 1, b * bucketDays);
                const daysAgo = (daysCount - 1) - dayOffsetFromStart;
                const d = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() - daysAgo);
                const fmt = daysCount > 240
                    ? `${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}`
                    : `${d.getMonth() + 1}/${d.getDate()}`;
                labels.push((b % labelStride === 0 || b === bucketCount - 1) ? fmt : '');
            }

            if (chartTrends) {
                chartTrends.destroy();
            }

            chartTrends = new Chart(canvasTrends, {
                type: 'line',
                data: {
                    labels: labels,
                    datasets: CATEGORY_ORDER.map(cat => {
                        const meta = CATEGORY_META[cat];
                        return {
                            label: cat,
                            data: bucketCounts[cat],
                            backgroundColor: `rgba(${meta.rgb}, 0.18)`,
                            borderColor: meta.color,
                            fill: true,
                            tension: 0.32,
                            pointRadius: bucketCount <= 30 ? 2 : 0
                        };
                    })
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'top',
                            labels: {
                                color: '#9CA3AF',
                                font: { family: 'Inter', size: 9 },
                                boxWidth: 10,
                                padding: 6
                            }
                        }
                    },
                    scales: {
                        x: {
                            grid: { color: 'rgba(255, 255, 255, 0.02)' },
                            ticks: { color: '#9CA3AF', font: { family: 'Inter', size: 9 } }
                        },
                        y: {
                            stacked: true,
                            grid: { color: 'rgba(255, 255, 255, 0.04)' },
                            ticks: { color: '#9CA3AF', font: { family: 'Inter', size: 9 } },
                            beginAtZero: true
                        }
                    },
                    onClick: (event, elements) => {
                        if (elements.length > 0) {
                            const datasetIndex = elements[0].datasetIndex;
                            const catName = chartTrends.data.datasets[datasetIndex]?.label;
                            if (catName) {
                                toggleCategoryFilter(catName);
                            }
                        }
                    }
                }
            });

        } catch (err) {
            console.error('[ChronosDashboard] Category spikes render error:', err);
        }
    }

    /**
     * Gathers and renders Top Search Keywords using fast searchQuery index scans.
     * Avoids scanning 178,000 non-search rows on multi-month horizons!
     */
    async function renderKeywordsChart(days = keywordsTimeRange) {
        const counts = {};

        try {
            if (days === 'all') {
                await db.visits.orderBy('searchQuery').eachKey(query => {
                    if (query && query.trim()) {
                        const lower = query.trim().toLowerCase();
                        counts[lower] = (counts[lower] || 0) + 1;
                    }
                });
            } else {
                const since = Date.now() - (Number(days) * 24 * 60 * 60 * 1000);
                // For >= 90D on large vaults, scan the selective searchQuery index (~12% of rows) instead of all rows!
                if (Number(days) >= 90 && typeof db.visits.where('searchQuery')?.above === 'function') {
                    await db.visits.where('searchQuery').above('').each(item => {
                        if (item && item.timestamp > since && item.searchQuery && item.searchQuery.trim()) {
                            const lower = item.searchQuery.trim().toLowerCase();
                            counts[lower] = (counts[lower] || 0) + 1;
                        }
                    });
                } else {
                    await db.visits.where('timestamp').above(since).each(item => {
                        if (item && item.searchQuery && item.searchQuery.trim()) {
                            const lower = item.searchQuery.trim().toLowerCase();
                            counts[lower] = (counts[lower] || 0) + 1;
                        }
                    });
                }
            }

            const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);

            if (sorted.length === 0) {
                placeholderKeywords.classList.remove('hidden');
                if (chartKeywords) chartKeywords.destroy();
                return;
            }

            placeholderKeywords.classList.add('hidden');

            const topKeywords = sorted.slice(0, 8);
            const labels = topKeywords.map(x => x[0]);
            const data = topKeywords.map(x => x[1]);

            if (chartKeywords) {
                chartKeywords.destroy();
            }

            chartKeywords = new Chart(canvasKeywords, {
                type: 'bar',
                data: {
                    labels: labels,
                    datasets: [{
                        data: data,
                        backgroundColor: 'rgba(167, 139, 250, 0.45)',
                        borderColor: '#A78BFA',
                        borderWidth: 1.5,
                        borderRadius: 4
                    }]
                },
                options: {
                    indexAxis: 'y',
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            callbacks: {
                                label: function(context) {
                                    return ` ${context.raw.toLocaleString()} searches`;
                                }
                            }
                        }
                    },
                    scales: {
                        x: {
                            grid: { color: 'rgba(255, 255, 255, 0.02)' },
                            ticks: { color: '#9CA3AF', font: { family: 'Inter', size: 9 } }
                        },
                        y: {
                            grid: { display: false },
                            ticks: {
                                color: '#F9FAFB',
                                font: { family: 'Inter', size: 9, weight: '500' },
                                callback: function(val) {
                                    const label = this.getLabelForValue(val);
                                    return label.length > 18 ? label.substring(0, 15) + '...' : label;
                                }
                            }
                        }
                    },
                    onClick: (event, elements) => {
                        if (elements.length > 0) {
                            const index = elements[0].index;
                            const clickedPhrase = labels[index];
                            if (clickedPhrase) {
                                searchInput.value = clickedPhrase;
                                btnClearSearch.classList.remove('hidden');
                                runFilterAndQuery();
                            }
                        }
                    }
                }
            });

        } catch (e) {
            console.error('[ChronosDashboard] Error loading search keyword chart:', e);
        }
    }

    // ----------------------------------------------------
    // COGNITIVE RHYTHM & SPRINT-DIP METER v2 + OSCILLOSCOPE
    // ----------------------------------------------------

    let rhythmWaveSeries = null; // Stores computed series for canvas redraw & click-to-filter
    let hoveredRhythmDayIdx = -1;

    /**
     * Syncs the 6-Category Spectrum HUD percentages beneath `#mind-observatory-canvas`
     * over the active `mindTimeRange` (30D | 90D | 6M | All) using `mindMetricMode`
     * ('dwell' = ⏱️ Engaged Focus Time vs 'hits' = 🖱️ Raw Visits). Runs in <1ms!
     */
    function syncMindHudSpectrum() {
        if (!observatoryData || !observatoryData.daysMap) return;

        const todayOrd = observatoryData.maxDayOrd;
        const minAllowedOrd = mindTimeRange === 'all'
            ? observatoryData.minDayOrd
            : (todayOrd - Number(mindTimeRange) + 1);

        const catHits = {};
        const catDwell = {};
        for (const cat of CATEGORY_ORDER) {
            catHits[cat] = 0;
            catDwell[cat] = 0;
        }

        let totalHits = 0;
        let totalDwell = 0;

        for (const [ord, dayRec] of observatoryData.daysMap.entries()) {
            if (ord < minAllowedOrd || ord > todayOrd) continue;
            for (let cIdx = 0; cIdx < CATEGORY_ORDER.length; cIdx++) {
                const cat = CATEGORY_ORDER[cIdx];
                const h = dayRec.hits[cIdx] || 0;
                const w = dayRec.dwell[cIdx] || 0;
                catHits[cat] += h;
                catDwell[cat] += w;
                totalHits += h;
                totalDwell += w;
            }
        }

        lastRhythmCategorySums = catHits;
        lastRhythmCategoryDwellSec = catDwell;

        const useDwell = mindMetricMode === 'dwell' && totalDwell > 0;
        const denom = Math.max(1, useDwell ? totalDwell : totalHits);

        const hudMap = {
            'Tech & Learning': 'hud-val-tech',
            'News & World': 'hud-val-news',
            'Search Engines': 'hud-val-search',
            'Entertainment': 'hud-val-entertainment',
            'Social & Forums': 'hud-val-social',
            'Shopping & Life': 'hud-val-shopping'
        };

        for (const cat of CATEGORY_ORDER) {
            const rawVal = useDwell ? catDwell[cat] : catHits[cat];
            const share = ( totalHits > 0 ) ? (rawVal / denom) : (1 / CATEGORY_ORDER.length);
            cognitiveActivityDistribution[cat] = share;
            const el = document.getElementById(hudMap[cat]);
            if (el) el.textContent = `${Math.round(share * 100)}%`;
        }
        updateHudCategoryHighlight();
    }

    /**
     * Dedicated local-midnight Cognitive Rhythm & Sprint-Dip Analyzer.
     * Reads directly from `observatoryData.daysMap` in <1.5ms (zero IndexedDB row deserialization!)
     * and supports Engaged Focus Time (`dwell`) vs Raw Visits (`hits`) Focus Purity.
     */
    async function analyzeCognitiveRhythm(daysCount = rhythmWindowDays) {
        const nowDate = new Date();
        const todayOrd = getLocalDayOrdinal(nowDate.getTime());

        try {
            await refreshMindObservatory(false);

            const dailyTotals = Array(daysCount).fill(0);
            const dailyDeepFocusHits = Array(daysCount).fill(0);
            const dailyTotalDwell = Array(daysCount).fill(0);
            const dailyDeepFocusDwell = Array(daysCount).fill(0);
            const hourlyCompleted = Array(24).fill(0);

            // Weekly Wrapped 7D vs Previous 7D accumulators
            let thisWeekVisits = 0;
            let prevWeekVisits = 0;
            let thisWeekDwell = 0;
            let thisWeekDeepHits = 0;
            let thisWeekDeepDwell = 0;
            const thisWeekCatHits = {};
            const thisWeekCatDwell = {};
            for (const cat of CATEGORY_ORDER) {
                thisWeekCatHits[cat] = 0;
                thisWeekCatDwell[cat] = 0;
            }

            const scanSpan = Math.max(daysCount, 14);
            const dMap = observatoryData ? observatoryData.daysMap : null;

            if (dMap) {
                for (let daysAgo = 0; daysAgo < scanSpan; daysAgo++) {
                    const ord = todayOrd - daysAgo;
                    const rec = dMap.get(ord);
                    if (!rec) continue;

                    let dayHits = 0;
                    let dayDwell = 0;
                    let dayDeepH = 0;
                    let dayDeepW = 0;

                    for (let cIdx = 0; cIdx < CATEGORY_ORDER.length; cIdx++) {
                        const cat = CATEGORY_ORDER[cIdx];
                        const h = rec.hits[cIdx] || 0;
                        const w = rec.dwell[cIdx] || 0;
                        dayHits += h;
                        dayDwell += w;
                        if (CATEGORY_META[cat].isDeepFocus) {
                            dayDeepH += h;
                            dayDeepW += w;
                        }
                        if (daysAgo < 7) {
                            thisWeekCatHits[cat] += h;
                            thisWeekCatDwell[cat] += w;
                        }
                    }

                    if (daysAgo < 7) {
                        thisWeekVisits += dayHits;
                        thisWeekDwell += dayDwell;
                        thisWeekDeepHits += dayDeepH;
                        thisWeekDeepDwell += dayDeepW;
                    } else if (daysAgo < 14) {
                        prevWeekVisits += dayHits;
                    }

                    if (daysAgo < daysCount) {
                        const dayIdx = (daysCount - 1) - daysAgo;
                        dailyTotals[dayIdx] = dayHits;
                        dailyDeepFocusHits[dayIdx] = dayDeepH;
                        dailyTotalDwell[dayIdx] = dayDwell;
                        dailyDeepFocusDwell[dayIdx] = dayDeepW;

                        if (daysAgo >= 1 && Array.isArray(rec.hourly)) {
                            for (let hr = 0; hr < 24; hr++) {
                                hourlyCompleted[hr] += rec.hourly[hr] || 0;
                            }
                        }
                    }
                }
            }

            // Build day metadata (dates & timestamps)
            const dayDates = [];
            for (let i = 0; i < daysCount; i++) {
                const offset = (daysCount - 1) - i;
                const dStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() - offset, 0, 0, 0, 0);
                const dEnd = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() - offset, 23, 59, 59, 999);
                dayDates.push({
                    label: `${dStart.toLocaleString([], { month: 'short' })} ${dStart.getDate()}`,
                    isoDate: `${dStart.getFullYear()}-${String(dStart.getMonth() + 1).padStart(2, '0')}-${String(dStart.getDate()).padStart(2, '0')}`,
                    startTs: dStart.getTime(),
                    endTs: dEnd.getTime()
                });
            }

            // Slice from first active browsing day so pre-install empty days don't skew median to 0
            let firstActiveIdx = dailyTotals.findIndex(v => v > 0);
            if (firstActiveIdx === -1) firstActiveIdx = 0;
            const activeSlice = dailyTotals.slice(firstActiveIdx);
            const completedActive = activeSlice.length > 1 ? activeSlice.slice(0, -1) : activeSlice;

            const sortedCompleted = [...completedActive].filter(v => v > 0).sort((a, b) => a - b);
            const median = sortedCompleted.length > 0
                ? sortedCompleted[Math.floor(sortedCompleted.length / 2)]
                : Math.max(1, dailyTotals[daysCount - 1] || 1);

            // Intraday Pace Normalization for Today (prevents false morning refractory dips!)
            const curHour = nowDate.getHours();
            const curMin = nowDate.getMinutes();
            const totalCompletedHourly = hourlyCompleted.reduce((a, b) => a + b, 0);

            let expectedShareByNow = 0;
            if (totalCompletedHourly >= 25) {
                let cumBefore = 0;
                for (let h = 0; h < curHour; h++) cumBefore += hourlyCompleted[h];
                const withinHour = hourlyCompleted[curHour] * ((curMin + 1) / 60);
                expectedShareByNow = (cumBefore + withinHour) / totalCompletedHourly;
            } else {
                const dayFrac = (curHour + (curMin + 1) / 60) / 24;
                expectedShareByNow = Math.max(0.05, Math.min(1, (dayFrac - 0.22) / 0.78));
            }

            const todayRaw = dailyTotals[daysCount - 1] || 0;
            const yesterdayVisits = daysCount >= 2 ? (dailyTotals[daysCount - 2] || 0) : median;
            const confidence = Math.min(1, expectedShareByNow / 0.38);
            const rawProjected = todayRaw / Math.max(0.08, expectedShareByNow);
            const paceAdjustedToday = Math.max(
                todayRaw,
                Math.round(confidence * rawProjected + (1 - confidence) * median)
            );

            const denom = yesterdayVisits > 0 ? yesterdayVisits : median;
            const paceMomentum = denom > 0
                ? Math.round(((paceAdjustedToday - denom) / denom) * 100)
                : 0;

            const effectiveTotals = [...dailyTotals];
            effectiveTotals[daysCount - 1] = paceAdjustedToday;

            const sprintLengths = [];
            const dipLengths = [];
            let curSprint = 0;
            let curDip = 0;

            for (let i = firstActiveIdx; i < daysCount; i++) {
                if (effectiveTotals[i] >= median) {
                    curSprint++;
                    if (curDip > 0) {
                        dipLengths.push(curDip);
                        curDip = 0;
                    }
                } else {
                    curDip++;
                    if (curSprint > 0) {
                        sprintLengths.push(curSprint);
                        curSprint = 0;
                    }
                }
            }
            if (curSprint > 0) sprintLengths.push(curSprint);
            if (curDip > 0) dipLengths.push(curDip);

            const avgSprint = sprintLengths.length > 0
                ? (sprintLengths.reduce((a, b) => a + b, 0) / sprintLengths.length)
                : 1.8;
            const avgDip = dipLengths.length > 0
                ? (dipLengths.reduce((a, b) => a + b, 0) / dipLengths.length)
                : 1.2;

            // Window Focus Purity respecting active weighting mode (⏱️ Focus Time vs 🖱️ Raw Visits)
            const useDwell = mindMetricMode === 'dwell';
            const totalWinMetric = useDwell
                ? dailyTotalDwell.reduce((a, b) => a + b, 0)
                : dailyTotals.reduce((a, b) => a + b, 0);
            const totalDeepMetric = useDwell
                ? dailyDeepFocusDwell.reduce((a, b) => a + b, 0)
                : dailyDeepFocusHits.reduce((a, b) => a + b, 0);

            const safeWinMetric = Math.max(1, totalWinMetric);
            const windowFocusPurity = Math.round((totalDeepMetric / safeWinMetric) * 100);

            const todayMetricDenom = useDwell ? dailyTotalDwell[daysCount - 1] : todayRaw;
            const todayMetricDeep = useDwell ? dailyDeepFocusDwell[daysCount - 1] : dailyDeepFocusHits[daysCount - 1];
            const todayFocusShare = todayMetricDenom > 0
                ? (todayMetricDeep / todayMetricDenom)
                : (totalDeepMetric / safeWinMetric);

            // Classify each day's phase for the Refractory Wave Oscilloscope
            const dayPhases = [];
            const dailyDeepForTooltip = [];
            for (let i = 0; i < daysCount; i++) {
                const val = effectiveTotals[i];
                const rawVal = dailyTotals[i];
                const dFocus = useDwell
                    ? (dailyTotalDwell[i] > 0 ? dailyDeepFocusDwell[i] / dailyTotalDwell[i] : windowFocusPurity / 100)
                    : (rawVal > 0 ? dailyDeepFocusHits[i] / rawVal : windowFocusPurity / 100);
                dailyDeepForTooltip.push(Math.round(dFocus * rawVal));

                if (val >= 1.22 * median) {
                    dayPhases.push(dFocus >= 0.40 ? 'sprint' : 'media');
                } else if (val <= 0.76 * median) {
                    dayPhases.push('dip');
                } else {
                    dayPhases.push('steady');
                }
            }

            let activeStreakDays = 1;
            const todayAboveMedian = paceAdjustedToday >= median;
            for (let i = daysCount - 2; i >= firstActiveIdx; i--) {
                if ((effectiveTotals[i] >= median) === todayAboveMedian) {
                    activeStreakDays++;
                } else {
                    break;
                }
            }

            let liveMode = 'steady';
            if (paceAdjustedToday >= 1.22 * median || paceMomentum >= 35) {
                liveMode = todayFocusShare >= 0.38 ? 'sprint' : 'media';
            } else if (expectedShareByNow >= 0.22 && (paceAdjustedToday <= 0.76 * median || paceMomentum <= -25)) {
                liveMode = 'dip';
            }
            cognitiveRhythmMode = liveMode === 'media' ? 'steady' : liveMode;

            // Update Rhythm DOM Telemetry
            const momentumEl = document.getElementById('rhythm-momentum');
            const focusPurityEl = document.getElementById('rhythm-focus-purity');
            const sprintLenEl = document.getElementById('rhythm-sprint-len');
            const dipLenEl = document.getElementById('rhythm-dip-len');
            const phasePill = document.getElementById('rhythm-status-pill');
            const phaseLabel = document.getElementById('rhythm-phase-label');
            const streakBadge = document.getElementById('rhythm-streak-badge');
            const insightText = document.getElementById('rhythm-insight-text');

            if (momentumEl) {
                momentumEl.textContent = `${paceMomentum >= 0 ? '+' : ''}${paceMomentum}%`;
                momentumEl.style.color = paceMomentum >= 0 ? '#34D399' : '#38BDF8';
            }
            if (focusPurityEl) {
                focusPurityEl.textContent = `${windowFocusPurity}%`;
                focusPurityEl.style.color = windowFocusPurity >= 50 ? '#10B981' : '#C4B5FD';
            }
            if (sprintLenEl) sprintLenEl.textContent = `${avgSprint.toFixed(1)}d`;
            if (dipLenEl) dipLenEl.textContent = `${avgDip.toFixed(1)}d`;

            const metricTag = useDwell ? 'focus-time purity' : 'visit purity';
            const paceNote = `${todayRaw.toLocaleString()} visits today (${paceAdjustedToday.toLocaleString()} pace-projected)`;
            if (liveMode === 'sprint') {
                if (phasePill) phasePill.className = 'rhythm-status-pill sprint';
                if (phaseLabel) phaseLabel.textContent = '⚡ Hyperfocus Sprint';
                if (streakBadge) streakBadge.textContent = `Day ${activeStreakDays} of Sprint`;
                if (insightText) {
                    const remaining = Math.max(0.5, avgSprint - activeStreakDays + 0.5).toFixed(1);
                    insightText.textContent = `Deep-focus surge active: ${paceNote}, ${Math.round(todayFocusShare * 100)}% ${metricTag}. Your sprints average ${avgSprint.toFixed(1)}d—expect a recharge dip in ~${remaining}d.`;
                }
            } else if (liveMode === 'media') {
                if (phasePill) phasePill.className = 'rhythm-status-pill media';
                if (phaseLabel) phaseLabel.textContent = '🍿 High-Volume Stream Flow';
                if (streakBadge) streakBadge.textContent = `Day ${activeStreakDays} Active`;
                if (insightText) {
                    insightText.textContent = `High click velocity (${paceNote}), led by leisure & social feeds (${100 - Math.round(todayFocusShare * 100)}% non-focus)—low cognitive burnout risk.`;
                }
            } else if (liveMode === 'dip') {
                if (phasePill) phasePill.className = 'rhythm-status-pill dip';
                if (phaseLabel) phaseLabel.textContent = todayFocusShare >= 0.52 ? '🎯 Surgical Low-Tab Focus' : '🌊 Refractory Recovery';
                if (streakBadge) streakBadge.textContent = todayFocusShare >= 0.52 ? `High Purity (${Math.round(todayFocusShare * 100)}%)` : `Day ${activeStreakDays} of Cooldown`;
                if (insightText) {
                    insightText.textContent = todayFocusShare >= 0.52
                        ? `Low browser tab volume (${paceNote}) with ${Math.round(todayFocusShare * 100)}% ${metricTag}—typical of deep external IDE / desktop AI sessions with surgical web lookups.`
                        : `Post-sprint neural consolidation (${paceNote}). Cooldown troughs average ${avgDip.toFixed(1)}d before the next research spike.`;
                }
            } else {
                if (phasePill) phasePill.className = 'rhythm-status-pill steady';
                if (phaseLabel) phaseLabel.textContent = '⚖️ Equilibrium Flow';
                if (streakBadge) streakBadge.textContent = `Baseline Rhythm (${median}/d)`;
                if (insightText) {
                    insightText.textContent = `Sustainable pace near your ${median.toLocaleString()}/day baseline (${paceNote} • ${windowFocusPurity}% ${metricTag}).`;
                }
            }

            // Sync 6-Category Mind HUD over active mindTimeRange & mindMetricMode
            syncMindHudSpectrum();

            // Populate Weekly Wrapped Studio Telemetry (respecting ⏱️ Focus Time vs 🖱️ Visits!)
            const weekDenom = Math.max(1, useDwell ? thisWeekDwell : thisWeekVisits);
            const weekCatShares = {};
            for (const cat of CATEGORY_ORDER) {
                const v = useDwell ? thisWeekCatDwell[cat] : thisWeekCatHits[cat];
                weekCatShares[cat] = (thisWeekVisits > 0)
                    ? (v / weekDenom)
                    : (cognitiveActivityDistribution[cat] || (1 / CATEGORY_ORDER.length));
            }
            const wowDeltaPct = prevWeekVisits > 0
                ? Math.round(((thisWeekVisits - prevWeekVisits) / prevWeekVisits) * 100)
                : null;
            const weekFocusPurity = thisWeekVisits > 0
                ? Math.round(((useDwell ? thisWeekDeepDwell : thisWeekDeepHits) / weekDenom) * 100)
                : windowFocusPurity;

            weeklyWrappedStats = {
                thisWeekVisits,
                thisWeekFocusStr: formatFocusDuration(thisWeekDwell),
                prevWeekVisits,
                wowDeltaPct,
                focusPurityPct: weekFocusPurity,
                liveMode,
                phaseText: phaseLabel ? phaseLabel.textContent : '⚖️ Equilibrium Flow',
                streakText: streakBadge ? streakBadge.textContent : `Baseline (${median}/d)`,
                avgSprintStr: `${avgSprint.toFixed(1)}d`,
                avgDipStr: `${avgDip.toFixed(1)}d`,
                catShares: weekCatShares,
                topDomains: weeklyWrappedStats?.topDomains || []
            };

            liveRhythmVisualMode = liveMode;
            syncChronosOrreryWithData();

            rhythmWaveSeries = {
                daysCount,
                dailyTotals,
                effectiveTotals,
                dailyDeepFocus: dailyDeepForTooltip,
                dailyTotalDwell,
                dailyDeepFocusDwell,
                dayPhases,
                dayDates,
                median
            };
            renderRhythmWaveCanvas();

        } catch (err) {
            console.error('[ChronosDashboard] Cognitive Rhythm v2 error:', err);
        }
    }

    /**
     * Renders the interactive Sprint-Dip Refractory Wave Oscilloscope inside #rhythm-meter-card.
     * Clicking any peak/trough day filters the Browsing Chronicle to that exact calendar date!
     */
    function renderRhythmWaveCanvas() {
        const waveCanvas = document.getElementById('rhythm-wave-canvas');
        if (!waveCanvas || !rhythmWaveSeries) return;

        const rect = waveCanvas.getBoundingClientRect();
        const w = rect.width || waveCanvas.clientWidth;
        const h = rect.height || waveCanvas.clientHeight;
        if (w <= 0 || h <= 0) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (waveCanvas.width !== Math.round(w * dpr) || waveCanvas.height !== Math.round(h * dpr)) {
            waveCanvas.width = Math.round(w * dpr);
            waveCanvas.height = Math.round(h * dpr);
        }

        const ctx = waveCanvas.getContext('2d');
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const { daysCount, dailyTotals, effectiveTotals, dayPhases, dayDates, median } = rhythmWaveSeries;
        const padX = 10;
        const padTop = 9;
        const padBottom = 8;
        const plotW = Math.max(10, w - padX * 2);
        const plotH = Math.max(10, h - padTop - padBottom);

        const maxVal = Math.max(median * 1.6, ...effectiveTotals, ...dailyTotals, 5);
        const toX = (i) => padX + (daysCount > 1 ? (i / (daysCount - 1)) * plotW : plotW * 0.5);
        const toY = (val) => padTop + plotH - Math.min(1, Math.max(0, val / maxVal)) * plotH;

        // Highlight active single-day filter if matching a day in the wave
        for (let i = 0; i < daysCount; i++) {
            const dd = dayDates[i];
            if (startDateFilter === dd.startTs && endDateFilter === dd.endTs) {
                const sx = toX(i);
                ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
                ctx.fillRect(sx - Math.max(4, plotW / daysCount * 0.5), 0, Math.max(8, plotW / daysCount), h);
            }
        }

        // Median Baseline dashed line
        const medY = toY(median);
        ctx.save();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(padX, medY);
        ctx.lineTo(w - padX, medY);
        ctx.stroke();
        ctx.restore();

        // Build smooth cubic spline points using effectiveTotals
        const pts = [];
        for (let i = 0; i < daysCount; i++) {
            pts.push({ x: toX(i), y: toY(effectiveTotals[i]), phase: dayPhases[i] });
        }

        if (pts.length > 1) {
            // Area gradient under the Refractory Wave
            const grad = ctx.createLinearGradient(0, padTop, 0, h);
            grad.addColorStop(0, 'rgba(52, 211, 153, 0.30)');
            grad.addColorStop(0.55, 'rgba(129, 140, 248, 0.14)');
            grad.addColorStop(1, 'rgba(56, 189, 248, 0.02)');

            ctx.beginPath();
            ctx.moveTo(pts[0].x, h - 2);
            ctx.lineTo(pts[0].x, pts[0].y);
            for (let i = 0; i < pts.length - 1; i++) {
                const xc = (pts[i].x + pts[i + 1].x) * 0.5;
                const yc = (pts[i].y + pts[i + 1].y) * 0.5;
                ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
            }
            ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
            ctx.lineTo(pts[pts.length - 1].x, h - 2);
            ctx.closePath();
            ctx.fillStyle = grad;
            ctx.fill();

            // Glowing Wave Stroke
            const strokeGrad = ctx.createLinearGradient(padX, 0, w - padX, 0);
            strokeGrad.addColorStop(0, '#6366F1');
            strokeGrad.addColorStop(0.6, '#38BDF8');
            strokeGrad.addColorStop(1, '#10B981');

            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let i = 0; i < pts.length - 1; i++) {
                const xc = (pts[i].x + pts[i + 1].x) * 0.5;
                const yc = (pts[i].y + pts[i + 1].y) * 0.5;
                ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
            }
            ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
            ctx.strokeStyle = strokeGrad;
            ctx.lineWidth = 1.9;
            ctx.stroke();
        }

        // Phase Node Dots
        const phaseColors = {
            sprint: '#10B981',
            media: '#F472B6',
            steady: '#A78BFA',
            dip: '#38BDF8'
        };

        const stepStride = daysCount > 35 ? 2 : 1;
        for (let i = 0; i < pts.length; i++) {
            const isLast = i === pts.length - 1;
            const isHovered = i === hoveredRhythmDayIdx;
            if (!isLast && !isHovered && (i % stepStride !== 0) && pts[i].phase === 'steady') continue;

            const col = phaseColors[pts[i].phase] || '#A78BFA';
            const r = isHovered ? 4.3 : (isLast ? 3.8 : 2.3);

            if (isLast || isHovered) {
                ctx.beginPath();
                ctx.arc(pts[i].x, pts[i].y, r + 3.5, 0, Math.PI * 2);
                ctx.fillStyle = isHovered ? 'rgba(255, 255, 255, 0.22)' : 'rgba(16, 185, 129, 0.26)';
                ctx.fill();
            }

            ctx.beginPath();
            ctx.arc(pts[i].x, pts[i].y, r, 0, Math.PI * 2);
            ctx.fillStyle = isHovered ? '#FFFFFF' : col;
            ctx.fill();
        }

        ctx.restore();
    }


    // ----------------------------------------------------
    // PRIVACY-SAFE DUAL-LENS 2D MIND OBSERVATORY ENGINE
    // Lens 1 (Default): ⚡ Thought Loom (Entry Spark -> Cognitive Hub -> Session Fate)
    // Lens 2: 🌊 Focus Horizon (Multi-Month 6-Category Stream & Focus Purity Crest)
    // 100% Domain-Free on Canvas • Event-Driven (0% Idle CPU) • Engaged Dwell Time Weighting
    // ----------------------------------------------------

    let cognitiveRhythmMode = 'steady';
    let liveRhythmVisualMode = 'steady';
    let weeklyWrappedStats = null;
    let observatoryPhase = 0.25; // Crisp static accent highlight position when idle (0 FPS drain)

    let cognitiveActivityDistribution = {
        'Tech & Learning': 0.30,
        'News & World': 0.14,
        'Search Engines': 0.20,
        'Entertainment': 0.16,
        'Social & Forums': 0.10,
        'Shopping & Life': 0.10
    };

    let mindCanvas = null;
    let observatoryData = null; // { minDayOrd, maxDayOrd, daysMap: Map<ord, {hits,dwell,searches,hourly}>, sessions, rulesSig }
    let observatoryBuildPromise = null;
    let observatoryHitRegions = []; // Interactive 2D hit targets for hover & click
    let hoveredObservatoryHit = null;
    let hudHoveredCategory = null;

    const MAX_VISIT_DWELL_SEC = 600; // Cap single-tab engaged attention at 10 minutes so idle open tabs never fake hours of focus

    const prefersReducedMotionQuery = window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : { matches: false };

    const LOOM_SPARK_META = {
        search: { id: 'search', label: '🔍 Search Spark', short: 'Search', color: '#38BDF8', rgb: '56, 189, 248' },
        social: { id: 'social', label: '💬 Social / Forum', short: 'Social/X', color: '#F472B6', rgb: '244, 114, 182' },
        direct: { id: 'direct', label: '⚡ Direct / Local Tool', short: 'Direct/Tool', color: '#A78BFA', rgb: '167, 139, 250' }
    };

    const LOOM_FATE_META = {
        focus: { id: 'focus', label: '🔥 Deep Focus Chain', short: 'Focus Chain', color: '#10B981', rgb: '16, 185, 129' },
        lookup: { id: 'lookup', label: '🎯 Surgical Lookup', short: 'Lookup', color: '#60A5FA', rgb: '96, 165, 250' },
        drift: { id: 'drift', label: '🍿 Tangential Drift', short: 'Drift', color: '#FB7185', rgb: '251, 113, 133' }
    };

    const SPARK_KEYS = ['direct', 'search', 'social'];
    const FATE_KEYS = ['focus', 'lookup', 'drift'];

    function estimateTerminalVisitDwellSec(catIdx) {
        // Honest conservative terminal-page dwell when leaving Chrome (e.g., returning to IDE / Desktop AI / closing tab)
        const cat = CATEGORY_ORDER[catIdx];
        if (cat === 'Search Engines') return 35;
        if (cat === 'Tech & Learning' || cat === 'News & World') return 150; // 2.5m
        if (cat === 'Entertainment') return 180; // 3.0m
        return 75; // 1.25m for Social / Shopping terminal page
    }

    function computeRulesSignature() {
        const base = 'cls_v22';
        if (!customCategoryRules || customCategoryRules.length === 0) return `${base}::default`;
        return `${base}::` + customCategoryRules.map(r => `${r.patternLower}|${r.scope}|${r.category}`).join(';;');
    }

    function encodeCompactVisitEvent(r) {
        const cat = classifyVisit(r);
        let cIdx = CATEGORY_ORDER.indexOf(cat);
        if (cIdx < 0) cIdx = 5;

        const hasQ = Boolean(
            (r.searchQuery && r.searchQuery.trim()) ||
            (r.url && typeof extractSearchQuery === 'function' && extractSearchQuery(r.url))
        );
        const dom = (r.domain || '').toLowerCase().replace(/^www\./, '');
        let spCode = 0; // 0 = direct, 1 = search, 2 = social
        if (hasQ || cIdx === 2) {
            spCode = 1;
        } else if (
            cIdx === 4 ||
            dom === 'x.com' ||
            dom === 'twitter.com' ||
            dom === 't.co' ||
            dom.includes('reddit.com') ||
            dom === 'news.ycombinator.com'
        ) {
            spCode = 2;
        }

        return {
            ts: r.timestamp,
            c: cIdx,
            sp: spCode,
            q: hasQ ? 1 : 0
        };
    }

    function createEmptyDayRollup(includeHourly = false) {
        return {
            hits: [0, 0, 0, 0, 0, 0],
            dwell: [0, 0, 0, 0, 0, 0],
            searches: 0,
            hourly: includeHourly ? Array(24).fill(0) : null
        };
    }

    /**
     * Processes chronologically-sorted numeric visit events (`{ ts, c, sp, q }`) into
     * zero-domain daily rollups (`daysMap`) and privacy-safe session tuples (`sessionOut`).
     */
    function ingestCompactEventsIntoRollup(events, daysMap, sessionOut, recentCutoffOrd) {
        if (!events || events.length === 0) return;
        events.sort((a, b) => a.ts - b.ts);

        let clusterStart = 0;

        const flushCluster = (startIdx, endIdx) => {
            const n = endIdx - startIdx;
            if (n <= 0) return;

            const firstEv = events[startIdx];
            const sparkKey = SPARK_KEYS[firstEv.sp] || 'direct';
            const catDwell = [0, 0, 0, 0, 0, 0];
            const catHits = [0, 0, 0, 0, 0, 0];
            let totalDwellSec = 0;
            let focusDwellSec = 0;
            let focusHits = 0;
            let leisureHits = 0;
            let lateLeisureHits = 0;
            const halfOffset = Math.floor(n / 2);

            for (let i = startIdx; i < endIdx; i++) {
                const ev = events[i];
                let dwellSec = 0;
                if (i < endIdx - 1) {
                    const gapSec = Math.max(0, Math.round((events[i + 1].ts - ev.ts) / 1000));
                    dwellSec = Math.max(3, Math.min(MAX_VISIT_DWELL_SEC, gapSec));
                } else {
                    dwellSec = estimateTerminalVisitDwellSec(ev.c);
                }

                const ord = getLocalDayOrdinal(ev.ts);
                let dayRec = daysMap.get(ord);
                if (!dayRec) {
                    dayRec = createEmptyDayRollup(ord >= recentCutoffOrd);
                    daysMap.set(ord, dayRec);
                } else if (!dayRec.hourly && ord >= recentCutoffOrd) {
                    dayRec.hourly = Array(24).fill(0);
                }

                dayRec.hits[ev.c]++;
                dayRec.dwell[ev.c] += dwellSec;
                if (ev.q) dayRec.searches++;
                if (dayRec.hourly) {
                    dayRec.hourly[new Date(ev.ts).getHours()]++;
                }

                catHits[ev.c]++;
                catDwell[ev.c] += dwellSec;
                totalDwellSec += dwellSec;

                const catName = CATEGORY_ORDER[ev.c];
                const isDeep = Boolean(CATEGORY_META[catName] && CATEGORY_META[catName].isDeepFocus);
                if (isDeep) {
                    focusHits++;
                    focusDwellSec += dwellSec;
                } else {
                    leisureHits++;
                    if ((i - startIdx) >= halfOffset && (ev.c === 3 || ev.c === 4)) {
                        lateLeisureHits++;
                    }
                }
            }

            // Dominant hub weighted by engaged dwell time (de-emphasizing quick search hops when destination pages exist)
            let hubIdx = firstEv.c;
            let bestHubWeight = -1;
            const activeCats = catHits.filter(v => v > 0).length;
            for (let c = 0; c < 6; c++) {
                if (catHits[c] === 0) continue;
                const w = (c === 2 && n > 1 && activeCats > 1) ? catDwell[c] * 0.35 : catDwell[c];
                if (w > bestHubWeight) {
                    bestHubWeight = w;
                    hubIdx = c;
                }
            }

            const focusDwellRatio = focusDwellSec / Math.max(1, totalDwellSec);
            const focusHitRatio = focusHits / Math.max(1, n);
            const firstIsFocus = Boolean(CATEGORY_META[CATEGORY_ORDER[firstEv.c]]?.isDeepFocus);

            let fate = 'focus';
            if ((firstIsFocus && n >= 3 && lateLeisureHits >= 1 && (leisureHits / n) >= 0.42 && focusDwellRatio < 0.55) || focusDwellRatio < 0.42) {
                fate = 'drift';
            } else if (n <= 3 && totalDwellSec < 240 && focusHitRatio >= 0.45) {
                fate = 'lookup';
            } else {
                fate = 'focus';
            }

            sessionOut.push({
                dayOrd: getLocalDayOrdinal(firstEv.ts),
                spark: sparkKey,
                hub: CATEGORY_ORDER[hubIdx],
                fate,
                pages: n,
                dwellSec: totalDwellSec,
                focusPct: Math.round(focusDwellRatio * 100)
            });
        };

        for (let i = 1; i < events.length; i++) {
            if (events[i].ts - events[i - 1].ts > SESSION_GAP_MS) {
                flushCluster(clusterStart, i);
                clusterStart = i;
            }
        }
        flushCluster(clusterStart, events.length);
    }

    /**
     * Unified Pre-Midnight Daily & Session Rollup (`mindObservatoryCache_v3` in `db.meta`):
     * - Zero strings/domains retained in heap or stored in `db.meta` (100% privacy-safe & <4MB RAM on 180k visits).
     * - Cold build streams 6,000-row yielded slices so UI never freezes.
     * - Warm loads merge ONLY today's rows in <5ms, powering Trends, Rhythm, Mind & Insights with 0 table scans!
     */
    async function refreshMindObservatory(forceRebuild = false) {
        if (observatoryBuildPromise && !forceRebuild) return observatoryBuildPromise;

        const runBuild = async () => {
            try {
                const now = new Date();
                const todayMidnightTs = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
                const todayOrd = getLocalDayOrdinal(now.getTime());
                const recentCutoffOrd = todayOrd - 95;
                const rulesSig = computeRulesSignature();

                if (!forceRebuild && observatoryData && observatoryData.rulesSig === rulesSig && observatoryData.builtForMidnightTs === todayMidnightTs) {
                    const currentTotal = await db.visits.count();
                    if (observatoryData.builtTotalCount === currentTotal) {
                        return;
                    }
                }

                const countBeforeMidnight = await db.visits.where('timestamp').belowOrEqual(todayMidnightTs - 1).count();
                let cached = null;
                if (!forceRebuild) {
                    try {
                        const metaEntry = await db.meta.get('mindObservatoryCache_v3');
                        if (
                            metaEntry &&
                            metaEntry.value &&
                            metaEntry.value.beforeMidnightTs === todayMidnightTs &&
                            metaEntry.value.countBeforeMidnight === countBeforeMidnight &&
                            metaEntry.value.rulesSig === rulesSig
                        ) {
                            cached = metaEntry.value;
                        }
                    } catch (_) {}
                }

                const mergedDays = new Map();
                let mergedSessions = [];

                if (cached && Array.isArray(cached.days)) {
                    for (const dItem of cached.days) {
                        mergedDays.set(dItem.ord, {
                            hits: [...dItem.hits],
                            dwell: [...dItem.dwell],
                            searches: dItem.searches || 0,
                            hourly: dItem.hourly ? [...dItem.hourly] : null
                        });
                    }
                    mergedSessions = Array.isArray(cached.sessions) ? [...cached.sessions] : [];
                } else if (countBeforeMidnight > 0) {
                    const histDays = new Map();
                    const histSessions = [];

                    if (countBeforeMidnight <= 10000 || typeof db.visits.where('id')?.above !== 'function') {
                        const histRows = await db.visits.where('timestamp').belowOrEqual(todayMidnightTs - 1).toArray();
                        const compactEvents = [];
                        for (let i = 0; i < histRows.length; i++) {
                            const r = histRows[i];
                            if (r && r.timestamp) compactEvents.push(encodeCompactVisitEvent(r));
                        }
                        ingestCompactEventsIntoRollup(compactEvents, histDays, histSessions, recentCutoffOrd);
                    } else {
                        // Stream in gentle 6,000-row keyset slices, discarding strings/keywords[] immediately per chunk!
                        let lastId = 0;
                        const CHUNK = 6000;
                        const compactEvents = [];
                        while (true) {
                            const slice = await db.visits.where('id').above(lastId).limit(CHUNK).toArray();
                            if (!slice || slice.length === 0) break;
                            for (let i = 0; i < slice.length; i++) {
                                const r = slice[i];
                                if (r && r.timestamp && r.timestamp < todayMidnightTs) {
                                    compactEvents.push(encodeCompactVisitEvent(r));
                                }
                            }
                            lastId = slice[slice.length - 1].id;
                            await new Promise(res => setTimeout(res, 4));
                        }
                        ingestCompactEventsIntoRollup(compactEvents, histDays, histSessions, recentCutoffOrd);
                    }

                    const serializedDays = [];
                    for (const [ord, rec] of histDays.entries()) {
                        serializedDays.push({
                            ord,
                            hits: rec.hits,
                            dwell: rec.dwell,
                            searches: rec.searches,
                            hourly: ord >= recentCutoffOrd ? rec.hourly : null
                        });
                        mergedDays.set(ord, {
                            hits: [...rec.hits],
                            dwell: [...rec.dwell],
                            searches: rec.searches,
                            hourly: rec.hourly ? [...rec.hourly] : null
                        });
                    }
                    const cappedSessions = histSessions.slice(-6000);
                    mergedSessions = [...cappedSessions];

                    try {
                        await db.meta.put({
                            key: 'mindObservatoryCache_v3',
                            value: {
                                beforeMidnightTs: todayMidnightTs,
                                countBeforeMidnight,
                                rulesSig,
                                days: serializedDays,
                                sessions: cappedSessions
                            }
                        });
                        // Clean up legacy domain-containing v2 cache if present
                        if (typeof db.meta.delete === 'function') {
                            db.meta.delete('mindObservatoryCache_v2').catch(() => {});
                        }
                    } catch (_) {}
                }

                // Always merge today's live visits (>= todayMidnightTs)
                const todayVisits = await db.visits.where('timestamp').aboveOrEqual(todayMidnightTs).toArray();
                if (todayVisits.length > 0) {
                    const todayEvents = [];
                    for (let i = 0; i < todayVisits.length; i++) {
                        const r = todayVisits[i];
                        if (r && r.timestamp) todayEvents.push(encodeCompactVisitEvent(r));
                    }
                    ingestCompactEventsIntoRollup(todayEvents, mergedDays, mergedSessions, recentCutoffOrd);
                }

                let minDayOrd = todayOrd;
                for (const ord of mergedDays.keys()) {
                    if (ord < minDayOrd) minDayOrd = ord;
                }

                observatoryData = {
                    minDayOrd,
                    maxDayOrd: todayOrd,
                    daysMap: mergedDays,
                    sessions: mergedSessions,
                    rulesSig,
                    builtForMidnightTs: todayMidnightTs,
                    builtTotalCount: countBeforeMidnight + todayVisits.length
                };

                syncMindHudSpectrum();
                if (isMindTabActive) {
                    drawMindObservatoryCanvas();
                }
            } catch (err) {
                console.error('[ChronosDashboard] Mind Observatory rollup error:', err);
            } finally {
                observatoryBuildPromise = null;
            }
        };

        observatoryBuildPromise = runBuild();
        return observatoryBuildPromise;
    }

    function syncChronosOrreryWithData() {
        if (isMindTabActive) {
            drawMindObservatoryCanvas();
        }
    }

    function dayOrdinalToShortLabel(dayOrd, includeYear = false) {
        const dt = new Date(dayOrd * 86400000);
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        if (includeYear) {
            return `${months[dt.getUTCMonth()]} '${String(dt.getUTCFullYear()).slice(2)}`;
        }
        return `${months[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
    }

    function dayOrdinalToLocalBounds(startOrd, endOrd) {
        const sDt = new Date(startOrd * 86400000);
        const eDt = new Date(endOrd * 86400000);
        const sLocal = new Date(sDt.getUTCFullYear(), sDt.getUTCMonth(), sDt.getUTCDate(), 0, 0, 0, 0);
        const eLocal = new Date(eDt.getUTCFullYear(), eDt.getUTCMonth(), eDt.getUTCDate(), 23, 59, 59, 999);
        const fmtIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return {
            startTs: sLocal.getTime(),
            endTs: eLocal.getTime(),
            startIso: fmtIso(sLocal),
            endIso: fmtIso(eLocal)
        };
    }

    function drawObservatoryRoundedRect(ctx, x, y, w, h, r) {
        const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
        ctx.beginPath();
        ctx.moveTo(x + rad, y);
        ctx.lineTo(x + w - rad, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
        ctx.lineTo(x + w, y + h - rad);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
        ctx.lineTo(x + rad, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
        ctx.lineTo(x, y + rad);
        ctx.quadraticCurveTo(x, y, x + rad, y);
        ctx.closePath();
    }

    /**
     * LENS 2: 🌊 Focus Horizon (100% Privacy-Safe Multi-Month 6-Category Cognitive Stream & Focus Purity Crest)
     * Zero website names, zero domain names, zero URLs, and zero search queries ever rendered!
     */
    function drawFocusHorizonLens(ctx, x0, y0, w, h, phaseAngle = 0, recordHits = true) {
        const hitList = [];
        if (!observatoryData || !observatoryData.daysMap || observatoryData.daysMap.size === 0) {
            ctx.save();
            ctx.font = '600 12px Inter, system-ui, sans-serif';
            ctx.fillStyle = '#94A3B8';
            ctx.fillText('Synthesizing multi-month cognitive focus horizon...', x0 + 24, y0 + h * 0.48);
            ctx.restore();
            if (recordHits) observatoryHitRegions = hitList;
            return;
        }

        const todayOrd = observatoryData.maxDayOrd;
        const spanDays = mindTimeRange === 'all'
            ? Math.max(14, (todayOrd - observatoryData.minDayOrd) + 1)
            : Number(mindTimeRange);
        const startOrd = todayOrd - spanDays + 1;
        const binCount = Math.min(30, Math.max(12, spanDays <= 32 ? Math.min(spanDays, 24) : 26));
        const binWidthDays = spanDays / binCount;
        const useDwell = mindMetricMode === 'dwell';

        const binCatVals = CATEGORY_ORDER.map(() => new Array(binCount).fill(0));
        const binCatHits = CATEGORY_ORDER.map(() => new Array(binCount).fill(0));
        const binCatDwell = CATEGORY_ORDER.map(() => new Array(binCount).fill(0));
        const binTotals = new Array(binCount).fill(0);
        const binDeepVals = new Array(binCount).fill(0);
        const binOrds = [];

        for (let b = 0; b < binCount; b++) {
            const bStart = Math.round(startOrd + b * binWidthDays);
            const bEnd = b === binCount - 1 ? todayOrd : Math.max(bStart, Math.round(startOrd + (b + 1) * binWidthDays) - 1);
            binOrds.push({ startOrd: bStart, endOrd: Math.min(todayOrd, bEnd) });
        }

        let grandTotal = 0;
        let grandDeep = 0;

        for (const [ord, dayRec] of observatoryData.daysMap.entries()) {
            if (ord < startOrd || ord > todayOrd) continue;
            const bIdx = Math.min(binCount - 1, Math.max(0, Math.floor((ord - startOrd) / binWidthDays)));
            for (let cIdx = 0; cIdx < CATEGORY_ORDER.length; cIdx++) {
                const hits = dayRec.hits[cIdx] || 0;
                const dwell = dayRec.dwell[cIdx] || 0;
                const val = useDwell ? dwell : hits;
                binCatHits[cIdx][bIdx] += hits;
                binCatDwell[cIdx][bIdx] += dwell;
                binCatVals[cIdx][bIdx] += val;
                binTotals[bIdx] += val;
                grandTotal += val;
                if (CATEGORY_META[CATEGORY_ORDER[cIdx]].isDeepFocus) {
                    binDeepVals[bIdx] += val;
                    grandDeep += val;
                }
            }
        }

        if (grandTotal <= 0) {
            ctx.save();
            ctx.font = '600 12px Inter, system-ui, sans-serif';
            ctx.fillStyle = '#94A3B8';
            ctx.fillText('No cognitive activity recorded in this timeframe.', x0 + 24, y0 + h * 0.48);
            ctx.restore();
            if (recordHits) observatoryHitRegions = hitList;
            return;
        }

        const topPad = y0 + 24;
        const bottomAxisH = 22;
        const rightLegendW = Math.min(82, Math.max(60, w * 0.13));
        const plotLeft = x0 + 16;
        const plotRight = x0 + w - rightLegendW - 8;
        const plotW = Math.max(80, plotRight - plotLeft);
        const plotH = Math.max(70, h - (topPad - y0) - bottomAxisH);
        const centerY = topPad + plotH * 0.5;

        let maxBinTotal = 1;
        for (let b = 0; b < binCount; b++) {
            if (binTotals[b] > maxBinTotal) maxBinTotal = binTotals[b];
        }

        const focusCat = hudHoveredCategory || activeCategoryFilter || (activeHorizonFilter ? activeHorizonFilter.category : null);
        const binToX = (b) => plotLeft + (binCount > 1 ? (b / (binCount - 1)) * plotW : plotW * 0.5);
        const ordToX = (ord) => {
            if (spanDays <= 1) return plotLeft + plotW * 0.5;
            const t = (ord - startOrd) / (spanDays - 1);
            return plotLeft + Math.max(0, Math.min(1, t)) * plotW;
        };

        // Centered smooth streamgraph envelope (waist modulated softly by sqrt(volume) so quiet periods stay legible)
        const layerTopY = CATEGORY_ORDER.map(() => new Array(binCount).fill(centerY));
        const layerBotY = CATEGORY_ORDER.map(() => new Array(binCount).fill(centerY));

        for (let b = 0; b < binCount; b++) {
            const tot = binTotals[b];
            if (tot <= 0) continue;
            const ampRatio = 0.46 + 0.50 * Math.sqrt(tot / maxBinTotal);
            const colH = plotH * 0.88 * ampRatio;
            let curY = centerY - colH * 0.5;

            for (let cIdx = 0; cIdx < CATEGORY_ORDER.length; cIdx++) {
                const segH = (binCatVals[cIdx][b] / tot) * colH;
                layerTopY[cIdx][b] = curY;
                layerBotY[cIdx][b] = curY + segH;
                curY += segH;
            }
        }

        ctx.save();

        // Top Header Micro-Readout (Zero domains — purely aggregate Focus Purity & Metric Badge)
        const avgPurityPct = Math.round((grandDeep / Math.max(1, grandTotal)) * 100);
        ctx.font = '700 9.5px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#10B981';
        ctx.fillText(`⚡ ${avgPurityPct}% AVG FOCUS PURITY`, plotLeft, y0 + 14);
        ctx.font = '600 9px Inter, system-ui, sans-serif';
        ctx.fillStyle = 'rgba(148, 163, 184, 0.78)';
        const modeTag = useDwell ? '• ENGAGED FOCUS TIME HORIZON' : '• VISIT VOLUME HORIZON';
        ctx.fillText(modeTag, plotLeft + 136, y0 + 14);

        // 1. Gold >90D Rescued Vault Zone & Dashed "90D Chrome Cliff" Marker
        const cliffOrd = todayOrd - 90;
        if (cliffOrd > startOrd + 1 && cliffOrd < todayOrd) {
            const cliffX = ordToX(cliffOrd);
            const vaultGrad = ctx.createLinearGradient(plotLeft, 0, cliffX, 0);
            vaultGrad.addColorStop(0, 'rgba(245, 158, 11, 0.09)');
            vaultGrad.addColorStop(1, 'rgba(245, 158, 11, 0.02)');
            ctx.fillStyle = vaultGrad;
            ctx.fillRect(plotLeft, topPad - 2, cliffX - plotLeft, plotH + 4);

            ctx.save();
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.70)';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(cliffX, topPad - 2);
            ctx.lineTo(cliffX, topPad + plotH + 2);
            ctx.stroke();
            ctx.restore();

            ctx.font = '700 8.8px Inter, system-ui, sans-serif';
            ctx.fillStyle = '#FCD34D';
            const tagTxt = '🏛️ 90D RESCUED ←';
            const tagW = ctx.measureText(tagTxt).width;
            const tagX = Math.max(plotLeft + 4, Math.min(plotRight - tagW - 4, cliffX - tagW - 6));
            ctx.fillText(tagTxt, tagX, y0 + 14);
        }

        // 2. Subtle Time-Axis Grid & Date Labels
        const tickCount = 4;
        ctx.font = '600 9.5px Inter, system-ui, sans-serif';
        ctx.fillStyle = 'rgba(148, 163, 184, 0.78)';
        for (let t = 0; t <= tickCount; t++) {
            const frac = t / tickCount;
            const tx = plotLeft + frac * plotW;
            const ord = Math.round(startOrd + frac * (spanDays - 1));
            const lbl = t === tickCount ? 'Today' : dayOrdinalToShortLabel(ord, spanDays > 120);
            const tw = ctx.measureText(lbl).width;
            const lx = t === 0 ? tx : (t === tickCount ? tx - tw : tx - tw * 0.5);
            ctx.fillText(lbl, lx, topPad + plotH + 15);

            ctx.beginPath();
            ctx.moveTo(tx, topPad);
            ctx.lineTo(tx, topPad + plotH);
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
            ctx.lineWidth = 1;
            ctx.stroke();
        }

        const waveCenterFrac = (phaseAngle / (Math.PI * 2)) % 1;
        const hoveredHz = (recordHits && hoveredObservatoryHit && hoveredObservatoryHit.type === 'horizon')
            ? hoveredObservatoryHit.horizon
            : null;

        // 3. Draw 6 Smooth Centered Category Stream Layers
        for (let cIdx = 0; cIdx < CATEGORY_ORDER.length; cIdx++) {
            const cat = CATEGORY_ORDER[cIdx];
            const meta = CATEGORY_META[cat];
            const isLayerHovered = Boolean(hoveredHz && hoveredHz.category === cat);
            const isLayerActive = Boolean(
                (activeCategoryFilter === cat) ||
                (activeHorizonFilter && activeHorizonFilter.category === cat)
            );
            const isDimmed = Boolean(focusCat && focusCat !== cat && !isLayerHovered);

            ctx.beginPath();
            ctx.moveTo(binToX(0), layerTopY[cIdx][0]);
            for (let b = 0; b < binCount - 1; b++) {
                const xA = binToX(b);
                const xB = binToX(b + 1);
                const mx = (xA + xB) * 0.5;
                const my = (layerTopY[cIdx][b] + layerTopY[cIdx][b + 1]) * 0.5;
                ctx.quadraticCurveTo(xA, layerTopY[cIdx][b], mx, my);
            }
            ctx.lineTo(binToX(binCount - 1), layerTopY[cIdx][binCount - 1]);
            ctx.lineTo(binToX(binCount - 1), layerBotY[cIdx][binCount - 1]);
            for (let b = binCount - 1; b > 0; b--) {
                const xA = binToX(b);
                const xB = binToX(b - 1);
                const mx = (xA + xB) * 0.5;
                const my = (layerBotY[cIdx][b] + layerBotY[cIdx][b - 1]) * 0.5;
                ctx.quadraticCurveTo(xA, layerBotY[cIdx][b], mx, my);
            }
            ctx.lineTo(binToX(0), layerBotY[cIdx][0]);
            ctx.closePath();

            const baseAlpha = isDimmed ? 0.14 : ((isLayerHovered || isLayerActive) ? 0.78 : 0.54);
            const peakAlpha = isDimmed ? 0.20 : ((isLayerHovered || isLayerActive) ? 0.92 : 0.74);
            const grad = ctx.createLinearGradient(plotLeft, 0, plotRight, 0);
            grad.addColorStop(0, `rgba(${meta.rgb}, ${baseAlpha.toFixed(2)})`);
            grad.addColorStop(Math.max(0.05, Math.min(0.95, waveCenterFrac)), `rgba(${meta.rgb}, ${peakAlpha.toFixed(2)})`);
            grad.addColorStop(1, `rgba(${meta.rgb}, ${baseAlpha.toFixed(2)})`);
            ctx.fillStyle = grad;
            ctx.fill();

            // Crisp luminous upper crest along active layer
            if (!isDimmed) {
                ctx.beginPath();
                ctx.moveTo(binToX(0), layerTopY[cIdx][0]);
                for (let b = 0; b < binCount - 1; b++) {
                    const xA = binToX(b);
                    const xB = binToX(b + 1);
                    const mx = (xA + xB) * 0.5;
                    const my = (layerTopY[cIdx][b] + layerTopY[cIdx][b + 1]) * 0.5;
                    ctx.quadraticCurveTo(xA, layerTopY[cIdx][b], mx, my);
                }
                ctx.lineTo(binToX(binCount - 1), layerTopY[cIdx][binCount - 1]);
                ctx.strokeStyle = (isLayerHovered || isLayerActive) ? '#FFFFFF' : `rgba(${meta.rgb}, 0.85)`;
                ctx.lineWidth = (isLayerHovered || isLayerActive) ? 1.5 : 0.9;
                ctx.stroke();
            }
        }

        // 4. Hover Time-Slice Crosshair & Highlight Dot
        if (hoveredHz && typeof hoveredHz.binIdx === 'number') {
            const hx = binToX(hoveredHz.binIdx);
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(hx, topPad);
            ctx.lineTo(hx, topPad + plotH);
            ctx.stroke();
            ctx.restore();

            const cIdx = CATEGORY_ORDER.indexOf(hoveredHz.category);
            if (cIdx >= 0) {
                const hy = (layerTopY[cIdx][hoveredHz.binIdx] + layerBotY[cIdx][hoveredHz.binIdx]) * 0.5;
                ctx.beginPath();
                ctx.arc(hx, hy, 4, 0, Math.PI * 2);
                ctx.fillStyle = '#FFFFFF';
                ctx.fill();
            }
        }

        // 5. Right-Side Privacy-Safe Category Legend (Category Short Name + Aggregate % ONLY)
        const legX = plotRight + 10;
        const legStepY = Math.max(16, plotH / CATEGORY_ORDER.length);
        for (let cIdx = 0; cIdx < CATEGORY_ORDER.length; cIdx++) {
            const cat = CATEGORY_ORDER[cIdx];
            const meta = CATEGORY_META[cat];
            const catSum = binCatVals[cIdx].reduce((a, b) => a + b, 0);
            const pct = Math.round((catSum / Math.max(1, grandTotal)) * 100);
            const ly = topPad + (cIdx + 0.5) * legStepY;
            const isHi = Boolean((hoveredHz && hoveredHz.category === cat) || activeCategoryFilter === cat);

            ctx.beginPath();
            ctx.arc(legX + 4, ly, 3.2, 0, Math.PI * 2);
            ctx.fillStyle = meta.color;
            ctx.fill();

            ctx.font = isHi ? '700 9.5px Inter, system-ui, sans-serif' : '600 9px Inter, system-ui, sans-serif';
            ctx.fillStyle = isHi ? '#FFFFFF' : '#CBD5E1';
            ctx.fillText(`${meta.short} ${pct}%`, legX + 11, ly + 3);

            if (recordHits) {
                hitList.push({
                    type: 'category-pill',
                    rect: { x: legX - 2, y: ly - legStepY * 0.45, w: rightLegendW, h: legStepY * 0.9 },
                    category: cat
                });
            }
        }

        // 6. Build Fine-Grained 2D Hit Cells Across Time Bins x Category Stream Bands
        if (recordHits) {
            const colStepW = binCount > 1 ? plotW / (binCount - 1) : plotW;
            for (let b = 0; b < binCount; b++) {
                const cx = binToX(b);
                const rx = b === 0 ? plotLeft : cx - colStepW * 0.5;
                const rw = (b === 0 || b === binCount - 1) ? colStepW * 0.5 : colStepW;
                const tot = binTotals[b];
                if (tot <= 0) continue;

                const ordSpan = binOrds[b];
                const bounds = dayOrdinalToLocalBounds(ordSpan.startOrd, ordSpan.endOrd);
                const spanLabel = ordSpan.startOrd === ordSpan.endOrd
                    ? dayOrdinalToShortLabel(ordSpan.startOrd, spanDays > 180)
                    : `${dayOrdinalToShortLabel(ordSpan.startOrd)} – ${dayOrdinalToShortLabel(ordSpan.endOrd)}`;
                const binPurityPct = Math.round((binDeepVals[b] / Math.max(1, tot)) * 100);

                for (let cIdx = 0; cIdx < CATEGORY_ORDER.length; cIdx++) {
                    const yTop = layerTopY[cIdx][b];
                    const yBot = layerBotY[cIdx][b];
                    const bandH = yBot - yTop;
                    if (bandH < 2) continue;
                    const cat = CATEGORY_ORDER[cIdx];
                    const catSharePct = Math.round((binCatVals[cIdx][b] / Math.max(1, tot)) * 100);

                    hitList.push({
                        type: 'horizon',
                        rect: { x: rx, y: yTop, w: Math.max(6, rw), h: bandH },
                        horizon: {
                            id: `hz:${b}:${cat}`,
                            binIdx: b,
                            category: cat,
                            spanLabel,
                            sharePct: catSharePct,
                            binPurityPct,
                            hits: binCatHits[cIdx][b],
                            dwellSec: binCatDwell[cIdx][b],
                            label: `${CATEGORY_META[cat].short} (${spanLabel})`,
                            ...bounds
                        }
                    });
                }
            }
            observatoryHitRegions = hitList;
        }

        ctx.restore();
    }

    /**
     * LENS 1 (DEFAULT): ⚡ Causal Thought Loom (2D Alluvial / Sankey: Entry Spark -> Cognitive Hub -> Session Fate)
     * 100% Domain-Free • Supports Engaged Focus Time (`dwell`) or Session Count (`hits`) weighting!
     */
    function drawThoughtLoomLens(ctx, x0, y0, w, h, phaseAngle = 0, recordHits = true) {
        const hitList = [];
        if (!observatoryData || observatoryData.sessions.length === 0) {
            ctx.save();
            ctx.font = '600 12px Inter, system-ui, sans-serif';
            ctx.fillStyle = '#94A3B8';
            ctx.fillText('Analyzing causal session flows...', x0 + 24, y0 + h * 0.48);
            ctx.restore();
            if (recordHits) observatoryHitRegions = hitList;
            return;
        }

        const todayOrd = observatoryData.maxDayOrd;
        const minAllowedOrd = mindTimeRange === 'all'
            ? observatoryData.minDayOrd
            : (todayOrd - Number(mindTimeRange) + 1);

        const sessions = observatoryData.sessions.filter(s => s.dayOrd >= minAllowedOrd && s.dayOrd <= todayOrd);
        if (sessions.length === 0) {
            ctx.save();
            ctx.font = '600 12px Inter, system-ui, sans-serif';
            ctx.fillStyle = '#94A3B8';
            ctx.fillText('No browsing sessions recorded in this timeframe.', x0 + 24, y0 + h * 0.48);
            ctx.restore();
            if (recordHits) observatoryHitRegions = hitList;
            return;
        }

        const useDwell = mindMetricMode === 'dwell';
        const sparkWeight = { search: 0, social: 0, direct: 0 };
        const sparkSessCnt = { search: 0, social: 0, direct: 0 };
        const hubWeight = {};
        const hubSessCnt = {};
        for (const c of CATEGORY_ORDER) {
            hubWeight[c] = 0;
            hubSessCnt[c] = 0;
        }
        const fateWeight = { focus: 0, lookup: 0, drift: 0 };
        const fateSessCnt = { focus: 0, lookup: 0, drift: 0 };
        const linksSH = new Map(); // `${spark}|${hub}` -> { weight, sessCount, dwellSec }
        const linksHF = new Map(); // `${hub}|${fate}` -> { weight, sessCount, dwellSec }

        let totalWeight = 0;
        const totalSess = sessions.length;

        for (const s of sessions) {
            const sp = LOOM_SPARK_META[s.spark] ? s.spark : 'direct';
            const hb = CATEGORY_META[s.hub] ? s.hub : 'Shopping & Life';
            const ft = LOOM_FATE_META[s.fate] ? s.fate : 'focus';
            const dw = Math.max(15, s.dwellSec || (s.pages || 1) * 60);
            const wt = useDwell ? dw : 1;

            totalWeight += wt;
            sparkWeight[sp] += wt;
            sparkSessCnt[sp]++;
            hubWeight[hb] += wt;
            hubSessCnt[hb]++;
            fateWeight[ft] += wt;
            fateSessCnt[ft]++;

            const k1 = `${sp}|${hb}`;
            const cur1 = linksSH.get(k1) || { weight: 0, sessCount: 0, dwellSec: 0 };
            cur1.weight += wt;
            cur1.sessCount++;
            cur1.dwellSec += dw;
            linksSH.set(k1, cur1);

            const k2 = `${hb}|${ft}`;
            const cur2 = linksHF.get(k2) || { weight: 0, sessCount: 0, dwellSec: 0 };
            cur2.weight += wt;
            cur2.sessCount++;
            cur2.dwellSec += dw;
            linksHF.set(k2, cur2);
        }

        const safeTotalWeight = Math.max(1, totalWeight);
        // Clean full-canvas geometry (HUD now lives outside canvas wrapper, so 0 overlap!)
        const topY = y0 + 24;
        const availH = Math.max(70, h - 34);
        const nodeW = 12;
        const padX = Math.min(24, w * 0.04);
        const leftX = x0 + padX;
        const midX = x0 + w * 0.5 - nodeW * 0.5;
        const rightX = x0 + w - padX - nodeW;

        const layoutColumn = (items, colX) => {
            const active = items.filter(it => it.weight > 0);
            const gap = active.length > 1 ? Math.min(8, Math.max(3, availH * 0.04)) : 0;
            const totalGap = gap * Math.max(0, active.length - 1);
            const scaleH = Math.max(20, availH - totalGap);

            let curY = topY;
            const nodes = {};
            for (const it of active) {
                const nh = Math.max(8, (it.weight / safeTotalWeight) * scaleH);
                nodes[it.id] = {
                    ...it,
                    x: colX,
                    y: curY,
                    w: nodeW,
                    h: nh,
                    inOffset: 0,
                    outOffset: 0
                };
                curY += nh + gap;
            }
            return nodes;
        };

        const colSparks = layoutColumn(
            ['search', 'social', 'direct'].map(k => ({
                id: k,
                label: LOOM_SPARK_META[k].label,
                short: LOOM_SPARK_META[k].short,
                color: LOOM_SPARK_META[k].color,
                rgb: LOOM_SPARK_META[k].rgb,
                weight: sparkWeight[k],
                sessCount: sparkSessCnt[k]
            })),
            leftX
        );

        const colHubs = layoutColumn(
            CATEGORY_ORDER.map(cat => ({
                id: cat,
                label: CATEGORY_META[cat].lobe,
                short: CATEGORY_META[cat].short,
                color: CATEGORY_META[cat].color,
                rgb: CATEGORY_META[cat].rgb,
                weight: hubWeight[cat],
                sessCount: hubSessCnt[cat]
            })),
            midX
        );

        const colFates = layoutColumn(
            ['focus', 'lookup', 'drift'].map(k => ({
                id: k,
                label: LOOM_FATE_META[k].label,
                short: LOOM_FATE_META[k].short,
                color: LOOM_FATE_META[k].color,
                rgb: LOOM_FATE_META[k].rgb,
                weight: fateWeight[k],
                sessCount: fateSessCnt[k]
            })),
            rightX
        );

        const focusCat = hudHoveredCategory || activeCategoryFilter;
        const pulseT = (phaseAngle / (Math.PI * 2)) % 1;

        ctx.save();

        // Column Headers
        ctx.font = '700 9px Inter, system-ui, sans-serif';
        ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
        ctx.fillText('1. ENTRY SPARK', leftX, y0 + 14);
        const h2Txt = useDwell ? '2. COGNITIVE HUB (FOCUS TIME)' : '2. COGNITIVE HUB (SESSIONS)';
        ctx.fillText(h2Txt, midX + nodeW * 0.5 - ctx.measureText(h2Txt).width * 0.5, y0 + 14);
        const h3Txt = '3. SESSION FATE';
        ctx.fillText(h3Txt, rightX + nodeW - ctx.measureText(h3Txt).width, y0 + 14);

        const drawRibbon = (srcNode, dstNode, linkStat, filterDesc) => {
            if (!srcNode || !dstNode || !linkStat || linkStat.weight <= 0) return;
            const sh = (linkStat.weight / srcNode.weight) * srcNode.h;
            const dh = (linkStat.weight / dstNode.weight) * dstNode.h;
            const sy0 = srcNode.y + srcNode.outOffset;
            const dy0 = dstNode.y + dstNode.inOffset;
            srcNode.outOffset += sh;
            dstNode.inOffset += dh;

            const sx = srcNode.x + srcNode.w;
            const dx = dstNode.x;
            const cx1 = sx + (dx - sx) * 0.46;
            const cx2 = sx + (dx - sx) * 0.54;

            const isHovered = Boolean(
                recordHits && hoveredObservatoryHit &&
                hoveredObservatoryHit.loom &&
                hoveredObservatoryHit.loom.id === filterDesc.id
            );
            const isActive = Boolean(activeLoomFilter && activeLoomFilter.id === filterDesc.id);
            const hubCat = filterDesc.hub;
            const dimmed = Boolean(
                (focusCat && hubCat && hubCat !== focusCat && !isHovered && !isActive) ||
                (activeLoomFilter && !isActive && !isHovered)
            );

            const baseAlpha = (isHovered || isActive) ? 0.72 : (dimmed ? 0.08 : 0.34);
            const grad = ctx.createLinearGradient(sx, 0, dx, 0);
            grad.addColorStop(0, `rgba(${srcNode.rgb}, ${baseAlpha.toFixed(2)})`);
            grad.addColorStop(1, `rgba(${dstNode.rgb}, ${baseAlpha.toFixed(2)})`);

            ctx.beginPath();
            ctx.moveTo(sx, sy0);
            ctx.bezierCurveTo(cx1, sy0, cx2, dy0, dx, dy0);
            ctx.lineTo(dx, dy0 + dh);
            ctx.bezierCurveTo(cx2, dy0 + dh, cx1, sy0 + sh, sx, sy0 + sh);
            ctx.closePath();
            ctx.fillStyle = grad;
            ctx.fill();

            // Subtle energy bead (animated ONLY inside Weekly GIF Studio; static accent on idle dashboard)
            if (!recordHits && !dimmed && linkStat.weight >= safeTotalWeight * 0.05) {
                const t = pulseT;
                const inv = 1 - t;
                const mySrc = sy0 + sh * 0.5;
                const myDst = dy0 + dh * 0.5;
                const bx = inv * inv * inv * sx + 3 * inv * inv * t * cx1 + 3 * inv * t * t * cx2 + t * t * t * dx;
                const by = inv * inv * inv * mySrc + 3 * inv * inv * t * mySrc + 3 * inv * t * t * myDst + t * t * t * myDst;

                ctx.beginPath();
                ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
                ctx.fill();
            }

            if (recordHits) {
                const midRibbonY = (sy0 + sh * 0.5 + dy0 + dh * 0.5) * 0.5;
                const bandH = Math.max(10, (sh + dh) * 0.5);
                hitList.push({
                    type: 'loom',
                    rect: {
                        x: sx + (dx - sx) * 0.16,
                        y: midRibbonY - bandH * 0.55,
                        w: (dx - sx) * 0.68,
                        h: bandH * 1.1
                    },
                    loom: {
                        ...filterDesc,
                        count: linkStat.sessCount,
                        dwellSec: linkStat.dwellSec,
                        sharePct: Math.round((linkStat.weight / safeTotalWeight) * 100)
                    }
                });
            }
        };

        for (const spKey of ['search', 'social', 'direct']) {
            for (const cat of CATEGORY_ORDER) {
                const st = linksSH.get(`${spKey}|${cat}`);
                if (st && st.weight > 0) {
                    drawRibbon(colSparks[spKey], colHubs[cat], st, {
                        id: `sh:${spKey}:${cat}`,
                        spark: spKey,
                        hub: cat,
                        fate: null,
                        color: CATEGORY_META[cat].color,
                        label: `${LOOM_SPARK_META[spKey].short} → ${CATEGORY_META[cat].short}`
                    });
                }
            }
        }

        for (const cat of CATEGORY_ORDER) {
            for (const ftKey of ['focus', 'lookup', 'drift']) {
                const st = linksHF.get(`${cat}|${ftKey}`);
                if (st && st.weight > 0) {
                    drawRibbon(colHubs[cat], colFates[ftKey], st, {
                        id: `hf:${cat}:${ftKey}`,
                        spark: null,
                        hub: cat,
                        fate: ftKey,
                        color: LOOM_FATE_META[ftKey].color,
                        label: `${CATEGORY_META[cat].short} → ${LOOM_FATE_META[ftKey].short}`
                    });
                }
            }
        }

        const drawNodeGroup = (nodeMap, alignMode, stageKey) => {
            for (const node of Object.values(nodeMap)) {
                const sharePct = Math.round((node.weight / safeTotalWeight) * 100);
                const filterDesc = {
                    id: `node:${stageKey}:${node.id}`,
                    spark: stageKey === 'spark' ? node.id : null,
                    hub: stageKey === 'hub' ? node.id : null,
                    fate: stageKey === 'fate' ? node.id : null,
                    color: node.color,
                    label: node.label,
                    count: node.sessCount,
                    dwellSec: useDwell ? node.weight : 0,
                    sharePct
                };
                const isHovered = Boolean(
                    recordHits && hoveredObservatoryHit &&
                    hoveredObservatoryHit.loom &&
                    hoveredObservatoryHit.loom.id === filterDesc.id
                );
                const isActive = Boolean(activeLoomFilter && activeLoomFilter.id === filterDesc.id);

                drawObservatoryRoundedRect(ctx, node.x, node.y, node.w, node.h, 4);
                ctx.fillStyle = node.color;
                ctx.fill();
                if (isHovered || isActive) {
                    ctx.strokeStyle = '#FFFFFF';
                    ctx.lineWidth = 1.6;
                    ctx.stroke();
                }

                const lbl = `${node.short} (${sharePct}%)`;
                ctx.font = (isHovered || isActive)
                    ? '700 10px Inter, system-ui, sans-serif'
                    : '600 9.5px Inter, system-ui, sans-serif';
                ctx.fillStyle = (isHovered || isActive) ? '#FFFFFF' : '#E2E8F0';

                const cy = node.y + node.h * 0.5 + 3.5;
                if (alignMode === 'left') {
                    ctx.fillText(lbl, node.x + node.w + 7, cy);
                } else if (alignMode === 'right') {
                    const tw = ctx.measureText(lbl).width;
                    ctx.fillText(lbl, node.x - tw - 7, cy);
                } else {
                    const hubLbl = node.h >= 22 ? `${node.short} ${sharePct}%` : node.short;
                    const tw = ctx.measureText(hubLbl).width;
                    ctx.fillText(hubLbl, node.x + node.w * 0.5 - tw * 0.5, Math.max(topY + 9, cy));
                }

                if (recordHits) {
                    hitList.unshift({
                        type: 'loom',
                        rect: { x: node.x - 18, y: node.y - 2, w: node.w + 36, h: node.h + 4 },
                        loom: filterDesc
                    });
                }
            }
        };

        drawNodeGroup(colSparks, 'left', 'spark');
        drawNodeGroup(colHubs, 'center', 'hub');
        drawNodeGroup(colFates, 'right', 'fate');

        ctx.restore();
        if (recordHits) observatoryHitRegions = hitList;
    }

    /**
     * Renders the active privacy-safe 2D Mind Observatory lens onto `#mind-observatory-canvas` (Event-Driven, 0% Idle CPU!).
     */
    function drawMindObservatoryCanvas(phaseOverride = null) {
        if (!mindCanvas) mindCanvas = document.getElementById('mind-observatory-canvas');
        if (!mindCanvas) return;

        const rect = mindCanvas.getBoundingClientRect();
        const w = rect.width || mindCanvas.clientWidth;
        const h = rect.height || mindCanvas.clientHeight;
        if (w <= 0 || h <= 0) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (mindCanvas.width !== Math.round(w * dpr) || mindCanvas.height !== Math.round(h * dpr)) {
            mindCanvas.width = Math.round(w * dpr);
            mindCanvas.height = Math.round(h * dpr);
        }

        const ctx = mindCanvas.getContext && mindCanvas.getContext('2d');
        if (!ctx) return;

        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const phase = phaseOverride !== null ? phaseOverride : observatoryPhase;
        if (mindLensMode === 'horizon') {
            drawFocusHorizonLens(ctx, 0, 0, w, h, phase, true);
        } else {
            drawThoughtLoomLens(ctx, 0, 0, w, h, phase, true);
        }

        ctx.restore();
    }

    /**
     * Renders the active privacy-safe 2D Mind Observatory lens directly into `[dx, dy, dw, dh]`
     * on the `800x450` Weekly Wrapped composite canvas.
     */
    function drawMindStageTo2D(ctx2d, dx, dy, dw, dh, phaseAngle = 0) {
        if (!ctx2d) return;
        ctx2d.save();
        drawObservatoryRoundedRect(ctx2d, dx, dy, dw, dh, 12);
        ctx2d.fillStyle = 'rgba(7, 12, 26, 0.82)';
        ctx2d.fill();
        ctx2d.strokeStyle = 'rgba(99, 102, 241, 0.25)';
        ctx2d.lineWidth = 1;
        ctx2d.stroke();
        ctx2d.clip();

        if (mindLensMode === 'horizon') {
            drawFocusHorizonLens(ctx2d, dx + 4, dy + 4, dw - 8, dh - 8, phaseAngle, false);
        } else {
            drawThoughtLoomLens(ctx2d, dx + 4, dy + 4, dw - 8, dh - 8, phaseAngle, false);
        }
        ctx2d.restore();
    }

    function updateObservatoryTelemetryReadout() {
        const card = document.getElementById('mind-telemetry-card');
        const kicker = document.getElementById('telemetry-kicker');
        const title = document.getElementById('telemetry-title');
        const metaEl = document.getElementById('telemetry-meta');
        if (!card || !kicker || !title || !metaEl) return;

        if (hoveredObservatoryHit) {
            if (hoveredObservatoryHit.type === 'horizon' && hoveredObservatoryHit.horizon) {
                const hz = hoveredObservatoryHit.horizon;
                const catMeta = CATEGORY_META[hz.category] || CATEGORY_META['Tech & Learning'];
                card.style.setProperty('--telemetry-accent', catMeta.color);
                card.classList.remove('hidden');
                kicker.textContent = `FOCUS HORIZON // ${hz.spanLabel.toUpperCase()}`;
                title.textContent = `${catMeta.lobe}: ${hz.sharePct}% (${formatFocusDuration(hz.dwellSec)} • ${hz.hits.toLocaleString()} visits)`;
                metaEl.textContent = `Window Focus Purity: ${hz.binPurityPct}% • Click to isolate window & category`;
                return;
            }
            if (hoveredObservatoryHit.type === 'category-pill' && hoveredObservatoryHit.category) {
                const cat = hoveredObservatoryHit.category;
                const catMeta = CATEGORY_META[cat] || CATEGORY_META['Tech & Learning'];
                const pct = Math.round((cognitiveActivityDistribution[cat] || 0) * 100);
                const hits = (lastRhythmCategorySums && lastRhythmCategorySums[cat]) || 0;
                const dw = (lastRhythmCategoryDwellSec && lastRhythmCategoryDwellSec[cat]) || 0;
                card.style.setProperty('--telemetry-accent', catMeta.color);
                card.classList.remove('hidden');
                kicker.textContent = `CATEGORY SPECTRUM // ${catMeta.lobe.toUpperCase()}`;
                title.textContent = `${pct}% Share (${formatFocusDuration(dw)} focus • ${hits.toLocaleString()} visits)`;
                metaEl.textContent = 'Click to filter Browsing Chronicle to this category';
                return;
            }
            if (hoveredObservatoryHit.type === 'loom' && hoveredObservatoryHit.loom) {
                const lm = hoveredObservatoryHit.loom;
                card.style.setProperty('--telemetry-accent', lm.color || '#818CF8');
                card.classList.remove('hidden');
                kicker.textContent = 'CAUSAL THOUGHT LOOM // SESSION FLOW';
                title.textContent = `${lm.label} (${lm.sharePct}%)`;
                const dwTxt = lm.dwellSec > 0 ? `${formatFocusDuration(lm.dwellSec)} engaged • ` : '';
                metaEl.textContent = `${dwTxt}${lm.count.toLocaleString()} sessions • Click to isolate sessions`;
                return;
            }
        }

        if (hudHoveredCategory) {
            const catMeta = CATEGORY_META[hudHoveredCategory] || CATEGORY_META['Tech & Learning'];
            const pct = Math.round((cognitiveActivityDistribution[hudHoveredCategory] || 0) * 100);
            const totalCatVisits = (lastRhythmCategorySums && lastRhythmCategorySums[hudHoveredCategory]) || 0;
            const totalCatDwell = (lastRhythmCategoryDwellSec && lastRhythmCategoryDwellSec[hudHoveredCategory]) || 0;
            card.style.setProperty('--telemetry-accent', catMeta.color);
            card.classList.remove('hidden');
            kicker.textContent = `CATEGORY LENS // ${catMeta.lobe.toUpperCase()}`;
            title.textContent = `${pct}% Share (${formatFocusDuration(totalCatDwell)} focus • ${totalCatVisits.toLocaleString()} visits)`;
            metaEl.textContent = 'Click to filter Browsing Chronicle to this category';
            return;
        }

        card.classList.add('hidden');
    }

    function updateMindSubtitle() {
        const sub = document.getElementById('mind-card-subtitle');
        if (!sub) return;
        const metricNote = mindMetricMode === 'dwell'
            ? 'Weighted by engaged session dwell (≤10m/tab)'
            : 'Weighted by raw URL visit count';
        sub.textContent = mindLensMode === 'horizon'
            ? `Multi-month 6-category cognitive horizon • ${metricNote} • Zero raw sites exposed`
            : `Causal session flow (Entry Spark → Cognitive Hub → Session Fate) • ${metricNote} • Zero raw sites exposed`;
    }

    function setMindLensMode(nextLens) {
        if (nextLens !== 'loom' && nextLens !== 'horizon') return;
        mindLensMode = nextLens;
        hoveredObservatoryHit = null;
        document.querySelectorAll('#mind-lens-pills .pill-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-mind-lens') === mindLensMode);
        });
        updateMindSubtitle();
        updateObservatoryTelemetryReadout();
        drawMindObservatoryCanvas();
    }

    function setMindMetricMode(nextMetric) {
        if (nextMetric !== 'dwell' && nextMetric !== 'hits') return;
        if (mindMetricMode === nextMetric) return;
        mindMetricMode = nextMetric;
        document.querySelectorAll('#mind-metric-pills .pill-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-mind-metric') === mindMetricMode);
        });
        updateMindSubtitle();
        syncMindHudSpectrum();
        analyzeCognitiveRhythm(rhythmWindowDays).catch(() => {});
        updateObservatoryTelemetryReadout();
        drawMindObservatoryCanvas();
    }

    function toggleMindExpandMode(forceState) {
        const next = typeof forceState === 'boolean' ? forceState : !isMindExpanded;
        if (next === isMindExpanded) return;

        const applyDOM = () => {
            isMindExpanded = next;
            document.body.classList.toggle('mind-expanded-mode', isMindExpanded);
            const btn = document.getElementById('btn-expand-mind');
            if (btn) {
                btn.classList.toggle('active', isMindExpanded);
                btn.setAttribute('aria-pressed', String(isMindExpanded));
                btn.textContent = isMindExpanded ? '🗗 Compact' : '⛶ Expand';
            }
            resizeBrainCanvas();
            renderRhythmWaveCanvas();
            renderVirtualItems();
        };

        if (document.startViewTransition && !prefersReducedMotionQuery.matches) {
            const transition = document.startViewTransition(() => applyDOM());
            transition.finished.finally(() => {
                document.getElementById('mind-section-heading')?.focus({ preventScroll: true });
                resizeBrainCanvas();
                renderRhythmWaveCanvas();
            });
        } else {
            applyDOM();
            document.getElementById('mind-section-heading')?.focus({ preventScroll: true });
        }
    }

    function initCognitiveMindscape() {
        mindCanvas = document.getElementById('mind-observatory-canvas');
        if (!mindCanvas) return;

        const findHitAtPointer = (clientX, clientY) => {
            const rect = mindCanvas.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return null;
            const px = clientX - rect.left;
            const py = clientY - rect.top;
            for (let i = 0; i < observatoryHitRegions.length; i++) {
                const h = observatoryHitRegions[i];
                const r = h.rect;
                if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
                    return h;
                }
            }
            return null;
        };

        mindCanvas.addEventListener('mousemove', (e) => {
            const hit = findHitAtPointer(e.clientX, e.clientY);
            const getHitKey = (h) => h ? (h.horizon?.id || h.loom?.id || h.category || null) : null;
            const prevId = getHitKey(hoveredObservatoryHit);
            const nextId = getHitKey(hit);

            hoveredObservatoryHit = hit;
            mindCanvas.style.cursor = hit ? 'pointer' : 'default';
            if (prevId !== nextId) {
                updateObservatoryTelemetryReadout();
                drawMindObservatoryCanvas();
            }
        });

        mindCanvas.addEventListener('mouseleave', () => {
            if (hoveredObservatoryHit) {
                hoveredObservatoryHit = null;
                updateObservatoryTelemetryReadout();
                drawMindObservatoryCanvas();
            }
        });

        mindCanvas.addEventListener('click', (e) => {
            const hit = findHitAtPointer(e.clientX, e.clientY);
            if (!hit) return;
            if (hit.type === 'horizon' && hit.horizon) {
                toggleHorizonFilter(hit.horizon);
            } else if (hit.type === 'category-pill' && hit.category) {
                toggleCategoryFilter(hit.category);
            } else if (hit.type === 'loom' && hit.loom) {
                toggleLoomFilter(hit.loom);
            }
        });

        document.querySelectorAll('#mind-lens-pills .pill-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                setMindLensMode(btn.getAttribute('data-mind-lens') || 'loom');
            });
        });

        document.querySelectorAll('#mind-metric-pills .pill-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                setMindMetricMode(btn.getAttribute('data-mind-metric') || 'dwell');
            });
        });

        document.querySelectorAll('#mind-range-pills .pill-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('#mind-range-pills .pill-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const raw = btn.getAttribute('data-mind-range') || '90';
                mindTimeRange = raw === 'all' ? 'all' : parseInt(raw, 10);
                hoveredObservatoryHit = null;
                syncMindHudSpectrum();
                updateObservatoryTelemetryReadout();
                drawMindObservatoryCanvas();
            });
        });

        document.getElementById('btn-expand-mind')?.addEventListener('click', () => toggleMindExpandMode());

        document.querySelectorAll('#mind-hud-overlay .hud-item').forEach(item => {
            const cat = item.getAttribute('data-category');
            item.addEventListener('mouseenter', () => {
                hudHoveredCategory = cat;
                updateObservatoryTelemetryReadout();
                drawMindObservatoryCanvas();
            });
            item.addEventListener('mouseleave', () => {
                if (hudHoveredCategory === cat) hudHoveredCategory = null;
                updateObservatoryTelemetryReadout();
                drawMindObservatoryCanvas();
            });
            item.addEventListener('click', () => {
                if (!cat) return;
                const willSelect = activeCategoryFilter !== cat;
                focusedMindCategory = willSelect ? cat : null;
                toggleCategoryFilter(cat);
            });
        });
    }

    function resizeBrainCanvas() {
        drawMindObservatoryCanvas();
    }

    // 100% Event-Driven Mind Canvas: 0 continuous background rAF frames = 0% idle CPU/GPU drain!
    function startMindscapeAnimation() {
        isMindTabActive = true;
        syncMindHudSpectrum();
        drawMindObservatoryCanvas();
        renderRhythmWaveCanvas();
    }

    function stopMindscapeAnimation() {
        isMindTabActive = false;
        if (mindscapeAnimFrameId) {
            cancelAnimationFrame(mindscapeAnimFrameId);
            mindscapeAnimFrameId = null;
        }
    }


    /**
     * Traverses timestamps to generate the 7x24 grid heatmap across 90D, 6M, 1Y, or All-Time.
     */
    async function renderHeatmap(range = heatmapTimeRange) {
        const heatmap = Array(7).fill(0).map(() => Array(24).fill(0));

        try {
            const accumTs = (timestamp) => {
                const date = new Date(timestamp);
                const day = date.getDay(); // 0 (Sun) to 6 (Sat)
                const adjustedDay = day === 0 ? 6 : day - 1;
                const hour = date.getHours();
                heatmap[adjustedDay][hour]++;
            };

            if (range === 'all') {
                await db.visits.orderBy('timestamp').eachKey(accumTs);
            } else {
                const sinceTs = Date.now() - (Number(range) * 24 * 60 * 60 * 1000);
                await db.visits.where('timestamp').above(sinceTs).eachKey(accumTs);
            }

            lastComputedHeatmap = heatmap;

            // Find maximum hourly value to establish visual color thresholds
            let maxVal = 0;
            for (let d = 0; d < 7; d++) {
                for (let h = 0; h < 24; h++) {
                    if (heatmap[d][h] > maxVal) maxVal = heatmap[d][h];
                }
            }

            const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
            let html = '';

            for (let d = 0; d < 7; d++) {
                html += `<div class="heatmap-row">`;
                html += `<span class="heatmap-day-label">${dayNames[d]}</span>`;
                html += `<div class="heatmap-cells">`;
                
                for (let h = 0; h < 24; h++) {
                    const count = heatmap[d][h];
                    let level = 0;
                    if (count > 0) {
                        if (maxVal === 0) level = 1;
                        else level = Math.max(1, Math.min(5, Math.ceil((count / maxVal) * 5)));
                    }

                    const isSelected = activeDayOfWeekFilter === d && activeHourOfDayFilter === h;
                    const selectedClass = isSelected ? 'selected-cell' : '';

                    const amPmHour = h === 0 ? '12 AM' : h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`;
                    const tooltipText = `${dayNames[d]} at ${amPmHour}: ${count.toLocaleString()} visits`;

                    html += `<div class="heatmap-cell level-${level} ${selectedClass}" data-day="${d}" data-hour="${h}" data-tooltip="${tooltipText}"></div>`;
                }
                
                html += `</div>`;
                html += `</div>`;
            }

            heatmapGridContainer.innerHTML = html;

            // Cell click handler
            heatmapGridContainer.querySelectorAll('.heatmap-cell').forEach(cell => {
                cell.addEventListener('click', () => {
                    const d = parseInt(cell.getAttribute('data-day'));
                    const h = parseInt(cell.getAttribute('data-hour'));

                    if (activeDayOfWeekFilter === d && activeHourOfDayFilter === h) {
                        activeDayOfWeekFilter = null;
                        activeHourOfDayFilter = null;
                    } else {
                        activeDayOfWeekFilter = d;
                        activeHourOfDayFilter = h;
                    }

                    // Re-apply cell select highlights
                    heatmapGridContainer.querySelectorAll('.heatmap-cell').forEach(c => {
                        c.classList.remove('selected-cell');
                    });
                    
                    if (activeDayOfWeekFilter !== null) {
                        cell.classList.add('selected-cell');
                    }

                    runFilterAndQuery();
                });
            });

        } catch (e) {
            console.error('[ChronosDashboard] Error generating Heatmap:', e);
        }
    }

    /**
     * Aggregates database history metrics with zero object deserialization.
     * Computes metrics in O(1) from heatmap cache, domain index counts, and search index queries.
     */
    async function updateInsights() {
        try {
            const total = await db.visits.count();
            if (total === 0) return;

            // 1. Derive hourly and daily peak metrics from the heatmap grid (zero row deserialization)
            const hourlyCounts = Array(24).fill(0);
            const dailyCounts = Array(7).fill(0);

            if (lastComputedHeatmap) {
                for (let d = 0; d < 7; d++) {
                    for (let h = 0; h < 24; h++) {
                        const count = lastComputedHeatmap[d][h];
                        hourlyCounts[h] += count;
                        dailyCounts[d] += count;
                    }
                }
            }

            // Calculate Peak Hour
            let peakHour = 0;
            let peakHourVal = 0;
            for (let i = 0; i < 24; i++) {
                if (hourlyCounts[i] > peakHourVal) {
                    peakHourVal = hourlyCounts[i];
                    peakHour = i;
                }
            }
            const peakHourStr = peakHour === 0 ? '12 AM' : peakHour === 12 ? '12 PM' : peakHour > 12 ? `${peakHour - 12} PM` : `${peakHour} AM`;
            insightPeakTime.textContent = `${peakHourStr} (${peakHourVal.toLocaleString()} visits)`;

            // Calculate Peak Day (0=Mon, 1=Tue, ... 6=Sun)
            const dayNamesMonFirst = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
            let peakDay = 0;
            let peakDayVal = 0;
            for (let i = 0; i < 7; i++) {
                if (dailyCounts[i] > peakDayVal) {
                    peakDayVal = dailyCounts[i];
                    peakDay = i;
                }
            }
            insightActiveDay.textContent = `${dayNamesMonFirst[peakDay]} (${peakDayVal.toLocaleString()} visits)`;

            // 2. Search Ratio using O(days) rollup cache (zero 82,000-row deserialization!)
            let searchCount = 0;
            let windowDenom = total;
            if (heatmapTimeRange === 'all') {
                searchCount = await db.visits.where('searchQuery').above('').count();
            } else if (observatoryData && observatoryData.daysMap) {
                const todayOrd = observatoryData.maxDayOrd;
                const minOrd = todayOrd - Number(heatmapTimeRange) + 1;
                let hitsSum = 0;
                for (const [ord, rec] of observatoryData.daysMap.entries()) {
                    if (ord >= minOrd && ord <= todayOrd) {
                        searchCount += rec.searches || 0;
                        for (let c = 0; c < 6; c++) hitsSum += rec.hits[c] || 0;
                    }
                }
                windowDenom = Math.max(1, hitsSum || dailyCounts.reduce((a, b) => a + b, 0));
            } else {
                const heatmapSum = dailyCounts.reduce((a, b) => a + b, 0);
                windowDenom = Math.max(1, heatmapSum);
                searchCount = await db.visits.where('searchQuery').above('').count();
            }
            const searchRatio = ((searchCount / Math.max(1, windowDenom)) * 100).toFixed(1);
            insightSearchVelocity.textContent = `${searchRatio}% (${searchCount.toLocaleString()} queries)`;

            // 3. Rescued Beyond 90 Days Vault Share
            if (insightRescuedShare) {
                const rescuedPct = ((rescuedVisitsCount / Math.max(1, total)) * 100).toFixed(1);
                insightRescuedShare.textContent = `${rescuedVisitsCount.toLocaleString()} visits (${rescuedPct}% of vault)`;
            }

            // 4. Focus Category derived from multi-signal rhythm classifier (fallback to domain counts)
            const rhythmTotal = lastRhythmCategorySums
                ? Object.values(lastRhythmCategorySums).reduce((a, b) => a + b, 0)
                : 0;
            if (rhythmTotal > 0) {
                const sortedRhythmCats = Object.entries(lastRhythmCategorySums).sort((a, b) => b[1] - a[1]);
                if (sortedRhythmCats.length > 0) {
                    insightFocusCategory.textContent = sortedRhythmCats[0][0];
                }
            } else if (lastDomainCounts && Object.keys(lastDomainCounts).length > 0) {
                const categorySums = {};
                for (const [dom, cnt] of Object.entries(lastDomainCounts)) {
                    const cat = classifyVisit(dom);
                    categorySums[cat] = (categorySums[cat] || 0) + cnt;
                }
                const sortedCategories = Object.entries(categorySums).sort((a, b) => b[1] - a[1]);
                if (sortedCategories.length > 0) {
                    insightFocusCategory.textContent = sortedCategories[0][0];
                }
            } else {
                insightFocusCategory.textContent = 'Tech & Learning';
            }

        } catch (e) {
            console.error('[ChronosDashboard] Error loading insights:', e);
        }
    }

    /**
     * Contextual directory path drill-down analyzer.
     */
    async function renderDrilldownPanel() {
        if (!activeDomainFilter) {
            drilldownPanel.classList.add('hidden');
            return;
        }

        try {
            // Retrieve only matching results for active domain
            const visits = await db.visits.where('domain').equals(activeDomainFilter).toArray();

            const pathCounts = {};
            for (const v of visits) {
                const subpath = extractSubpath(v.url, activeDomainFilter);
                if (subpath) {
                    pathCounts[subpath] = (pathCounts[subpath] || 0) + 1;
                }
            }

            const sortedPaths = Object.entries(pathCounts).sort((a, b) => b[1] - a[1]);

            if (sortedPaths.length === 0) {
                drilldownPanel.classList.add('hidden');
                return;
            }

            drilldownDomainLabel.textContent = activeDomainFilter;
            drilldownPanel.classList.remove('hidden');

            let html = '';
            // Display top 10 path segments
            const topPaths = sortedPaths.slice(0, 10);
            for (const [pathStr, count] of topPaths) {
                html += `<div class="drilldown-pill" data-path="${escapeHtml(pathStr)}">${escapeHtml(pathStr)} <span style="opacity: 0.5; font-size: 0.7rem; font-weight: bold; margin-left: 2px;">(${count})</span></div>`;
            }

            drilldownPillsList.innerHTML = html;

            // Drill-down filter triggers
            drilldownPillsList.querySelectorAll('.drilldown-pill').forEach(pill => {
                pill.addEventListener('click', () => {
                    const pathStr = pill.getAttribute('data-path');
                    searchInput.value = pathStr;
                    btnClearSearch.classList.remove('hidden');
                    runFilterAndQuery();
                });
            });

        } catch (e) {
            console.error('[ChronosDashboard] Drilldown builder error:', e);
            drilldownPanel.classList.add('hidden');
        }
    }

    /**
     * Extracts top subdirectory patterns based on the domain context.
     * @param {string} urlStr 
     * @param {string} domain 
     * @returns {string|null}
     */
    function extractSubpath(urlStr, domain) {
        try {
            const url = new URL(urlStr);
            const path = url.pathname;
            const parts = path.split('/').filter(Boolean);

            if (parts.length === 0) return null;

            const d = domain.toLowerCase();
            if (d.includes('reddit.com')) {
                if (parts[0] === 'r' && parts[1]) {
                    return `/r/${parts[1]}`;
                }
            }
            if (d.includes('github.com')) {
                if (parts[0] && parts[1]) {
                    return `/${parts[0]}/${parts[1]}`;
                }
                if (parts[0]) {
                    return `/${parts[0]}`;
                }
            }
            if (d.includes('youtube.com')) {
                if (parts[0] === 'watch' && url.searchParams.has('v')) {
                    return '/watch';
                }
                if (parts[0] === 'playlist') {
                    return '/playlist';
                }
            }

            // Fallback: Return first directory node
            return `/${parts[0]}`;

        } catch (e) {}
        return null;
    }

    // ----------------------------------------------------
    // POWER SEARCH COMPILER & AI-ERA SESSION ENGINE
    // ----------------------------------------------------

    let activeQuerySeq = 0; // Prevents stale overlapping async queries from overwriting newer filters

    /**
     * Classifies a chronological session (sorted oldest -> newest) into:
     * Entry Spark ('search' | 'social' | 'direct'), Dwell-Weighted Category Hub,
     * and Session Fate ('focus' | 'lookup' | 'drift').
     */
    function classifySessionEntryAndFate(chronVisits) {
        const n = chronVisits.length;
        const first = chronVisits[0];
        const firstCat = classifyVisit(first);
        const firstDom = (first.domain || '').toLowerCase().replace(/^www\./, '');

        // 1. Entry Spark
        let spark = 'direct';
        if ((first.searchQuery && first.searchQuery.trim()) || firstCat === 'Search Engines') {
            spark = 'search';
        } else if (
            firstCat === 'Social & Forums' ||
            firstDom === 'x.com' ||
            firstDom === 'twitter.com' ||
            firstDom === 't.co' ||
            firstDom.includes('reddit.com') ||
            firstDom === 'news.ycombinator.com'
        ) {
            spark = 'social';
        }

        // 2. Dominant Category Hub & Engaged Dwell Focus Purity
        const catCounts = {};
        const catDwell = {};
        let totalDwellSec = 0;
        let focusDwellSec = 0;
        let focusHits = 0;
        let leisureHits = 0;
        let lateLeisureHits = 0;
        const halfIdx = Math.floor(n / 2);

        for (let i = 0; i < n; i++) {
            const c = classifyVisit(chronVisits[i]);
            let cIdx = CATEGORY_ORDER.indexOf(c);
            if (cIdx < 0) cIdx = 5;

            let dwellSec = 0;
            if (i < n - 1) {
                const gapSec = Math.max(0, Math.round((chronVisits[i + 1].timestamp - chronVisits[i].timestamp) / 1000));
                dwellSec = Math.max(3, Math.min(MAX_VISIT_DWELL_SEC, gapSec));
            } else {
                dwellSec = estimateTerminalVisitDwellSec(cIdx);
            }

            catCounts[c] = (catCounts[c] || 0) + 1;
            catDwell[c] = (catDwell[c] || 0) + dwellSec;
            totalDwellSec += dwellSec;

            const isDeep = Boolean(CATEGORY_META[c] && CATEGORY_META[c].isDeepFocus);
            if (isDeep) {
                focusHits++;
                focusDwellSec += dwellSec;
            } else {
                leisureHits++;
                if (i >= halfIdx && (c === 'Entertainment' || c === 'Social & Forums')) {
                    lateLeisureHits++;
                }
            }
        }

        // Prefer non-Search hub weighted by engaged dwell when session moves beyond search results
        let hub = firstCat;
        let bestHubWeight = -1;
        const distinctCats = Object.keys(catCounts).length;
        for (const [c, dw] of Object.entries(catDwell)) {
            const weight = (c === 'Search Engines' && n > 1 && distinctCats > 1) ? dw * 0.35 : dw;
            if (weight > bestHubWeight) {
                bestHubWeight = weight;
                hub = c;
            }
        }

        // 3. Session Fate (recognizing low-tab deep builds & surgical lookups accurately!)
        const focusDwellRatio = focusDwellSec / Math.max(1, totalDwellSec);
        const focusHitRatio = focusHits / Math.max(1, n);
        const firstIsFocus = Boolean(CATEGORY_META[firstCat] && CATEGORY_META[firstCat].isDeepFocus);
        let fate = 'focus';
        if ((firstIsFocus && n >= 3 && lateLeisureHits >= 1 && (leisureHits / n) >= 0.42 && focusDwellRatio < 0.55) || focusDwellRatio < 0.42) {
            fate = 'drift';
        } else if (n <= 3 && totalDwellSec < 240 && focusHitRatio >= 0.45) {
            fate = 'lookup';
        } else {
            fate = 'focus';
        }

        // 4. Human-readable Root Spark & Top Domains (for private left-hand Browsing Chronicle only)
        let sparkText = '';
        if (first.searchQuery && first.searchQuery.trim()) {
            sparkText = `🔍 "${first.searchQuery.trim()}"`;
        } else {
            const cleanTitle = (first.title && first.title !== 'Untitled Page') ? first.title : (firstDom || first.url || 'Direct Navigation');
            sparkText = `${spark === 'social' ? '💬' : '⚡'} ${cleanTitle}`;
        }

        const domMap = new Map();
        for (const v of chronVisits) {
            const dm = (v.domain || '').replace(/^www\./, '');
            if (dm && dm !== 'unknown') domMap.set(dm, (domMap.get(dm) || 0) + 1);
        }
        const topDomains = Array.from(domMap.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(x => x[0]);

        return {
            spark,
            hub,
            fate,
            dwellSec: totalDwellSec,
            focusPct: Math.round(focusDwellRatio * 100),
            sparkText,
            topDomains
        };
    }

    function matchesLoomFilter(sessionMeta, loomFilter) {
        if (!loomFilter) return true;
        if (loomFilter.spark && sessionMeta.spark !== loomFilter.spark) return false;
        if (loomFilter.hub && sessionMeta.hub !== loomFilter.hub) return false;
        if (loomFilter.fate && sessionMeta.fate !== loomFilter.fate) return false;
        return true;
    }

    /**
     * Parses inline power-search operators (`site:`, `cat:`, `is:vault`, `is:search`, `"exact"`, `-exclude`, `after:`, `before:`).
     */
    function parseSearchOperators(rawQuery) {
        const result = {
            raw: (rawQuery || '').trim(),
            terms: [],
            indexTerms: [],
            phrases: [],
            excludes: [],
            site: null,
            cat: null,
            isVault: false,
            isSearch: false,
            afterTs: null,
            beforeTs: null
        };
        if (!result.raw) return result;

        const catAliasMap = {
            tech: 'Tech & Learning',
            learning: 'Tech & Learning',
            dev: 'Tech & Learning',
            code: 'Tech & Learning',
            news: 'News & World',
            world: 'News & World',
            search: 'Search Engines',
            media: 'Entertainment',
            entertainment: 'Entertainment',
            video: 'Entertainment',
            social: 'Social & Forums',
            forum: 'Social & Forums',
            forums: 'Social & Forums',
            life: 'Shopping & Life',
            shop: 'Shopping & Life',
            shopping: 'Shopping & Life'
        };

        const parseIsoDateBound = (str, isEnd) => {
            const parts = str.split('-').map(Number);
            if (parts.length >= 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
                const y = parts[0];
                const m = parts[1] - 1;
                const d = parts.length >= 3 && !Number.isNaN(parts[2]) ? parts[2] : (isEnd ? new Date(y, m + 1, 0).getDate() : 1);
                return isEnd
                    ? new Date(y, m, d, 23, 59, 59, 999).getTime()
                    : new Date(y, m, d, 0, 0, 0, 0).getTime();
            }
            return null;
        };

        // Tokenize preserving quoted phrases and -"negated phrases"
        const tokenRe = /(-?"[^"]+"|\S+)/g;
        let match;
        while ((match = tokenRe.exec(result.raw)) !== null) {
            const tok = match[1];
            const lower = tok.toLowerCase();

            if (lower.startsWith('-"') && lower.endsWith('"') && lower.length > 3) {
                result.excludes.push(lower.slice(2, -1).trim());
                continue;
            }
            if (lower.startsWith('"') && lower.endsWith('"') && lower.length > 2) {
                const phrase = lower.slice(1, -1).trim();
                if (phrase) {
                    result.phrases.push(phrase);
                    const pWords = phrase.match(/[\p{L}\p{N}]{2,}/ug) || [];
                    for (const pw of pWords) result.indexTerms.push(pw);
                }
                continue;
            }
            if (lower.startsWith('-') && lower.length > 1 && !lower.startsWith('--')) {
                result.excludes.push(lower.slice(1));
                continue;
            }
            if (lower.startsWith('site:') || lower.startsWith('domain:')) {
                const val = lower.split(':').slice(1).join(':').replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
                if (val) {
                    result.site = val;
                    const siteWords = (val.match(/[\p{L}\p{N}]{2,}/ug) || [])
                        .filter(w => w !== 'com' && w !== 'org' && w !== 'net' && w !== 'www');
                    for (const sw of siteWords) result.indexTerms.push(sw);
                }
                continue;
            }
            if (lower.startsWith('cat:') || lower.startsWith('category:')) {
                const val = lower.split(':').slice(1).join(':').trim();
                if (catAliasMap[val]) result.cat = catAliasMap[val];
                continue;
            }
            if (lower === 'is:vault' || lower === 'is:rescued' || lower === '>90d') {
                result.isVault = true;
                continue;
            }
            if (lower === 'is:search' || lower === 'has:query') {
                result.isSearch = true;
                continue;
            }
            if (lower.startsWith('after:') || lower.startsWith('since:')) {
                const ts = parseIsoDateBound(lower.split(':')[1] || '', false);
                if (ts !== null) result.afterTs = ts;
                continue;
            }
            if (lower.startsWith('before:') || lower.startsWith('until:')) {
                const ts = parseIsoDateBound(lower.split(':')[1] || '', true);
                if (ts !== null) result.beforeTs = ts;
                continue;
            }

            const words = lower.match(/[\p{L}\p{N}]+/ug) || [];
            for (const w of words) {
                result.terms.push(w);
                if (w.length >= 2) result.indexTerms.push(w);
            }
        }

        result.indexTerms = [...new Set(result.indexTerms)];
        return result;
    }

    /**
     * Safely wraps matched search terms/phrases in <mark class="search-hl"> without corrupting HTML entities.
     */
    function highlightTextSafe(rawText, highlightTerms = activeHighlightTerms) {
        if (!rawText) return '';
        if (!highlightTerms || highlightTerms.length === 0) return escapeHtml(rawText);

        const escapedPatterns = highlightTerms
            .filter(Boolean)
            .slice(0, 8)
            .sort((a, b) => b.length - a.length)
            .map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        if (escapedPatterns.length === 0) return escapeHtml(rawText);

        const re = new RegExp(`(${escapedPatterns.join('|')})`, 'gi');
        let out = '';
        let lastIdx = 0;
        let m;
        while ((m = re.exec(rawText)) !== null) {
            if (m.index > lastIdx) {
                out += escapeHtml(rawText.slice(lastIdx, m.index));
            }
            out += `<mark class="search-hl">${escapeHtml(m[0])}</mark>`;
            lastIdx = m.index + m[0].length;
            if (m[0].length === 0) re.lastIndex++;
        }
        if (lastIdx < rawText.length) {
            out += escapeHtml(rawText.slice(lastIdx));
        }
        return out;
    }

    /**
     * Builds the flat fixed-72px virtual tape (`virtualRows[]`) for Stream, Rabbit-Hole Sessions, or Unique Pages.
     */
    function rebuildVirtualTapeFromSessionCache() {
        const nextRows = [];
        for (const sess of currentSessionGroups) {
            const isExpanded = expandedSessionIds.has(sess.id);
            nextRows.push({ kind: 'session-header', session: sess, expanded: isExpanded });
            if (isExpanded) {
                const catMeta = CATEGORY_META[sess.hub] || CATEGORY_META['Tech & Learning'];
                for (const v of sess.displayVisits) {
                    nextRows.push({
                        kind: 'session-visit',
                        id: v.id,
                        record: v,
                        sessionColor: catMeta.color
                    });
                }
            }
        }
        if (isChronicleGroupTruncated) {
            nextRows.push({ kind: 'load-more', loadedCount: unfilteredGroupHydrateCap });
        }
        virtualRows = nextRows;
    }

    function buildSessionGroupsAndTape(records) {
        if (!records || records.length === 0) {
            currentSessionGroups = [];
            virtualRows = [];
            return [];
        }

        // Sort chronologically ascending to find true 25-minute idle boundaries
        const chron = [...records].sort((a, b) => a.timestamp - b.timestamp);
        const rawClusters = [];
        let cur = [chron[0]];

        for (let i = 1; i < chron.length; i++) {
            if (chron[i].timestamp - chron[i - 1].timestamp <= SESSION_GAP_MS) {
                cur.push(chron[i]);
            } else {
                rawClusters.push(cur);
                cur = [chron[i]];
            }
        }
        rawClusters.push(cur);

        const groups = [];
        for (const cluster of rawClusters) {
            const meta = classifySessionEntryAndFate(cluster);
            if (activeLoomFilter && !matchesLoomFilter(meta, activeLoomFilter)) {
                continue;
            }
            const firstV = cluster[0];
            const lastV = cluster[cluster.length - 1];
            groups.push({
                id: `sess-${firstV.id}`,
                startTs: firstV.timestamp,
                endTs: lastV.timestamp,
                durationMin: Math.max(1, Math.round((lastV.timestamp - firstV.timestamp) / 60000)),
                pageCount: cluster.length,
                chronVisits: cluster,
                displayVisits: sortOrder === 'desc' ? [...cluster].reverse() : cluster,
                ...meta
            });
        }

        groups.sort((a, b) => sortOrder === 'desc' ? (b.endTs - a.endTs) : (a.startTs - b.startTs));
        currentSessionGroups = groups;

        if (groups.length === 1) {
            expandedSessionIds.add(groups[0].id);
        }

        if (chronicleViewMode === 'sessions') {
            rebuildVirtualTapeFromSessionCache();
        }

        // Return flat visit records matching active sessions (needed when activeLoomFilter is active in stream/unique modes!)
        const survivingVisits = [];
        for (const g of groups) {
            for (const v of g.displayVisits) survivingVisits.push(v);
        }
        return survivingVisits;
    }

    function buildUniquePagesTape(records) {
        const map = new Map();
        for (const r of records) {
            if (!r || !r.url) continue;
            const existing = map.get(r.url);
            if (!existing) {
                map.set(r.url, {
                    url: r.url,
                    count: 1,
                    firstTs: r.timestamp,
                    lastTs: r.timestamp,
                    latestRecord: r
                });
            } else {
                existing.count++;
                if (r.timestamp < existing.firstTs) existing.firstTs = r.timestamp;
                if (r.timestamp >= existing.lastTs) {
                    existing.lastTs = r.timestamp;
                    if (r.title && r.title !== 'Untitled Page') existing.latestRecord = r;
                } else if (existing.latestRecord.title === 'Untitled Page' && r.title && r.title !== 'Untitled Page') {
                    existing.latestRecord = r;
                }
            }
        }

        const groups = Array.from(map.values());
        groups.sort((a, b) => sortOrder === 'desc' ? (b.lastTs - a.lastTs) : (a.firstTs - b.firstTs));
        currentUniqueGroups = groups;
        virtualRows = groups.map(g => ({ kind: 'unique-page', group: g }));
        if (isChronicleGroupTruncated) {
            virtualRows.push({ kind: 'load-more', loadedCount: unfilteredGroupHydrateCap });
        }
    }

    /**
     * Executes truncation-proof multi-word index intersection, inline power-search operators,
     * and projects the active 3-mode virtual tape (Stream, Sessions, Unique Pages).
     */
    async function runFilterAndQuery() {
        const querySeq = ++activeQuerySeq;
        try {
            const op = parseSearchOperators(searchInput.value);
            activeHighlightTerms = [...new Set([...op.phrases, ...op.terms])].filter(t => t.length >= 2);
            if (searchKbdHint) {
                searchKbdHint.classList.toggle('hidden', op.raw.length > 0);
            }

            // 1. Effective timestamp bounds (combining date inputs, Focus Horizon slice, after:/before:, and >90D Rescued Vault toggle)
            let effStart = startDateFilter;
            let effEnd = endDateFilter;
            if (activeHorizonFilter) {
                if (activeHorizonFilter.startTs != null) {
                    effStart = effStart !== null ? Math.max(effStart, activeHorizonFilter.startTs) : activeHorizonFilter.startTs;
                }
                if (activeHorizonFilter.endTs != null) {
                    effEnd = effEnd !== null ? Math.min(effEnd, activeHorizonFilter.endTs) : activeHorizonFilter.endTs;
                }
            }
            if (op.afterTs !== null) {
                effStart = effStart !== null ? Math.max(effStart, op.afterTs) : op.afterTs;
            }
            if (op.beforeTs !== null) {
                effEnd = effEnd !== null ? Math.min(effEnd, op.beforeTs) : op.beforeTs;
            }
            if (activeRescuedFilter || op.isVault) {
                const rescuedCutoff = Date.now() - NINETY_DAYS_MS;
                effEnd = effEnd !== null ? Math.min(effEnd, rescuedCutoff) : rescuedCutoff;
            }

            let timeCol = null;
            if (effStart !== null && effEnd !== null) {
                if (effStart > effEnd) {
                    if (querySeq !== activeQuerySeq) return;
                    matchedIds = [];
                    virtualRows = [];
                    currentSessionGroups = [];
                    currentUniqueGroups = [];
                    isChronicleGroupTruncated = false;
                    updateFilterChips();
                    await renderDrilldownPanel();
                    resetVirtualScroll();
                    return;
                }
                timeCol = db.visits.where('timestamp').between(effStart, effEnd, true, true);
            } else if (effStart !== null) {
                timeCol = db.visits.where('timestamp').aboveOrEqual(effStart);
            } else if (effEnd !== null) {
                timeCol = db.visits.where('timestamp').belowOrEqual(effEnd);
            } else {
                timeCol = db.visits.orderBy('timestamp');
            }
            if (sortOrder === 'desc') {
                timeCol = timeCol.reverse();
            }

            // 2. Multi-Word Index-Only Set Intersection (Anchoring on longest/most-selective token FIRST!)
            let candidateSet = null;
            if (op.indexTerms.length > 0) {
                const orderedTokens = [...op.indexTerms].sort((a, b) => b.length - a.length);
                const firstKeys = await db.visits.where('keywords').startsWith(orderedTokens[0]).primaryKeys();
                if (querySeq !== activeQuerySeq) return;
                candidateSet = new Set(firstKeys);

                for (let i = 1; i < orderedTokens.length && candidateSet.size > 0; i++) {
                    const nextKeys = await db.visits.where('keywords').startsWith(orderedTokens[i]).primaryKeys();
                    if (querySeq !== activeQuerySeq) return;
                    const nextSet = new Set();
                    for (let j = 0; j < nextKeys.length; j++) {
                        const k = nextKeys[j];
                        if (candidateSet.has(k)) nextSet.add(k);
                    }
                    candidateSet = nextSet;
                }
            }

            if (activeDomainFilter && (candidateSet === null || candidateSet.size > 0)) {
                const domKeys = await db.visits.where('domain').equals(activeDomainFilter).primaryKeys();
                if (querySeq !== activeQuerySeq) return;
                if (candidateSet === null) {
                    candidateSet = new Set(domKeys);
                } else {
                    const nextSet = new Set();
                    for (let j = 0; j < domKeys.length; j++) {
                        const k = domKeys[j];
                        if (candidateSet.has(k)) nextSet.add(k);
                    }
                    candidateSet = nextSet;
                }
            }

            if (op.isSearch && (candidateSet === null || candidateSet.size > 0)) {
                const searchKeys = await db.visits.where('searchQuery').above('').primaryKeys();
                if (querySeq !== activeQuerySeq) return;
                if (candidateSet === null) {
                    candidateSet = new Set(searchKeys);
                } else {
                    const nextSet = new Set();
                    for (let j = 0; j < searchKeys.length; j++) {
                        const k = searchKeys[j];
                        if (candidateSet.has(k)) nextSet.add(k);
                    }
                    candidateSet = nextSet;
                }
            }

            if (candidateSet !== null && candidateSet.size === 0) {
                if (querySeq !== activeQuerySeq) return;
                matchedIds = [];
                virtualRows = [];
                currentSessionGroups = [];
                currentUniqueGroups = [];
                isChronicleGroupTruncated = false;
                updateFilterChips();
                await renderDrilldownPanel();
                resetVirtualScroll();
                return;
            }

            const effectiveCategoryFilter = op.cat || activeCategoryFilter || (activeHorizonFilter ? activeHorizonFilter.category : null);

            const hasRecordPostFilter = Boolean(
                op.terms.some(t => t.length === 1) ||
                op.phrases.length > 0 ||
                op.excludes.length > 0 ||
                op.site ||
                op.isSearch ||
                effectiveCategoryFilter ||
                activeBundleFilter ||
                activeLoomFilter ||
                (activeDayOfWeekFilter !== null && activeHourOfDayFilter !== null)
            );

            // 3. Fast Zero-Deserialization Path (Stream mode with pure date/vault/all-history index scan)
            if (chronicleViewMode === 'stream' && !hasRecordPostFilter && candidateSet === null) {
                isChronicleGroupTruncated = false;
                // Instant <10ms first screenful paint on large 175k+ vaults before full primaryKeys() completes!
                if (matchedIds.length === 0 && cachedTotalVisitsCount > 25000 && typeof timeCol.limit === 'function') {
                    const previewRows = await timeCol.limit(28).toArray();
                    if (querySeq !== activeQuerySeq) return;
                    if (previewRows.length > 0) {
                        matchedIds = previewRows.map(r => r.id);
                        virtualRows = previewRows.map(r => ({ kind: 'visit', id: r.id, record: r }));
                        resetVirtualScroll();
                    }
                }

                const allKeys = await timeCol.primaryKeys();
                if (querySeq !== activeQuerySeq) return;
                matchedIds = allKeys;
                virtualRows = matchedIds.map(id => ({ kind: 'visit', id }));
                updateFilterChips();
                await renderDrilldownPanel();
                resetVirtualScroll();
                return;
            }

            // 4. Snappy Progressive Cap for Unfiltered Sessions / Unique Pages (5,000 recent visits = <35ms vs 30,000 = 500ms!)
            const isUnfilteredGroupBrowse = (
                chronicleViewMode !== 'stream' &&
                !hasRecordPostFilter &&
                candidateSet === null &&
                effStart === null &&
                effEnd === null
            );
            const activeCap = isUnfilteredGroupBrowse ? unfilteredGroupHydrateCap : FILTERED_HYDRATE_CAP;
            let keysToHydrate = [];

            if (candidateSet !== null) {
                if (effStart === null && effEnd === null && candidateSet.size <= activeCap) {
                    keysToHydrate = Array.from(candidateSet);
                } else {
                    const timeOrderedKeys = await timeCol.primaryKeys();
                    if (querySeq !== activeQuerySeq) return;
                    for (let i = 0; i < timeOrderedKeys.length && keysToHydrate.length < activeCap; i++) {
                        const k = timeOrderedKeys[i];
                        if (candidateSet.has(k)) keysToHydrate.push(k);
                    }
                }
            } else {
                keysToHydrate = await timeCol.limit(activeCap).primaryKeys();
                if (querySeq !== activeQuerySeq) return;
            }

            isChronicleGroupTruncated = Boolean(
                isUnfilteredGroupBrowse &&
                keysToHydrate.length >= activeCap &&
                cachedTotalVisitsCount > keysToHydrate.length
            );

            if (keysToHydrate.length === 0) {
                if (querySeq !== activeQuerySeq) return;
                matchedIds = [];
                virtualRows = [];
                currentSessionGroups = [];
                currentUniqueGroups = [];
                isChronicleGroupTruncated = false;
                updateFilterChips();
                await renderDrilldownPanel();
                resetVirtualScroll();
                return;
            }

            let records = typeof db.visits.bulkGet === 'function'
                ? await db.visits.bulkGet(keysToHydrate)
                : await Promise.all(keysToHydrate.map(id => db.visits.get(id)));
            if (querySeq !== activeQuerySeq) return;
            records = records.filter(Boolean);

            // 5. Apply Record-Level Refinements (Operators, Categories, Focus Horizon, Heatmap)
            if (hasRecordPostFilter) {
                records = records.filter(r => {
                    const titleLower = (r.title || '').toLowerCase();
                    const urlLower = (r.url || '').toLowerCase();
                    const domLower = (r.domain || '').toLowerCase().replace(/^www\./, '');
                    const qLower = (r.searchQuery || '').toLowerCase();

                    for (let i = 0; i < op.terms.length; i++) {
                        const w = op.terms[i];
                        if (w.length === 1 && !titleLower.includes(w) && !urlLower.includes(w)) return false;
                    }
                    for (let i = 0; i < op.phrases.length; i++) {
                        const ph = op.phrases[i];
                        if (!titleLower.includes(ph) && !urlLower.includes(ph) && !qLower.includes(ph)) return false;
                    }
                    for (let i = 0; i < op.excludes.length; i++) {
                        const ex = op.excludes[i];
                        if (titleLower.includes(ex) || urlLower.includes(ex) || domLower.includes(ex)) return false;
                    }
                    if (op.site) {
                        if (op.site.includes('/')) {
                            if (!urlLower.includes(op.site)) return false;
                        } else if (domLower !== op.site && !domLower.endsWith('.' + op.site)) {
                            return false;
                        }
                    }
                    if (op.isSearch) {
                        const hasQ = Boolean((r.searchQuery && r.searchQuery.trim()) || (typeof extractSearchQuery === 'function' && extractSearchQuery(r.url)));
                        if (!hasQ) return false;
                    }

                    if (effectiveCategoryFilter && classifyVisit(r) !== effectiveCategoryFilter) return false;
                    if (activeBundleFilter && !matchesBundleFilter(r, activeBundleFilter)) return false;

                    if (activeDayOfWeekFilter !== null && activeHourOfDayFilter !== null) {
                        const dt = new Date(r.timestamp);
                        const day = dt.getDay();
                        const adjustedDay = day === 0 ? 6 : day - 1;
                        if (adjustedDay !== activeDayOfWeekFilter || dt.getHours() !== activeHourOfDayFilter) return false;
                    }
                    return true;
                });
            }

            // Ensure exact chronological ordering
            records.sort((a, b) => sortOrder === 'desc' ? (b.timestamp - a.timestamp) : (a.timestamp - b.timestamp));

            // 6. Session Flow Filter & 3-Mode Virtual Tape Projection
            if (activeLoomFilter || chronicleViewMode === 'sessions') {
                const surviving = buildSessionGroupsAndTape(records);
                if (activeLoomFilter) {
                    records = surviving;
                }
            }

            matchedIds = records.map(r => r.id);

            if (chronicleViewMode === 'stream') {
                virtualRows = records.map(r => ({ kind: 'visit', id: r.id, record: r }));
            } else if (chronicleViewMode === 'unique') {
                buildUniquePagesTape(records);
            }

            updateFilterChips();
            await renderDrilldownPanel();
            resetVirtualScroll();

        } catch (e) {
            console.error('[ChronosDashboard] Filter query error:', e);
        }
    }

    // ----------------------------------------------------
    // FIXED-72PX 3-MODE O(1) VIRTUAL TAPE RENDERER
    // ----------------------------------------------------

    function syncVirtualSpacerAndCounter(resetScrollTop = true) {
        const totalRows = virtualRows.length;
        const rawHeight = totalRows * ITEM_HEIGHT;
        const spacerHeight = Math.min(MAX_SPACER_PX, rawHeight);
        vsSpacer.style.height = `${spacerHeight}px`;

        if (resetScrollTop) {
            vsViewport.scrollTop = 0;
        }

        const countLabel = document.getElementById('record-count-label');
        if (countLabel) {
            const recentSuffix = isChronicleGroupTruncated ? ' • recent' : '';
            if (chronicleViewMode === 'sessions') {
                countLabel.textContent = `${currentSessionGroups.length.toLocaleString()} sessions (${matchedIds.length.toLocaleString()}${recentSuffix})`;
            } else if (chronicleViewMode === 'unique') {
                countLabel.textContent = `${currentUniqueGroups.length.toLocaleString()} unique pages (${matchedIds.length.toLocaleString()}${recentSuffix})`;
            } else {
                countLabel.textContent = `${matchedIds.length.toLocaleString()} matches`;
            }
        }

        if (totalRows === 0) {
            emptyState.classList.remove('hidden');
        } else {
            emptyState.classList.add('hidden');
        }
    }

    function resetVirtualScroll() {
        syncVirtualSpacerAndCounter(true);
        renderVirtualItems();
    }

    function renderSingleVisitRowHtml(item, topPosition, extraClass = '', inlineVars = '', rescuedCutoff = 0) {
        const timeStr = new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const dateStr = new Date(item.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
        const catInfo = classifyVisitDetailed(item);
        const catMeta = CATEGORY_META[catInfo.category] || CATEGORY_META['Shopping & Life'];
        const isRescued = item.timestamp <= rescuedCutoff;
        const rescuedBadge = isRescued ? `<span class="rescued-tag-micro" title="Saved beyond Chrome's 90-day deletion limit">🏛️ &gt;90D</span>` : '';

        const badgeLabel = catInfo.badge || catMeta.short;

        return `
        <div class="history-item ${extraClass}" style="position: absolute; top: ${topPosition.toFixed(1)}px; left: 0; right: 0; --cat-color: ${catMeta.color}; ${inlineVars}">
            <div class="item-left">
                <div class="item-title-row">
                    <span class="item-title" title="${escapeHtml(item.title)}">${highlightTextSafe(item.title || 'Untitled Page')}</span>
                    <span class="item-domain-badge">${highlightTextSafe(item.domain)}</span>
                    ${rescuedBadge}
                    <button type="button" class="item-cat-pill" style="--cat-color: ${catMeta.color}" data-cat="${escapeHtml(catInfo.category)}" title="${escapeHtml(catInfo.category)} • ${escapeHtml(catInfo.reason)} (Click to filter)">
                        <span class="item-cat-dot"></span>${escapeHtml(badgeLabel)}
                    </button>
                    <button type="button" class="item-pin-rule-btn" data-domain="${escapeHtml(item.domain || '')}" data-url="${escapeHtml(item.url || '')}" data-title="${escapeHtml(item.title || '')}" data-cat="${escapeHtml(catInfo.category)}" title="Pin custom category override rule">🎯</button>
                </div>
                <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" class="item-url" title="${escapeHtml(item.url)}">${highlightTextSafe(item.url)}</a>
            </div>
            <div class="item-right">
                <span class="item-time">${timeStr}</span>
                <span class="item-date">${dateStr}</span>
            </div>
        </div>`;
    }

    /**
     * Core O(1) DOM Virtualizer rendering Stream, Rabbit-Hole Session Chapters, and Unique Pages at 60FPS.
     */
    async function renderVirtualItems() {
        const total = virtualRows.length;
        if (total === 0) {
            vsContent.innerHTML = '';
            return;
        }

        const currentTicket = ++renderTicket;
        const scrollTop = vsViewport.scrollTop;
        const viewportH = vsViewport.clientHeight || DEFAULT_VIEWPORT_HEIGHT;

        // Proportional scroll mapping when total * 72px exceeds MAX_SPACER_PX (16M px)
        const rawTotalH = total * ITEM_HEIGHT;
        const spacerH = Math.min(MAX_SPACER_PX, rawTotalH);
        const maxPhysicalScroll = Math.max(1, spacerH - viewportH);
        const maxVirtualScroll = Math.max(1, rawTotalH - viewportH);
        const virtualScrollTop = rawTotalH > MAX_SPACER_PX
            ? (scrollTop / maxPhysicalScroll) * maxVirtualScroll
            : scrollTop;
        const baseOffsetDelta = virtualScrollTop - scrollTop;

        let startIndex = Math.floor(virtualScrollTop / ITEM_HEIGHT) - BUFFER_COUNT;
        let endIndex = Math.ceil((virtualScrollTop + viewportH) / ITEM_HEIGHT) + BUFFER_COUNT;
        if (startIndex < 0) startIndex = 0;
        if (endIndex >= total) endIndex = total - 1;

        const visibleEntries = virtualRows.slice(startIndex, endIndex + 1);
        const idsToFetch = [];
        for (const entry of visibleEntries) {
            if (entry.kind === 'visit' && !entry.record && entry.id !== undefined) {
                idsToFetch.push(entry.id);
            }
        }

        try {
            const fetchedMap = new Map();
            if (idsToFetch.length > 0) {
                const fetched = typeof db.visits.bulkGet === 'function'
                    ? await db.visits.bulkGet(idsToFetch)
                    : await Promise.all(idsToFetch.map(id => db.visits.get(id)));
                for (let i = 0; i < idsToFetch.length; i++) {
                    if (fetched[i]) fetchedMap.set(idsToFetch[i], fetched[i]);
                }
            }

            if (currentTicket !== renderTicket) return;

            const rescuedCutoff = Date.now() - NINETY_DAYS_MS;
            let html = '';

            for (let i = 0; i < visibleEntries.length; i++) {
                const entry = visibleEntries[i];
                const globalIndex = startIndex + i;
                const topPosition = globalIndex * ITEM_HEIGHT - baseOffsetDelta;

                if (entry.kind === 'visit') {
                    const item = entry.record || fetchedMap.get(entry.id);
                    if (!item) continue;
                    html += renderSingleVisitRowHtml(item, topPosition, '', '', rescuedCutoff);
                } else if (entry.kind === 'session-visit') {
                    const item = entry.record;
                    if (!item) continue;
                    html += renderSingleVisitRowHtml(item, topPosition, 'session-child-row', '', rescuedCutoff);
                } else if (entry.kind === 'session-header') {
                    const s = entry.session;
                    const hubMeta = CATEGORY_META[s.hub] || CATEGORY_META['Tech & Learning'];
                    const startTimeStr = new Date(s.startTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    const endTimeStr = new Date(s.endTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    const dateStr = new Date(s.endTs).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
                    const spanTime = s.pageCount > 1 && startTimeStr !== endTimeStr
                        ? `${startTimeStr} – ${endTimeStr} (${s.durationMin}m)`
                        : startTimeStr;
                    const focusBadgeClass = s.fate === 'drift' ? 'session-focus-badge drift' : 'session-focus-badge';
                    const fateLabel = s.fate === 'focus'
                        ? `🔥 ${s.focusPct}% Focus`
                        : s.fate === 'lookup'
                            ? `🎯 Surgical Lookup`
                            : `🍿 ${s.focusPct}% Drift`;
                    const domSummary = s.topDomains.length > 0 ? s.topDomains.join(' • ') : s.hub;
                    const isRescued = s.endTs <= rescuedCutoff;

                    html += `
                    <div class="history-item session-header-row ${entry.expanded ? 'expanded' : ''}" data-session-id="${escapeHtml(s.id)}" style="position: absolute; top: ${topPosition.toFixed(1)}px; left: 0; right: 0; --session-accent: ${hubMeta.color};">
                        <div class="item-left">
                            <div class="item-title-row">
                                <span class="session-chevron">▶</span>
                                <span class="item-title" title="${escapeHtml(s.sparkText)}">${highlightTextSafe(s.sparkText)}</span>
                                <span class="session-pages-badge">${s.pageCount} ${s.pageCount === 1 ? 'page' : 'pages'}</span>
                                <span class="${focusBadgeClass}">${escapeHtml(fateLabel)}</span>
                                ${isRescued ? '<span class="rescued-tag-micro">🏛️ &gt;90D</span>' : ''}
                            </div>
                            <span class="session-spark-sub"><strong>${escapeHtml(hubMeta.short)} Chapter</strong> • ${highlightTextSafe(domSummary)}</span>
                        </div>
                        <div class="item-right">
                            <span class="item-time">${escapeHtml(spanTime)}</span>
                            <span class="item-date">${dateStr}</span>
                        </div>
                    </div>`;
                } else if (entry.kind === 'unique-page') {
                    const g = entry.group;
                    const item = g.latestRecord;
                    if (!item) continue;
                    const catInfo = classifyVisitDetailed(item);
                    const catMeta = CATEGORY_META[catInfo.category] || CATEGORY_META['Shopping & Life'];
                    const badgeLabel = catInfo.badge || catMeta.short;
                    const firstStr = new Date(g.firstTs).toLocaleDateString([], { month: 'short', day: 'numeric', year: '2-digit' });
                    const lastStr = new Date(g.lastTs).toLocaleDateString([], { month: 'short', day: 'numeric', year: '2-digit' });
                    const spanStr = g.count > 1 && firstStr !== lastStr ? `${firstStr} → ${lastStr}` : lastStr;
                    const lastTimeStr = new Date(g.lastTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    const isRescued = g.firstTs <= rescuedCutoff;

                    html += `
                    <div class="history-item unique-page-row" style="position: absolute; top: ${topPosition.toFixed(1)}px; left: 0; right: 0;">
                        <div class="item-left">
                            <div class="item-title-row">
                                <span class="unique-count-badge" title="Visited ${g.count.toLocaleString()} times">×${g.count.toLocaleString()}</span>
                                <span class="item-title" title="${escapeHtml(item.title)}">${highlightTextSafe(item.title || 'Untitled Page')}</span>
                                <span class="item-domain-badge">${highlightTextSafe(item.domain)}</span>
                                ${isRescued ? '<span class="rescued-tag-micro" title="First archived >90 days ago">🏛️ &gt;90D</span>' : ''}
                                <button type="button" class="item-cat-pill" style="--cat-color: ${catMeta.color}" data-cat="${escapeHtml(catInfo.category)}" title="${escapeHtml(catInfo.category)} • ${escapeHtml(catInfo.reason)} (Click to filter)">
                                    <span class="item-cat-dot"></span>${escapeHtml(badgeLabel)}
                                </button>
                                <button type="button" class="item-pin-rule-btn" data-domain="${escapeHtml(item.domain || '')}" data-url="${escapeHtml(item.url || '')}" data-title="${escapeHtml(item.title || '')}" data-cat="${escapeHtml(catInfo.category)}" title="Pin custom category override rule">🎯</button>
                            </div>
                            <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" class="item-url" title="${escapeHtml(item.url)}">${highlightTextSafe(item.url)}</a>
                        </div>
                        <div class="item-right">
                            <span class="item-time">${lastTimeStr}</span>
                            <span class="item-date">${escapeHtml(spanStr)}</span>
                        </div>
                    </div>`;
                } else if (entry.kind === 'load-more') {
                    html += `
                    <div class="history-item history-load-more-row" style="position: absolute; top: ${topPosition.toFixed(1)}px; left: 0; right: 0;">
                        <span class="load-more-pill">⚡ Showing ${matchedIds.length.toLocaleString()} most recent visits for instant grouping — Click to load +10,000 older visits</span>
                    </div>`;
                }
            }

            vsContent.innerHTML = html;

        } catch (e) {
            console.error('[ChronosDashboard] Error loading virtual scroll batch:', e);
        }
    }

    // Bind scroll events to virtual list container
    vsViewport.addEventListener('scroll', () => {
        requestAnimationFrame(renderVirtualItems);
    });

    // Delegated click handler for Session Chapter expand/collapse, Category micro-pills & Rule Pin buttons
    vsContent.addEventListener('click', (e) => {
        const loadMoreRow = e.target.closest('.history-load-more-row');
        if (loadMoreRow) {
            unfilteredGroupHydrateCap += 10000;
            runFilterAndQuery();
            return;
        }

        const sessionRow = e.target.closest('.session-header-row');
        if (sessionRow) {
            const sessId = sessionRow.getAttribute('data-session-id');
            if (sessId) {
                if (expandedSessionIds.has(sessId)) {
                    expandedSessionIds.delete(sessId);
                } else {
                    expandedSessionIds.add(sessId);
                }
                const savedScroll = vsViewport.scrollTop;
                rebuildVirtualTapeFromSessionCache();
                syncVirtualSpacerAndCounter(false);
                vsViewport.scrollTop = savedScroll;
                renderVirtualItems();
            }
            return;
        }

        const catBtn = e.target.closest('.item-cat-pill');
        if (catBtn) {
            e.preventDefault();
            const cat = catBtn.getAttribute('data-cat');
            if (cat) toggleCategoryFilter(cat);
            return;
        }

        const pinBtn = e.target.closest('.item-pin-rule-btn');
        if (pinBtn) {
            e.preventDefault();
            openRulesDialog({
                domain: pinBtn.getAttribute('data-domain') || '',
                url: pinBtn.getAttribute('data-url') || '',
                title: pinBtn.getAttribute('data-title') || '',
                category: pinBtn.getAttribute('data-cat') || 'Tech & Learning'
            });
        }
    });

    // ----------------------------------------------------
    // DYNAMIC FILTER CHIPS & USER CONTROLS
    // ----------------------------------------------------

    function syncRescuedToggleButtons() {
        if (btnToggleRescued) {
            btnToggleRescued.classList.toggle('active', activeRescuedFilter);
            btnToggleRescued.setAttribute('aria-pressed', String(activeRescuedFilter));
        }
        if (statRescuedCard) {
            statRescuedCard.classList.toggle('active', activeRescuedFilter);
        }
    }

    function toggleRescuedFilter(forceState) {
        activeRescuedFilter = typeof forceState === 'boolean' ? forceState : !activeRescuedFilter;
        syncRescuedToggleButtons();
        runFilterAndQuery();
    }

    function setChronicleViewMode(nextMode) {
        if (!['stream', 'sessions', 'unique'].includes(nextMode)) return;
        if (chronicleViewMode === nextMode) return;
        chronicleViewMode = nextMode;
        unfilteredGroupHydrateCap = DEFAULT_UNFILTERED_GROUP_CAP;
        document.querySelectorAll('#chronicle-mode-pills .pill-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-view-mode') === chronicleViewMode);
        });
        runFilterAndQuery();
    }

    function setDomainFilter(domain) {
        activeDomainFilter = domain;
        runFilterAndQuery();
    }

    function removeDomainFilter() {
        activeDomainFilter = null;
        runFilterAndQuery();
    }

    function setCategoryFilter(category) {
        activeCategoryFilter = category;
        activeBundleFilter = null;
        focusedMindCategory = category;
        updateHudCategoryHighlight();
        drawMindObservatoryCanvas();
        runFilterAndQuery();
    }

    function toggleCategoryFilter(category) {
        activeCategoryFilter = (activeCategoryFilter === category) ? null : category;
        activeBundleFilter = null;
        if (!activeCategoryFilter) focusedMindCategory = null;
        updateHudCategoryHighlight();
        drawMindObservatoryCanvas();
        runFilterAndQuery();
    }

    function removeCategoryFilter() {
        activeCategoryFilter = null;
        focusedMindCategory = null;
        updateHudCategoryHighlight();
        drawMindObservatoryCanvas();
        runFilterAndQuery();
    }

    function toggleHorizonFilter(horizonDesc) {
        if (!horizonDesc) return;
        if (activeHorizonFilter && activeHorizonFilter.id === horizonDesc.id) {
            activeHorizonFilter = null;
            focusedMindCategory = null;
        } else {
            activeHorizonFilter = horizonDesc;
            activeLoomFilter = null;
            activeBundleFilter = null;
            focusedMindCategory = horizonDesc.category || null;
        }
        updateHudCategoryHighlight();
        drawMindObservatoryCanvas();
        runFilterAndQuery();
    }

    function removeHorizonFilter() {
        activeHorizonFilter = null;
        focusedMindCategory = null;
        updateHudCategoryHighlight();
        drawMindObservatoryCanvas();
        runFilterAndQuery();
    }

    function toggleLoomFilter(loomDescriptor) {
        if (!loomDescriptor) return;
        if (activeLoomFilter && activeLoomFilter.id === loomDescriptor.id) {
            activeLoomFilter = null;
            focusedMindCategory = null;
        } else {
            activeLoomFilter = loomDescriptor;
            activeHorizonFilter = null;
            activeBundleFilter = null;
            focusedMindCategory = loomDescriptor.hub || null;
        }
        updateHudCategoryHighlight();
        drawMindObservatoryCanvas();
        runFilterAndQuery();
    }

    function removeLoomFilter() {
        activeLoomFilter = null;
        focusedMindCategory = null;
        updateHudCategoryHighlight();
        drawMindObservatoryCanvas();
        runFilterAndQuery();
    }

    function toggleBundleFilter(bundle) {
        if (!bundle) return;
        if (activeBundleFilter && activeBundleFilter.id === bundle.id) {
            activeBundleFilter = null;
            focusedMindCategory = null;
        } else {
            activeBundleFilter = bundle;
            activeCategoryFilter = null;
            focusedMindCategory = bundle.category;
        }
        updateHudCategoryHighlight();
        drawMindObservatoryCanvas();
        runFilterAndQuery();
    }

    function removeBundleFilter() {
        activeBundleFilter = null;
        focusedMindCategory = null;
        updateHudCategoryHighlight();
        drawMindObservatoryCanvas();
        runFilterAndQuery();
    }

    function updateHudCategoryHighlight() {
        document.querySelectorAll('#mind-hud-overlay .hud-item').forEach(el => {
            const cat = el.getAttribute('data-category');
            const isHighlighted = (activeCategoryFilter && cat === activeCategoryFilter) ||
                (activeHorizonFilter && cat === activeHorizonFilter.category) ||
                (activeLoomFilter && cat === activeLoomFilter.hub) ||
                (activeBundleFilter && cat === activeBundleFilter.category);
            el.classList.toggle('active', Boolean(isHighlighted));
        });
    }

    function updateFilterChips() {
        chipsList.innerHTML = '';
        let hasActiveFilters = false;

        if (activeRescuedFilter) {
            createChip('🏛️ >90D Rescued Vault', () => toggleRescuedFilter(false));
            hasActiveFilters = true;
        }

        if (activeDomainFilter) {
            createChip(`Domain: ${activeDomainFilter}`, removeDomainFilter);
            hasActiveFilters = true;
        }

        if (activeCategoryFilter) {
            createChip(`Category: ${activeCategoryFilter}`, removeCategoryFilter);
            hasActiveFilters = true;
        }

        if (activeHorizonFilter) {
            createChip(`🌊 Horizon: ${activeHorizonFilter.label}`, removeHorizonFilter);
            hasActiveFilters = true;
        }

        if (activeLoomFilter) {
            createChip(`⚡ Thought Flow: ${activeLoomFilter.label}`, removeLoomFilter);
            hasActiveFilters = true;
        }

        if (activeBundleFilter) {
            createChip(`Topic: ${activeBundleFilter.label}`, removeBundleFilter);
            hasActiveFilters = true;
        }

        const keyword = searchInput.value.trim();
        if (keyword) {
            createChip(`Query: ${keyword}`, () => {
                searchInput.value = '';
                btnClearSearch.classList.add('hidden');
                if (searchKbdHint) searchKbdHint.classList.remove('hidden');
                runFilterAndQuery();
            });
            hasActiveFilters = true;
        }

        if (startDateFilter || endDateFilter) {
            let dateText = 'Date Range: ';
            if (startDateFilter && endDateFilter) {
                const startStr = new Date(startDateFilter).toLocaleDateString();
                const endStr = new Date(endDateFilter).toLocaleDateString();
                dateText += startStr === endStr ? startStr : `${startStr} - ${endStr}`;
            } else if (startDateFilter) {
                dateText += `From ${new Date(startDateFilter).toLocaleDateString()}`;
            } else {
                dateText += `To ${new Date(endDateFilter).toLocaleDateString()}`;
            }
            
            createChip(dateText, () => {
                filterStartDate.value = '';
                filterEndDate.value = '';
                startDateFilter = null;
                endDateFilter = null;
                renderRhythmWaveCanvas();
                runFilterAndQuery();
            });
            hasActiveFilters = true;
        }

        if (activeDayOfWeekFilter !== null && activeHourOfDayFilter !== null) {
            const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
            const amPmHour = activeHourOfDayFilter === 0 ? '12 AM' : activeHourOfDayFilter === 12 ? '12 PM' : activeHourOfDayFilter > 12 ? `${activeHourOfDayFilter - 12} PM` : `${activeHourOfDayFilter} AM`;
            
            createChip(`Time: ${dayNames[activeDayOfWeekFilter]} @ ${amPmHour}`, () => {
                activeDayOfWeekFilter = null;
                activeHourOfDayFilter = null;
                if (heatmapGridContainer) {
                    heatmapGridContainer.querySelectorAll('.heatmap-cell').forEach(c => {
                        c.classList.remove('selected-cell');
                    });
                }
                runFilterAndQuery();
            });
            hasActiveFilters = true;
        }

        if (hasActiveFilters) {
            chipsContainer.classList.remove('hidden');
            btnResetFilters.classList.remove('hidden');
        } else {
            chipsContainer.classList.add('hidden');
            btnResetFilters.classList.add('hidden');
        }
    }

    function createChip(text, onRemove) {
        const chip = document.createElement('div');
        chip.className = 'filter-chip';
        chip.innerHTML = `
            <span>${escapeHtml(text)}</span>
            <button>✕</button>
        `;
        chip.querySelector('button').addEventListener('click', onRemove);
        chipsList.appendChild(chip);
    }

    // ----------------------------------------------------
    // PARTIAL DATA EXPORT VIA DOWNLOADS API
    // ----------------------------------------------------

    btnExportFiltered.addEventListener('click', async () => {
        const total = matchedIds.length;
        if (total === 0) {
            alert('No filtered results available to export!');
            return;
        }

        btnExportFiltered.disabled = true;
        btnExportFiltered.textContent = '⚡ Exporting...';

        try {
            console.log(`[ChronosDashboard] Querying export content for ${total} records...`);
            
            // Fetch the filtered entries in small batches of 10,000 to prevent IndexedDB lock
            const records = [];
            const chunkSize = 10000;
            
            for (let i = 0; i < total; i += chunkSize) {
                const idsChunk = matchedIds.slice(i, i + chunkSize);
                const results = await Promise.all(idsChunk.map(id => db.visits.get(id)));
                records.push(...results.filter(Boolean));
            }

            // Convert array to CSV format
            let csvContent = 'title,url,domain,timestamp,timestamp_iso\n';
            for (const r of records) {
                const titleEscaped = `"${(r.title || '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
                const urlEscaped = `"${(r.url || '').replace(/"/g, '""')}"`;
                const domainEscaped = `"${(r.domain || '').replace(/"/g, '""')}"`;
                const isoDate = new Date(r.timestamp).toISOString();
                
                csvContent += `${titleEscaped},${urlEscaped},${domainEscaped},${r.timestamp},${isoDate}\n`;
            }

            // Prepend \uFEFF (UTF-8 BOM) so Excel renders Chinese, Arabic, and accented characters cleanly!
            const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
            const urlBlob = URL.createObjectURL(blob);

            const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
            
            // Execute Chrome native download
            chrome.downloads.download({
                url: urlBlob,
                filename: `chronos_filtered_history_${timestampStr}.csv`,
                saveAs: true
            }, () => {
                btnExportFiltered.disabled = false;
                btnExportFiltered.innerHTML = '📥 Export (CSV)';
                if (chrome.runtime.lastError) {
                    console.error('[ChronosDashboard] Partial CSV export download failed:', chrome.runtime.lastError.message);
                }
                // Revoke object URL after buffer period to prevent memory leak
                setTimeout(() => URL.revokeObjectURL(urlBlob), 60000);
            });

        } catch (error) {
            alert('Export failed: ' + error.message);
            btnExportFiltered.disabled = false;
            btnExportFiltered.innerHTML = '📥 Export (CSV)';
        }
    });

    // ----------------------------------------------------
    // TOP-LAYER CUSTOM CATEGORY RULES DIALOG & SANDBOX
    // ----------------------------------------------------

    const rulesDialog = document.getElementById('category-rules-dialog');
    const ruleTestInput = document.getElementById('rule-test-input');
    const ruleTestResult = document.getElementById('rule-test-result');
    const customRuleForm = document.getElementById('custom-rule-form');
    const rulePatternInput = document.getElementById('rule-pattern-input');
    const ruleScopeSelect = document.getElementById('rule-scope-select');
    const ruleCategorySelect = document.getElementById('rule-category-select');
    const customRulesListEl = document.getElementById('custom-rules-list');

    function canTransitionDisplay() {
        return typeof CSS !== 'undefined' &&
            CSS.supports('transition-behavior', 'allow-discrete') &&
            CSS.supports('transition-property', 'overlay');
    }

    async function closeTopLayer(dialog) {
        if (!dialog || !dialog.open || dialog.hasAttribute('data-closing')) return;
        if (canTransitionDisplay()) {
            dialog.close();
            return;
        }
        dialog.setAttribute('data-closing', '');
        const animations = dialog.getAnimations({ subtree: true });
        if (animations.length > 0) {
            await Promise.allSettled(animations.map(a => a.finished));
        }
        dialog.removeAttribute('data-closing');
        dialog.close();
    }

    function parseSandboxInputToVisit(raw) {
        const text = (raw || '').trim();
        if (!text) return null;

        let url = '';
        let domain = '';
        let title = '';

        // Support "https://url — Page Title" or "https://url | Page Title"
        const urlMatch = text.match(/^(https?:\/\/\S+)(?:\s+(?:—|--|-|\|)\s+|\s+)(.*)$/i);
        if (urlMatch) {
            url = urlMatch[1];
            title = (urlMatch[2] || '').trim();
            try {
                domain = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
            } catch (_) {}
            return { domain, url, title, searchQuery: '' };
        }

        if (/^https?:\/\/\S+$/i.test(text)) {
            url = text;
            try {
                domain = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
            } catch (_) {}
            return { domain, url, title: '', searchQuery: '' };
        }

        if (/^\/?r\/[a-z0-9_]+/i.test(text)) {
            const subPath = text.startsWith('/') ? text.split(/\s+/)[0] : '/' + text.split(/\s+/)[0];
            title = text.slice(text.split(/\s+/)[0].length).replace(/^\s*(?:—|--|-|\|)?\s*/, '');
            return {
                domain: 'reddit.com',
                url: `https://www.reddit.com${subPath}`,
                title,
                searchQuery: ''
            };
        }

        if (text.startsWith('@')) {
            const handle = text.split(/\s+/)[0];
            title = text.slice(handle.length).replace(/^\s*(?:—|--|-|\|)?\s*/, '');
            return {
                domain: 'youtube.com',
                url: `https://www.youtube.com/${handle}`,
                title: title || handle,
                searchQuery: ''
            };
        }

        // Bare domain, localhost:port, or domain/path without spaces (e.g. "localhost:8765" or "127.0.0.1:8765")
        if (!text.includes(' ') && (text.includes('.') || /^localhost(:\d+)?(\/\S*)?$/i.test(text))) {
            try {
                const proto = /^(localhost|127\.|192\.168\.|10\.)/i.test(text) ? 'http://' : 'https://';
                const u = new URL(proto + text);
                return {
                    domain: u.hostname.toLowerCase().replace(/^www\./, ''),
                    url: u.href,
                    title: '',
                    searchQuery: ''
                };
            } catch (_) {}
        }

        // Otherwise treat as a hybrid video/article title (e.g. YouTube lecture vs music video)
        return {
            domain: 'youtube.com',
            url: 'https://www.youtube.com/watch?v=sandbox',
            title: text,
            searchQuery: ''
        };
    }

    function updateSandboxPreview() {
        if (!ruleTestInput || !ruleTestResult) return;
        const sample = parseSandboxInputToVisit(ruleTestInput.value);
        if (!sample) {
            ruleTestResult.textContent = 'Type to test...';
            ruleTestResult.style.borderColor = 'rgba(255, 255, 255, 0.1)';
            ruleTestResult.style.color = '#CBD5E1';
            return;
        }
        const res = classifyVisitDetailed(sample);
        const meta = CATEGORY_META[res.category] || CATEGORY_META['Shopping & Life'];
        const badgeTag = res.badge ? ` [${res.badge}]` : '';
        ruleTestResult.textContent = `● ${res.category}${badgeTag} (${res.reason})`;
        ruleTestResult.style.borderColor = meta.color;
        ruleTestResult.style.color = meta.color;
    }

    // Transparent, Opt-In 1-Click Workflow Rule Packs (adds visible, editable rules — zero hidden manipulation)
    const WORKFLOW_RULE_PACKS = {
        'ai-builder': [
            { pattern: 'dashboard', scope: 'url', category: 'Tech & Learning' },
            { pattern: 'playground', scope: 'url', category: 'Tech & Learning' },
            { pattern: '/api', scope: 'url', category: 'Tech & Learning' },
            { pattern: '/docs', scope: 'url', category: 'Tech & Learning' }
        ],
        'maker-hardware': [
            { pattern: 'slicer', scope: 'keyword', category: 'Tech & Learning' },
            { pattern: 'stl', scope: 'keyword', category: 'Tech & Learning' },
            { pattern: 'klipper', scope: 'keyword', category: 'Tech & Learning' },
            { pattern: 'filament', scope: 'keyword', category: 'Tech & Learning' },
            { pattern: 'esp32', scope: 'keyword', category: 'Tech & Learning' }
        ],
        'work-ops': [
            { pattern: 'drive.google.com', scope: 'domain', category: 'Tech & Learning' },
            { pattern: 'linkedin.com', scope: 'domain', category: 'Tech & Learning' },
            { pattern: 'slack.com', scope: 'domain', category: 'Tech & Learning' },
            { pattern: 'stripe.com', scope: 'domain', category: 'Tech & Learning' }
        ],
        'deep-media': [
            { pattern: 'podcast', scope: 'keyword', category: 'Tech & Learning' },
            { pattern: 'documentary', scope: 'keyword', category: 'News & World' },
            { pattern: 'interview', scope: 'keyword', category: 'News & World' },
            { pattern: 'essay', scope: 'keyword', category: 'Tech & Learning' }
        ]
    };

    function isWorkflowPackActive(packKey) {
        const items = WORKFLOW_RULE_PACKS[packKey];
        if (!items || items.length === 0) return false;
        return items.every(it =>
            customCategoryRules.some(r => r.patternLower === it.pattern.toLowerCase() && r.scope === it.scope)
        );
    }

    function syncWorkflowPackButtons() {
        document.querySelectorAll('.workflow-pack-btn').forEach(btn => {
            const pk = btn.getAttribute('data-pack');
            const active = Boolean(pk && isWorkflowPackActive(pk));
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
    }

    async function toggleWorkflowRulePack(packKey) {
        const items = WORKFLOW_RULE_PACKS[packKey];
        if (!items) return;

        if (isWorkflowPackActive(packKey)) {
            // Toggle OFF: cleanly remove the pack's rules
            const toRemove = new Set(items.map(it => `${it.pattern.toLowerCase()}|${it.scope}`));
            customCategoryRules = customCategoryRules.filter(
                r => !toRemove.has(`${r.patternLower}|${r.scope}`)
            );
        } else {
            // Toggle ON: add any missing rules from the pack to the top of customCategoryRules
            for (let i = items.length - 1; i >= 0; i--) {
                const it = items[i];
                const pLower = it.pattern.toLowerCase();
                customCategoryRules = customCategoryRules.filter(
                    r => !(r.patternLower === pLower && r.scope === it.scope)
                );
                customCategoryRules.unshift({
                    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    pattern: it.pattern,
                    patternLower: pLower,
                    scope: it.scope,
                    category: normalizeCategoryName(it.category)
                });
            }
        }
        await recalibrateAfterRuleChange();
    }

    function renderCustomRulesList() {
        syncWorkflowPackButtons();
        if (!customRulesListEl) return;
        if (customCategoryRules.length === 0) {
            customRulesListEl.innerHTML = `<div class="rules-empty-hint">No custom overrides pinned yet. Built-in localhost, AI, educational media &amp; hardware detection is active—toggle a workflow pack above or click 🎯 on any history row!</div>`;
            return;
        }

        let html = '';
        for (const r of customCategoryRules) {
            const meta = CATEGORY_META[r.category] || CATEGORY_META['Shopping & Life'];
            html += `
            <div class="custom-rule-item">
                <div class="custom-rule-info">
                    <span class="rule-pattern-code">${escapeHtml(r.pattern)}</span>
                    <span class="rule-scope-tag">[${escapeHtml(r.scope)}]</span>
                    <span class="rule-arrow">→</span>
                    <span class="item-cat-pill" style="--cat-color: ${meta.color}; cursor: default;">
                        <span class="item-cat-dot"></span>${escapeHtml(r.category)}
                    </span>
                </div>
                <button type="button" class="rule-delete-btn" data-rule-id="${escapeHtml(r.id)}" title="Delete rule">✕ Remove</button>
            </div>`;
        }
        customRulesListEl.innerHTML = html;
    }

    async function upsertCustomRule(patternRaw, scopeRaw, categoryRaw) {
        const pattern = (patternRaw || '').trim();
        if (!pattern) return;
        const patternLower = pattern.toLowerCase();
        const scope = scopeRaw || 'auto';
        const category = normalizeCategoryName(categoryRaw);

        // Remove duplicate with same pattern + scope so newest override sits on top
        customCategoryRules = customCategoryRules.filter(
            r => !(r.patternLower === patternLower && r.scope === scope)
        );
        customCategoryRules.unshift({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            pattern,
            patternLower,
            scope,
            category
        });

        await recalibrateAfterRuleChange();
    }

    async function recalibrateAfterRuleChange() {
        await saveCustomCategoryRules();
        renderCustomRulesList();
        updateSandboxPreview();

        // Mark off-screen analytics tabs dirty instead of synchronously re-rendering hidden tabs!
        markAnalyticsTabsDirty(['tab-trends', 'tab-mind', 'tab-insights']);
        await Promise.all([
            refreshMindObservatory(true),
            runFilterAndQuery()
        ]);
        await ensureAnalyticsTabHydrated(activeAnalyticsTab);
    }

    function openRulesDialog(seed = null) {
        if (!rulesDialog) return;
        renderCustomRulesList();

        if (seed) {
            const dom = (seed.domain || '').toLowerCase().replace(/^www\./, '');
            const urlLower = (seed.url || '').toLowerCase();
            const cleanTitle = (seed.title || '').replace(/\s*-\s*YouTube$/i, '').trim();

            if (ruleTestInput) {
                ruleTestInput.value = seed.url
                    ? `${seed.url}${seed.title ? ' — ' + seed.title : ''}`
                    : (seed.title || dom);
            }

            if (rulePatternInput && ruleScopeSelect) {
                const subMatch = urlLower.match(/\/r\/([a-z0-9_]+)/);
                if (subMatch && subMatch[1]) {
                    rulePatternInput.value = `/r/${subMatch[1]}`;
                    ruleScopeSelect.value = 'url';
                } else if (dom.includes('youtube.com') || dom === 'youtu.be' || dom.includes('medium.com') || dom.includes('substack.com')) {
                    rulePatternInput.value = cleanTitle.slice(0, 42);
                    ruleScopeSelect.value = 'keyword';
                } else if (dom && dom !== 'unknown') {
                    rulePatternInput.value = dom;
                    ruleScopeSelect.value = 'domain';
                }
            }

            if (ruleCategorySelect && seed.category && CATEGORY_META[seed.category]) {
                // Default target to Tech & Learning if currently Entertainment/Shopping, else keep convenient
                ruleCategorySelect.value = seed.category === 'Tech & Learning'
                    ? 'News & World'
                    : 'Tech & Learning';
            }
        }

        updateSandboxPreview();
        if (!rulesDialog.open) {
            rulesDialog.showModal();
        }
    }

    // ----------------------------------------------------
    // SHAREABLE WEEKLY CHRONOS WRAPPED ANIMATED GIF STUDIO
    // ----------------------------------------------------

    const wrappedDialog = document.getElementById('weekly-wrapped-dialog');
    const wrappedCanvas = document.getElementById('weekly-wrapped-canvas');
    const wrappedProgressWrap = document.getElementById('wrapped-gif-progress-wrap');
    const wrappedProgressBar = document.getElementById('wrapped-gif-progress-bar');
    const wrappedStatusEl = document.getElementById('wrapped-gif-status');
    const btnDownloadWrappedGif = document.getElementById('btn-download-wrapped-gif');
    const btnCopyWrappedPng = document.getElementById('btn-copy-wrapped-png');
    const btnDownloadWrappedPng = document.getElementById('btn-download-wrapped-png');

    let wrappedShowTopDomains = false;
    let wrappedPreviewAnimId = null;
    let wrappedPreviewPhase = 0;
    let lastWrappedPreviewTs = 0;
    let isEncodingWrappedGif = false;

    // Deterministic background star dots for the 800x450 composite card (zero frame flicker)
    const WRAPPED_BG_STARS = Array.from({ length: 44 }, (_, idx) => ({
        x: ((idx * 173 + 29) % 780) + 10,
        y: ((idx * 97 + 41) % 430) + 10,
        r: (idx % 3 === 0) ? 1.3 : 0.85,
        a: 0.14 + (idx % 5) * 0.05
    }));

    function drawRoundedBox(ctx, x, y, w, h, r) {
        const rad = Math.min(r, w * 0.5, h * 0.5);
        ctx.beginPath();
        ctx.moveTo(x + rad, y);
        ctx.lineTo(x + w - rad, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
        ctx.lineTo(x + w, y + h - rad);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
        ctx.lineTo(x + rad, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
        ctx.lineTo(x, y + rad);
        ctx.quadraticCurveTo(x, y, x + rad, y);
        ctx.closePath();
    }

    function getSafeWrappedStats() {
        if (weeklyWrappedStats) return weeklyWrappedStats;
        return {
            thisWeekVisits: 0,
            prevWeekVisits: 0,
            wowDeltaPct: null,
            focusPurityPct: 64,
            liveMode: liveRhythmVisualMode || 'steady',
            phaseText: '⚖️ Equilibrium Flow',
            streakText: 'Local Vault Active',
            avgSprintStr: '2.0d',
            avgDipStr: '1.2d',
            catShares: { ...cognitiveActivityDistribution },
            topDomains: []
        };
    }

    /**
     * Composites a single 800x450 (16:9) Weekly Chronos Orbit card frame at `phaseAngle`.
     */
    function renderWeeklyWrappedComposite(phaseAngle = 0) {
        if (!wrappedCanvas) return;
        const ctx = wrappedCanvas.getContext && wrappedCanvas.getContext('2d');
        if (!ctx) return;

        const W = wrappedCanvas.width || 800;
        const H = wrappedCanvas.height || 450;
        const stats = getSafeWrappedStats();

        ctx.save();

        // 1. Deep Obsidian Cosmic Background
        const bgGrad = ctx.createLinearGradient(0, 0, W, H);
        bgGrad.addColorStop(0, '#050812');
        bgGrad.addColorStop(0.52, '#0A1022');
        bgGrad.addColorStop(1, '#070C1A');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // Deterministic starlight points
        for (const st of WRAPPED_BG_STARS) {
            ctx.beginPath();
            ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(203, 213, 225, ${st.a.toFixed(2)})`;
            ctx.fill();
        }

        // Ambient radial solar nebula behind Left 3D Stage
        const phaseRgb = stats.liveMode === 'sprint'
            ? '16, 185, 129'
            : stats.liveMode === 'media'
                ? '244, 114, 182'
                : stats.liveMode === 'dip'
                    ? '56, 189, 248'
                    : '129, 140, 248';
        const stageGlow = ctx.createRadialGradient(226, 214, 12, 226, 214, 215);
        stageGlow.addColorStop(0, `rgba(${phaseRgb}, 0.20)`);
        stageGlow.addColorStop(0.55, 'rgba(99, 102, 241, 0.07)');
        stageGlow.addColorStop(1, 'rgba(5, 8, 18, 0)');
        ctx.fillStyle = stageGlow;
        ctx.fillRect(0, 0, 450, H);

        // 2. Left Stage: Render Live 2D Mind Observatory (Curiosity Threads or Causal Thought Loom)
        drawMindStageTo2D(ctx, 14, 16, 424, 392, phaseAngle);

        // Left Stage Bottom Lens Legend Pill
        drawRoundedBox(ctx, 36, 413, 380, 23, 11.5);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.font = '600 10.5px Inter, system-ui, sans-serif';
        if (mindLensMode === 'horizon') {
            ctx.fillStyle = '#FCD34D';
            ctx.fillText('🏛️ >90D Rescued', 54, 428);
            ctx.fillStyle = '#10B981';
            ctx.fillText('🌊 Focus Horizon', 184, 428);
            ctx.fillStyle = '#818CF8';
            ctx.fillText('⚡ Purity Crest', 310, 428);
        } else {
            ctx.fillStyle = '#38BDF8';
            ctx.fillText('● Spark', 62, 428);
            ctx.fillStyle = '#A78BFA';
            ctx.fillText('→ Cognitive Hub', 145, 428);
            ctx.fillStyle = '#10B981';
            ctx.fillText('→ Focus Fate', 282, 428);
        }

        // Subtle vertical divider between 2D Mind Stage & Right Telemetry Panel
        ctx.beginPath();
        ctx.moveTo(446, 26);
        ctx.lineTo(446, H - 26);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // 3. Right Telemetry Column (x: 462 .. 778)
        const RX = 462;
        const RW = 316;

        // Kicker
        ctx.font = '700 10.5px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#818CF8';
        ctx.fillText('CHRONOS ARCHIVER  •  MIND OBSERVATORY', RX, 38);

        // Hero 7D Visits Metric
        const heroNumStr = stats.thisWeekVisits.toLocaleString();
        ctx.font = '800 38px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(heroNumStr, RX, 82);

        const numW = ctx.measureText(heroNumStr).width;
        const deltaText = stats.wowDeltaPct !== null
            ? `${stats.wowDeltaPct >= 0 ? '+' : ''}${stats.wowDeltaPct}% vs prev 7D`
            : '7D Local Archive';
        const deltaPositive = stats.wowDeltaPct === null || stats.wowDeltaPct >= 0;
        ctx.font = '700 11px Inter, system-ui, sans-serif';
        const pillW = Math.min(148, ctx.measureText(deltaText).width + 20);
        const pillX = Math.min(RX + RW - pillW, RX + numW + 12);
        drawRoundedBox(ctx, pillX, 58, pillW, 24, 12);
        ctx.fillStyle = deltaPositive ? 'rgba(16, 185, 129, 0.16)' : 'rgba(56, 189, 248, 0.16)';
        ctx.fill();
        ctx.strokeStyle = deltaPositive ? 'rgba(16, 185, 129, 0.45)' : 'rgba(56, 189, 248, 0.45)';
        ctx.stroke();
        ctx.fillStyle = deltaPositive ? '#34D399' : '#38BDF8';
        ctx.fillText(deltaText, pillX + 10, 74);

        ctx.font = '500 12px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#94A3B8';
        ctx.fillText('Archived web visits across the last 7 days', RX, 102);

        // 2 Side-by-Side Glass Telemetry Cards (Focus Purity & Cognitive Cycle)
        const cardW = (RW - 10) / 2;
        drawRoundedBox(ctx, RX, 118, cardW, 64, 10);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.76)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.28)';
        ctx.stroke();
        ctx.font = '600 10px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#94A3B8';
        ctx.fillText('FOCUS PURITY', RX + 12, 137);
        ctx.font = '800 22px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#10B981';
        ctx.fillText(`${stats.focusPurityPct}%`, RX + 12, 164);
        ctx.font = '500 10px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#64748B';
        ctx.fillText('Tech • News • Search', RX + 68, 163);

        const card2X = RX + cardW + 10;
        drawRoundedBox(ctx, card2X, 118, cardW, 64, 10);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.76)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(129, 140, 248, 0.28)';
        ctx.stroke();
        ctx.font = '600 10px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#94A3B8';
        ctx.fillText('SPRINT / DIP CYCLE', card2X + 12, 137);
        ctx.font = '700 17px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#E2E8F0';
        ctx.fillText(`${stats.avgSprintStr} / ${stats.avgDipStr}`, card2X + 12, 163);

        // Live Cognitive Rhythm Phase Banner
        drawRoundedBox(ctx, RX, 194, RW, 34, 9);
        ctx.fillStyle = `rgba(${phaseRgb}, 0.13)`;
        ctx.fill();
        ctx.strokeStyle = `rgba(${phaseRgb}, 0.42)`;
        ctx.stroke();
        ctx.font = '700 11.5px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#F1F5F9';
        const phaseBannerStr = `${stats.phaseText}  •  ${stats.streakText}`;
        ctx.fillText(phaseBannerStr.slice(0, 44), RX + 12, 215);

        // 6-Category Orbital Spectrum Bar
        ctx.font = '600 10px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#94A3B8';
        ctx.fillText('CATEGORY SPECTRUM (7D)', RX, 248);

        const barY = 256;
        const barH = 10;
        drawRoundedBox(ctx, RX, barY, RW, barH, 5);
        ctx.save();
        ctx.clip();
        let curX = RX;
        for (const cat of CATEGORY_ORDER) {
            const share = Math.max(0, stats.catShares[cat] || 0);
            const segW = share * RW;
            if (segW > 0.5) {
                ctx.fillStyle = CATEGORY_META[cat].color;
                ctx.fillRect(curX, barY, segW + 0.6, barH);
                curX += segW;
            }
        }
        ctx.restore();

        // Top 3 Category Pills under Spectrum Bar
        const topCats = [...CATEGORY_ORDER]
            .sort((a, b) => (stats.catShares[b] || 0) - (stats.catShares[a] || 0))
            .slice(0, 3);
        let catLegendX = RX;
        ctx.font = '600 10.5px Inter, system-ui, sans-serif';
        for (const cat of topCats) {
            const meta = CATEGORY_META[cat];
            const pct = Math.round((stats.catShares[cat] || 0) * 100);
            ctx.fillStyle = meta.color;
            ctx.fillText('●', catLegendX, 283);
            ctx.fillStyle = '#CBD5E1';
            const txt = `${meta.short} ${pct}%`;
            ctx.fillText(txt, catLegendX + 11, 283);
            catLegendX += ctx.measureText(txt).width + 26;
        }

        // Privacy-Controlled Section (Anonymous Vault vs Top 3 Orbiting Domains)
        drawRoundedBox(ctx, RX, 298, RW, 94, 10);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.stroke();

        if (!wrappedShowTopDomains) {
            ctx.font = '700 11px Inter, system-ui, sans-serif';
            ctx.fillStyle = '#A78BFA';
            ctx.fillText('🔒 ZERO-CLOUD PRIVATE VAULT', RX + 14, 322);
            ctx.font = '500 11.5px Inter, system-ui, sans-serif';
            ctx.fillStyle = '#E2E8F0';
            ctx.fillText('Domain names hidden (Anonymous Stats Mode)', RX + 14, 344);
            ctx.font = '500 10.5px Inter, system-ui, sans-serif';
            ctx.fillStyle = '#94A3B8';
            ctx.fillText('100% Local IndexedDB • Uncapped Beyond 90 Days', RX + 14, 366);
        } else {
            ctx.font = '700 10px Inter, system-ui, sans-serif';
            ctx.fillStyle = '#94A3B8';
            ctx.fillText('TOP VISITED SITES (7D)', RX + 14, 318);

            const doms = stats.topDomains || [];
            if (doms.length === 0) {
                ctx.font = '500 11.5px Inter, system-ui, sans-serif';
                ctx.fillStyle = '#94A3B8';
                ctx.fillText('No domain visits recorded in the last 7 days.', RX + 14, 348);
            } else {
                for (let i = 0; i < Math.min(3, doms.length); i++) {
                    const item = doms[i];
                    const m = CATEGORY_META[item.category] || CATEGORY_META['Tech & Learning'];
                    const rowY = 338 + i * 20;
                    ctx.fillStyle = m.color;
                    ctx.font = '700 11px Inter, system-ui, sans-serif';
                    ctx.fillText(`${i + 1}.`, RX + 14, rowY);
                    ctx.fillStyle = '#F1F5F9';
                    ctx.font = '600 11.5px Inter, system-ui, sans-serif';
                    const domTrunc = item.domain.length > 26 ? item.domain.slice(0, 24) + '…' : item.domain;
                    ctx.fillText(domTrunc, RX + 32, rowY);

                    const cntStr = `${item.count.toLocaleString()} visits`;
                    ctx.font = '600 10.5px Inter, system-ui, sans-serif';
                    ctx.fillStyle = '#94A3B8';
                    ctx.fillText(cntStr, RX + RW - ctx.measureText(cntStr).width - 14, rowY);
                }
            }
        }

        // Brand Footer (Organic Discovery Tag on Shared GIFs/PNGs)
        ctx.font = '700 11px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#CBD5E1';
        ctx.fillText('⏳ ChronosArchiver • Chrome Extension', RX, 422);

        const rightTag = '>90D Offline Vault';
        ctx.font = '600 10.5px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#64748B';
        ctx.fillText(rightTag, RX + RW - ctx.measureText(rightTag).width, 422);

        // Crisp Outer Card Border
        drawRoundedBox(ctx, 1, 1, W - 2, H - 2, 14);
        ctx.strokeStyle = 'rgba(129, 140, 248, 0.30)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.restore();
    }

    function stepWrappedPreviewLoop(ts = 0) {
        if (!wrappedDialog || !wrappedDialog.open) {
            wrappedPreviewAnimId = null;
            return;
        }
        if (!isEncodingWrappedGif) {
            const dt = lastWrappedPreviewTs > 0
                ? Math.min(0.05, Math.max(0.001, (ts - lastWrappedPreviewTs) * 0.001))
                : 0.016;
            lastWrappedPreviewTs = ts;
            if (!prefersReducedMotionQuery.matches) {
                wrappedPreviewPhase = (wrappedPreviewPhase + dt * 0.65) % (Math.PI * 2);
            }
            renderWeeklyWrappedComposite(wrappedPreviewPhase);
        }
        wrappedPreviewAnimId = requestAnimationFrame(stepWrappedPreviewLoop);
    }

    function stopWrappedPreviewLoop() {
        if (wrappedPreviewAnimId) {
            cancelAnimationFrame(wrappedPreviewAnimId);
            wrappedPreviewAnimId = null;
        }
        lastWrappedPreviewTs = 0;
        resizeBrainCanvas();
    }

    async function ensureWeeklyWrappedTopDomains() {
        if (!weeklyWrappedStats || (weeklyWrappedStats.topDomains && weeklyWrappedStats.topDomains.length > 0)) return;
        try {
            const since7d = Date.now() - (7 * 24 * 60 * 60 * 1000);
            const domCounts = new Map();
            await db.visits.where('timestamp').aboveOrEqual(since7d).each(r => {
                if (!r || !r.domain) return;
                const cleanDom = r.domain.toLowerCase().trim().replace(/^www\./, '');
                if (!cleanDom || cleanDom === 'unknown') return;
                const cur = domCounts.get(cleanDom);
                if (cur) {
                    cur.count++;
                } else {
                    domCounts.set(cleanDom, { domain: cleanDom, count: 1, category: classifyVisit(r) });
                }
            });
            weeklyWrappedStats.topDomains = Array.from(domCounts.values())
                .sort((a, b) => b.count - a.count)
                .slice(0, 3);
        } catch (_) {}
    }

    async function openWeeklyWrappedDialog() {
        if (!wrappedDialog) return;
        if (wrappedProgressWrap && !isEncodingWrappedGif) {
            wrappedProgressWrap.classList.add('hidden');
        }
        if (!observatoryData) await refreshMindObservatory(false);
        if (!weeklyWrappedStats) await analyzeCognitiveRhythm(rhythmWindowDays);
        if (wrappedShowTopDomains) await ensureWeeklyWrappedTopDomains();
        renderWeeklyWrappedComposite(wrappedPreviewPhase);
        if (!wrappedDialog.open) {
            wrappedDialog.showModal();
        }
        if (!wrappedPreviewAnimId) {
            lastWrappedPreviewTs = 0;
            wrappedPreviewAnimId = requestAnimationFrame(stepWrappedPreviewLoop);
        }
    }

    function triggerLocalBlobDownload(blob, filename) {
        const url = URL.createObjectURL(blob);
        if (typeof chrome !== 'undefined' && chrome.downloads && typeof chrome.downloads.download === 'function') {
            chrome.downloads.download({
                url,
                filename,
                saveAs: true
            }, () => {
                setTimeout(() => URL.revokeObjectURL(url), 60000);
            });
        } else {
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        }
    }

    async function exportWeeklyWrappedGif() {
        if (isEncodingWrappedGif || !wrappedCanvas || typeof ChronosGifEncoder === 'undefined') return;
        const ctx = wrappedCanvas.getContext && wrappedCanvas.getContext('2d');
        if (!ctx) return;

        isEncodingWrappedGif = true;
        if (btnDownloadWrappedGif) {
            btnDownloadWrappedGif.disabled = true;
            btnDownloadWrappedGif.textContent = '⏳ Encoding Pulse GIF...';
        }
        if (wrappedProgressWrap) wrappedProgressWrap.classList.remove('hidden');
        if (wrappedProgressBar) wrappedProgressBar.style.width = '2%';
        if (wrappedStatusEl) wrappedStatusEl.textContent = 'Rendering seamless Mind Observatory frames (0/32)...';

        try {
            const W = wrappedCanvas.width || 800;
            const H = wrappedCanvas.height || 450;
            const TOTAL_FRAMES = 32;
            const FRAME_DELAY_MS = 70; // 32 * 70ms = 2.24s seamless pulse loop

            const encoder = new ChronosGifEncoder(W, H, {
                delayMs: FRAME_DELAY_MS,
                repeat: 0,
                sampleStride: 3,
                dither: true
            });

            for (let k = 0; k < TOTAL_FRAMES; k++) {
                const phase = (k / TOTAL_FRAMES) * Math.PI * 2;
                renderWeeklyWrappedComposite(phase);
                const imgData = ctx.getImageData(0, 0, W, H);
                encoder.addFrame(imgData.data, { delayMs: FRAME_DELAY_MS });

                const pct = Math.round(((k + 1) / TOTAL_FRAMES) * 100);
                if (wrappedProgressBar) wrappedProgressBar.style.width = `${pct}%`;
                if (wrappedStatusEl) {
                    wrappedStatusEl.textContent = `Encoding seamless Mind Observatory loop (${k + 1}/${TOTAL_FRAMES} frames • ${pct}%)...`;
                }

                if (k % 4 === 3) {
                    await new Promise(resolve => setTimeout(resolve, 0));
                }
            }

            const gifBlob = encoder.finishBlob(Blob);
            const dateStamp = new Date().toISOString().slice(0, 10);
            triggerLocalBlobDownload(gifBlob, `chronos-weekly-mind-${dateStamp}.gif`);

            if (wrappedStatusEl) {
                const kb = Math.round(gifBlob.size / 1024);
                wrappedStatusEl.textContent = `✅ Seamless Mind Observatory GIF ready (${kb.toLocaleString()} KB)! Share on X, Reddit, or Discord.`;
            }
        } catch (err) {
            console.error('[ChronosDashboard] Weekly GIF export error:', err);
            if (wrappedStatusEl) {
                wrappedStatusEl.textContent = `⚠️ GIF export failed: ${err.message}`;
            }
        } finally {
            isEncodingWrappedGif = false;
            if (btnDownloadWrappedGif) {
                btnDownloadWrappedGif.disabled = false;
                btnDownloadWrappedGif.textContent = '🎞️ Export Looping GIF';
            }
            resizeBrainCanvas();
        }
    }

    async function copyWeeklyWrappedPng() {
        if (!wrappedCanvas || !btnCopyWrappedPng) return;
        renderWeeklyWrappedComposite(wrappedPreviewPhase);
        try {
            const blob = await new Promise(resolve => wrappedCanvas.toBlob(resolve, 'image/png'));
            if (blob && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                const orig = btnCopyWrappedPng.textContent;
                btnCopyWrappedPng.textContent = '✅ Copied PNG!';
                setTimeout(() => { btnCopyWrappedPng.textContent = orig; }, 2000);
            } else if (blob) {
                const dateStamp = new Date().toISOString().slice(0, 10);
                triggerLocalBlobDownload(blob, `chronos-weekly-mind-${dateStamp}.png`);
            }
        } catch (err) {
            console.warn('[ChronosDashboard] Clipboard PNG copy fallback:', err);
        }
    }

    async function downloadWeeklyWrappedPng() {
        if (!wrappedCanvas) return;
        renderWeeklyWrappedComposite(wrappedPreviewPhase);
        const blob = await new Promise(resolve => wrappedCanvas.toBlob(resolve, 'image/png'));
        if (blob) {
            const dateStamp = new Date().toISOString().slice(0, 10);
            triggerLocalBlobDownload(blob, `chronos-weekly-mind-${dateStamp}.png`);
        }
    }

    // ----------------------------------------------------
    // USER EVENT BINDINGS
    // ----------------------------------------------------

    function setupEventListeners() {
        // Keyword search input (debounced search update)
        let searchTimeout = null;
        searchInput.addEventListener('input', () => {
            if (searchInput.value.trim().length > 0) {
                btnClearSearch.classList.remove('hidden');
            } else {
                btnClearSearch.classList.add('hidden');
            }

            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => {
                runFilterAndQuery();
            }, 300); // 300ms debounce
        });

        btnClearSearch.addEventListener('click', () => {
            searchInput.value = '';
            btnClearSearch.classList.add('hidden');
            runFilterAndQuery();
        });

        // Sorting
        sortSelect.addEventListener('change', () => {
            sortOrder = sortSelect.value;
            runFilterAndQuery();
        });

        // 3-Mode Browsing Chronicle Switcher (Stream | Sessions | Unique Pages)
        document.querySelectorAll('#chronicle-mode-pills .pill-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                setChronicleViewMode(btn.getAttribute('data-view-mode') || 'stream');
            });
        });

        // >90D Rescued Vault Quick Toggle (Header Stat Card & Chronicle Pill)
        btnToggleRescued?.addEventListener('click', () => toggleRescuedFilter());
        statRescuedCard?.addEventListener('click', () => toggleRescuedFilter());

        // Date selection (using local midnight to avoid UTC offsets!)
        filterStartDate.addEventListener('change', () => {
            const val = filterStartDate.value;
            if (val) {
                const [y, m, d] = val.split('-').map(Number);
                startDateFilter = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
            } else {
                startDateFilter = null;
            }
            renderRhythmWaveCanvas();
            runFilterAndQuery();
        });

        filterEndDate.addEventListener('change', () => {
            const val = filterEndDate.value;
            if (val) {
                const [y, m, d] = val.split('-').map(Number);
                endDateFilter = new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
            } else {
                endDateFilter = null;
            }
            renderRhythmWaveCanvas();
            runFilterAndQuery();
        });

        // Reset all filters button
        btnResetFilters.addEventListener('click', () => {
            searchInput.value = '';
            btnClearSearch.classList.add('hidden');
            if (searchKbdHint) searchKbdHint.classList.remove('hidden');
            sortSelect.value = 'desc';
            sortOrder = 'desc';
            filterStartDate.value = '';
            filterEndDate.value = '';
            startDateFilter = null;
            endDateFilter = null;
            activeRescuedFilter = false;
            activeDomainFilter = null;
            activeCategoryFilter = null;
            activeBundleFilter = null;
            activeHorizonFilter = null;
            activeLoomFilter = null;
            focusedMindCategory = null;
            activeDayOfWeekFilter = null;
            activeHourOfDayFilter = null;
            unfilteredGroupHydrateCap = DEFAULT_UNFILTERED_GROUP_CAP;
            expandedSessionIds.clear();
            syncRescuedToggleButtons();
            updateHudCategoryHighlight();
            drawMindObservatoryCanvas();
            renderRhythmWaveCanvas();
            
            // Clear active cell highlights
            if (heatmapGridContainer) {
                heatmapGridContainer.querySelectorAll('.heatmap-cell').forEach(c => {
                    c.classList.remove('selected-cell');
                });
            }
            runFilterAndQuery();
        });

        // Close Drilldown panel
        if (btnCloseDrilldown) {
            btnCloseDrilldown.addEventListener('click', () => {
                activeDomainFilter = null;
                runFilterAndQuery();
            });
        }

        // Heatmap Time-Window Pills (90D | 6M | 1Y | All)
        const heatmapPillBtns = document.querySelectorAll('#heatmap-time-pills .pill-btn');
        heatmapPillBtns.forEach(pBtn => {
            pBtn.addEventListener('click', async () => {
                heatmapPillBtns.forEach(b => b.classList.remove('active'));
                pBtn.classList.add('active');
                const range = pBtn.getAttribute('data-range');
                heatmapTimeRange = range === 'all' ? 'all' : parseInt(range, 10);
                await renderHeatmap(heatmapTimeRange);
                await updateInsights();
            });
        });

        // Top Domains Time-Window Pills (30D | 90D | 6M | 1Y | All)
        const domainsPillBtns = document.querySelectorAll('#domains-time-pills .pill-btn');
        domainsPillBtns.forEach(pBtn => {
            pBtn.addEventListener('click', async () => {
                domainsPillBtns.forEach(b => b.classList.remove('active'));
                pBtn.classList.add('active');
                const range = pBtn.getAttribute('data-range');
                domainsTimeRange = range === 'all' ? 'all' : parseInt(range, 10);
                await renderTopDomainsChart(domainsTimeRange);
            });
        });

        // Keywords Time-Window Pills
        const keywordsPillBtns = document.querySelectorAll('#keywords-time-pills .pill-btn');
        keywordsPillBtns.forEach(pBtn => {
            pBtn.addEventListener('click', async () => {
                keywordsPillBtns.forEach(b => b.classList.remove('active'));
                pBtn.classList.add('active');
                const range = pBtn.getAttribute('data-range');
                keywordsTimeRange = range === 'all' ? 'all' : parseInt(range, 10);
                await renderKeywordsChart(keywordsTimeRange);
            });
        });

        // Trends Time-Window Pills (14D | 30D | 90D | 6M | 1Y | All)
        const trendsPillBtns = document.querySelectorAll('#trends-time-pills .pill-btn');
        trendsPillBtns.forEach(pBtn => {
            pBtn.addEventListener('click', async () => {
                trendsPillBtns.forEach(b => b.classList.remove('active'));
                pBtn.classList.add('active');
                const raw = pBtn.getAttribute('data-range');
                trendsTimeRange = raw === 'all' ? 'all' : parseInt(raw, 10);
                await renderTrendsChart(trendsTimeRange);
            });
        });

        // Dedicated Cognitive Rhythm Calibration Window Pills (14D / 30D / 60D)
        const rhythmPillBtns = document.querySelectorAll('#rhythm-window-pills .pill-btn');
        rhythmPillBtns.forEach(pBtn => {
            pBtn.addEventListener('click', async () => {
                rhythmPillBtns.forEach(b => b.classList.remove('active'));
                pBtn.classList.add('active');
                const days = parseInt(pBtn.getAttribute('data-rhythm-days'), 10);
                if (!Number.isNaN(days) && days > 0) {
                    rhythmWindowDays = days;
                    await analyzeCognitiveRhythm(rhythmWindowDays);
                    await updateInsights();
                }
            });
        });

        // Interactive Sprint-Dip Refractory Wave Oscilloscope (Hover Tooltip + Click Day Filter)
        const waveCanvas = document.getElementById('rhythm-wave-canvas');
        const waveTooltip = document.getElementById('rhythm-wave-tooltip');
        if (waveCanvas) {
            const getWaveDayIndex = (clientX) => {
                if (!rhythmWaveSeries || rhythmWaveSeries.daysCount <= 0) return -1;
                const rect = waveCanvas.getBoundingClientRect();
                if (rect.width <= 0) return -1;
                const padX = 10;
                const plotW = Math.max(10, rect.width - padX * 2);
                const relX = clientX - rect.left - padX;
                if (rhythmWaveSeries.daysCount === 1) return 0;
                const rawIdx = Math.round((relX / plotW) * (rhythmWaveSeries.daysCount - 1));
                return Math.max(0, Math.min(rhythmWaveSeries.daysCount - 1, rawIdx));
            };

            waveCanvas.addEventListener('mousemove', (e) => {
                const idx = getWaveDayIndex(e.clientX);
                if (idx < 0 || !rhythmWaveSeries) return;

                hoveredRhythmDayIdx = idx;
                renderRhythmWaveCanvas();

                if (waveTooltip) {
                    const rect = waveCanvas.getBoundingClientRect();
                    const dd = rhythmWaveSeries.dayDates[idx];
                    const raw = rhythmWaveSeries.dailyTotals[idx] || 0;
                    const deep = rhythmWaveSeries.dailyDeepFocus[idx] || 0;
                    const focusPct = raw > 0 ? Math.round((deep / raw) * 100) : 0;
                    const ph = rhythmWaveSeries.dayPhases[idx];
                    const phIcon = ph === 'sprint' ? '⚡ Sprint' : ph === 'media' ? '🍿 Media' : ph === 'dip' ? '🌊 Dip' : '⚖️ Steady';

                    const clampedX = Math.max(75, Math.min(rect.width - 75, e.clientX - rect.left));
                    waveTooltip.style.setProperty('--wtx', `${clampedX.toFixed(1)}px`);
                    waveTooltip.textContent = `${dd.label} • ${phIcon} • ${raw.toLocaleString()} visits (${focusPct}% Focus)`;
                    waveTooltip.classList.remove('hidden');
                }
            });

            waveCanvas.addEventListener('mouseleave', () => {
                hoveredRhythmDayIdx = -1;
                if (waveTooltip) waveTooltip.classList.add('hidden');
                renderRhythmWaveCanvas();
            });

            waveCanvas.addEventListener('click', (e) => {
                const idx = getWaveDayIndex(e.clientX);
                if (idx < 0 || !rhythmWaveSeries) return;
                const dd = rhythmWaveSeries.dayDates[idx];
                if (!dd) return;

                if (startDateFilter === dd.startTs && endDateFilter === dd.endTs) {
                    startDateFilter = null;
                    endDateFilter = null;
                    filterStartDate.value = '';
                    filterEndDate.value = '';
                } else {
                    startDateFilter = dd.startTs;
                    endDateFilter = dd.endTs;
                    filterStartDate.value = dd.isoDate;
                    filterEndDate.value = dd.isoDate;
                }
                renderRhythmWaveCanvas();
                runFilterAndQuery();
            });
        }

        // Top-Layer Custom Category Rules Dialog Controls
        document.getElementById('btn-open-rules-mind')?.addEventListener('click', () => openRulesDialog());
        document.getElementById('btn-open-rules-trends')?.addEventListener('click', () => openRulesDialog());
        document.getElementById('btn-close-rules-dialog')?.addEventListener('click', () => closeTopLayer(rulesDialog));

        if (rulesDialog) {
            rulesDialog.addEventListener('cancel', (e) => {
                e.preventDefault();
                closeTopLayer(rulesDialog);
            });

            rulesDialog.addEventListener('close', () => {
                rulesDialog.returnValue = '';
            });

            // Light-dismiss fallback when declarative closedby="any" is unavailable
            if (!('closedBy' in HTMLDialogElement.prototype)) {
                let pointerDownOutside = false;
                const isOutside = (ev) => {
                    const r = rulesDialog.getBoundingClientRect();
                    return ev.clientX < r.left || ev.clientX > r.right ||
                           ev.clientY < r.top || ev.clientY > r.bottom;
                };
                rulesDialog.addEventListener('pointerdown', (ev) => {
                    pointerDownOutside = isOutside(ev);
                });
                rulesDialog.addEventListener('pointerup', (ev) => {
                    if (pointerDownOutside && isOutside(ev)) {
                        closeTopLayer(rulesDialog);
                    }
                    pointerDownOutside = false;
                });
            }
        }

        if (ruleTestInput) {
            ruleTestInput.addEventListener('input', updateSandboxPreview);
        }

        if (customRuleForm) {
            customRuleForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const pat = rulePatternInput ? rulePatternInput.value : '';
                const sc = ruleScopeSelect ? ruleScopeSelect.value : 'auto';
                const cat = ruleCategorySelect ? ruleCategorySelect.value : 'Tech & Learning';
                if (!pat.trim()) return;
                if (rulePatternInput) rulePatternInput.value = '';
                await upsertCustomRule(pat, sc, cat);
            });
        }

        document.querySelectorAll('.workflow-pack-btn').forEach(packBtn => {
            packBtn.addEventListener('click', async () => {
                const packKey = packBtn.getAttribute('data-pack') || '';
                if (packKey) await toggleWorkflowRulePack(packKey);
            });
        });

        document.querySelectorAll('.preset-chip').forEach(chip => {
            chip.addEventListener('click', async () => {
                const pat = chip.getAttribute('data-pattern') || '';
                const sc = chip.getAttribute('data-scope') || 'auto';
                const cat = chip.getAttribute('data-cat') || 'Tech & Learning';
                await upsertCustomRule(pat, sc, cat);
            });
        });

        if (customRulesListEl) {
            customRulesListEl.addEventListener('click', async (e) => {
                const delBtn = e.target.closest('.rule-delete-btn');
                if (!delBtn) return;
                const id = delBtn.getAttribute('data-rule-id');
                if (!id) return;
                customCategoryRules = customCategoryRules.filter(r => r.id !== id);
                await recalibrateAfterRuleChange();
            });
        }

        // Top-Layer Shareable Weekly Chronos Wrapped GIF Studio Controls
        document.getElementById('btn-open-weekly-gif')?.addEventListener('click', () => openWeeklyWrappedDialog());
        document.getElementById('btn-close-wrapped-dialog')?.addEventListener('click', () => closeTopLayer(wrappedDialog));
        btnDownloadWrappedGif?.addEventListener('click', () => exportWeeklyWrappedGif());
        btnCopyWrappedPng?.addEventListener('click', () => copyWeeklyWrappedPng());
        btnDownloadWrappedPng?.addEventListener('click', () => downloadWeeklyWrappedPng());

        document.querySelectorAll('#wrapped-privacy-pills .pill-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                document.querySelectorAll('#wrapped-privacy-pills .pill-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                wrappedShowTopDomains = btn.getAttribute('data-show-domains') === 'true';
                if (wrappedShowTopDomains) await ensureWeeklyWrappedTopDomains();
                renderWeeklyWrappedComposite(wrappedPreviewPhase);
            });
        });

        if (wrappedDialog) {
            wrappedDialog.addEventListener('cancel', (e) => {
                e.preventDefault();
                closeTopLayer(wrappedDialog);
            });

            wrappedDialog.addEventListener('close', () => {
                wrappedDialog.returnValue = '';
                stopWrappedPreviewLoop();
            });

            if (!('closedBy' in HTMLDialogElement.prototype)) {
                let pointerDownOutside = false;
                const isOutside = (ev) => {
                    const r = wrappedDialog.getBoundingClientRect();
                    return ev.clientX < r.left || ev.clientX > r.right ||
                           ev.clientY < r.top || ev.clientY > r.bottom;
                };
                wrappedDialog.addEventListener('pointerdown', (ev) => {
                    pointerDownOutside = isOutside(ev);
                });
                wrappedDialog.addEventListener('pointerup', (ev) => {
                    if (pointerDownOutside && isOutside(ev)) {
                        closeTopLayer(wrappedDialog);
                    }
                    pointerDownOutside = false;
                });
            }
        }

        // Global keyboard shortcuts: `/` or `Ctrl+K` / `Cmd+K` focuses Search; `Escape` exits Expanded Workbench
        document.addEventListener('keydown', (e) => {
            const modalOpen = Boolean((rulesDialog && rulesDialog.open) || (wrappedDialog && wrappedDialog.open));
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !modalOpen) {
                e.preventDefault();
                searchInput?.focus();
                searchInput?.select();
                return;
            }
            if (e.key === '/' && !modalOpen) {
                const tag = (document.activeElement?.tagName || '').toUpperCase();
                if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
                    e.preventDefault();
                    searchInput?.focus();
                    return;
                }
            }
            if (e.key === 'Escape' && isMindExpanded && !modalOpen) {
                toggleMindExpandMode(false);
            }
        });

        // Premium Segmented Control Tabs Event Listeners
        const tabButtons = document.querySelectorAll('.tab-btn');
        const tabPanels = document.querySelectorAll('.analytics-tab-panel');

        tabButtons.forEach(btn => {
            btn.addEventListener('click', async () => {
                const targetTabId = btn.getAttribute('data-tab');
                if (!targetTabId) return;
                activeAnalyticsTab = targetTabId;

                // Deactivate all tab buttons and panels
                tabButtons.forEach(b => b.classList.remove('active'));
                tabPanels.forEach(p => p.classList.remove('active'));

                // Activate clicked button and target panel
                btn.classList.add('active');
                const targetPanel = document.getElementById(targetTabId);
                if (targetPanel) {
                    targetPanel.classList.add('active');
                }

                // Auto-collapse workbench if leaving Mind tab while expanded
                if (targetTabId !== 'tab-mind' && isMindExpanded) {
                    toggleMindExpandMode(false);
                }

                // Lazy-hydrate analytics panel on first open (or after custom rule changes)
                await ensureAnalyticsTabHydrated(targetTabId);

                // Activate or pause Mind Observatory (event-driven, 0% idle CPU)
                if (targetTabId === 'tab-mind') {
                    startMindscapeAnimation();
                } else {
                    stopMindscapeAnimation();
                }

                // Smooth Chart.js redraw to fix 0-width dimensions from hidden tab state
                setTimeout(() => {
                    if (targetTabId === 'tab-domains' && chartDomains) {
                        chartDomains.resize();
                        chartDomains.update();
                    } else if (targetTabId === 'tab-trends' && chartTrends) {
                        chartTrends.resize();
                        chartTrends.update();
                    } else if (targetTabId === 'tab-keywords' && chartKeywords) {
                        chartKeywords.resize();
                        chartKeywords.update();
                    } else if (targetTabId === 'tab-mind') {
                        resizeBrainCanvas();
                        renderRhythmWaveCanvas();
                    }
                }, 40);
            });
        });

        window.addEventListener('resize', () => {
            if (isMindTabActive) {
                resizeBrainCanvas();
                renderRhythmWaveCanvas();
            }
            if (isMindExpanded) {
                renderVirtualItems();
            }
        });
    }

    // ----------------------------------------------------
    // HELPERS
    // ----------------------------------------------------

    function escapeHtml(str) {
        if (!str) return '';
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    // Start everything!
    await initDashboard();
});
