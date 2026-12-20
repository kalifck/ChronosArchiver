/**
 * background.js
 * Background service worker for ChronosArchiver Chrome Extension.
 * Handles high-performance asynchronous history ingestion with debouncing.
 */

// Import Dexie and Database Schema
importScripts('vendor/dexie.min.js', 'db.js');

// In-memory queue to batch inserts
let inMemoryQueue = [];
let flushTimer = null;

const FLUSH_INTERVAL_MS = 5000; // 5 seconds
const MAX_QUEUE_SIZE = 100; // Trigger immediate batch insert if buffer is full
const VISIT_COOLDOWN_MS = 15000; // 15s exact-URL cooldown prevents SPA pushState / reload burst duplicates
const recentVisitCooldown = new Map();

/**
 * Re-resolves missing 'Untitled Page' titles against Chrome's native history
 * after the 5-second queue delay (giving pages time to commit <title>).
 */
async function resolveMissingTitles(items) {
    if (typeof chrome === 'undefined' || !chrome.history || typeof chrome.history.search !== 'function') return;
    const untitled = items.filter(it => !it.title || it.title === 'Untitled Page');
    if (untitled.length === 0) return;

    const uniqueUrls = [...new Set(untitled.map(it => it.url))].slice(0, 40);
    const resolvedMap = new Map();

    await Promise.all(uniqueUrls.map(targetUrl => new Promise(resolve => {
        try {
            chrome.history.search({ text: targetUrl, maxResults: 5 }, (results) => {
                if (Array.isArray(results)) {
                    const match = results.find(
                        r => r && r.url === targetUrl && r.title && r.title.trim() && r.title !== 'Untitled Page'
                    );
                    if (match) resolvedMap.set(targetUrl, match.title.trim());
                }
                resolve();
            });
        } catch (_) {
            resolve();
        }
    })));

    if (resolvedMap.size > 0) {
        for (const it of untitled) {
            if (resolvedMap.has(it.url)) {
                it.title = resolvedMap.get(it.url);
            }
        }
    }
}

/**
 * Commits all items in the in-memory queue to IndexedDB.
 * Clears the buffer and resets timers.
 */
async function flushQueue() {
    if (inMemoryQueue.length === 0) return;

    // Snapshot the current queue and clear the main buffer
    const itemsToInsert = [...inMemoryQueue];
    inMemoryQueue = [];

    // Clear timer reference
    if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
    }

    try {
        await resolveMissingTitles(itemsToInsert);
        console.log(`[ChronosArchiver] Flushing batch of ${itemsToInsert.length} visits to local database.`);
        await bulkInsertVisits(itemsToInsert);
    } catch (error) {
        console.error('[ChronosArchiver] Error during batch history save:', error);
        // Put items back in queue if the write failed to avoid data loss
        inMemoryQueue = [...itemsToInsert, ...inMemoryQueue];
    }
}

/**
 * Imports existing browser history up to a specified number of days.
 * @param {number} days 
 * @returns {Promise<void>}
 */
async function importExistingHistory(days) {
    const startTime = Date.now() - (days * 24 * 60 * 60 * 1000);
    console.log(`[ChronosArchiver] Fetching existing Chrome history since ${new Date(startTime).toLocaleString()}...`);

    return new Promise((resolve) => {
        chrome.history.search({
            text: '',
            startTime: startTime,
            maxResults: 150000 // Retrieve a generous history range
        }, async (historyItems) => {
            if (!historyItems || historyItems.length === 0) {
                console.log('[ChronosArchiver] No pre-existing Chrome history found.');
                resolve();
                return;
            }

            console.log(`[ChronosArchiver] Found ${historyItems.length} historical items in Chrome. Populating database...`);

            const visits = historyItems.map(item => ({
                url: item.url,
                title: item.title || 'Untitled Page',
                timestamp: item.lastVisitTime || Date.now()
            }));

            // Insert records in small chunks to avoid database connection lockups
            const chunkSize = 3000;
            try {
                for (let i = 0; i < visits.length; i += chunkSize) {
                    const chunk = visits.slice(i, i + chunkSize);
                    await bulkInsertVisits(chunk);
                }
                console.log(`[ChronosArchiver] Successfully imported ${visits.length} past Chrome history records!`);
            } catch (err) {
                console.error('[ChronosArchiver] Failed to bulk insert historical records:', err);
            }
            resolve();
        });
    });
}

/**
 * Verifies if initial import has been completed previously.
 * Uses persistent 'meta' table so wiped databases are never automatically re-populated.
 */
async function checkAndInitializeDatabase() {
    try {
        await db.open();
        const metaRecord = await db.meta.get('initialImportDone');
        if (metaRecord && metaRecord.value) {
            console.log('[ChronosArchiver] Startup check: Initial history import already completed previously.');
            return;
        }

        const count = await db.visits.count();
        console.log(`[ChronosArchiver] Startup check: Database contains ${count} visits.`);
        if (count === 0) {
            console.log('[ChronosArchiver] Database is empty on fresh install. Running initial 90-day history import...');
            await importExistingHistory(90);
        }

        // Persist flag so future service worker wakeups or DB wipes do not re-trigger this
        await db.meta.put({ key: 'initialImportDone', value: true, completedAt: Date.now() });
    } catch (e) {
        console.error('[ChronosArchiver] Database startup initialization failed:', e);
    }
}

// Run startup check immediately
checkAndInitializeDatabase();

// 1. Listen to history.onVisited
chrome.history.onVisited.addListener((historyItem) => {
    const url = historyItem.url || '';

    // Ignore internal or non-web schemes to avoid polluting analytics
    if (!url || (!url.startsWith('http://') && !url.startsWith('https://'))) {
        return;
    }

    const visitTs = Math.round(historyItem.lastVisitTime || Date.now());

    // 15s exact-URL cooldown filters rapid SPA pushState / reload bounces without dropping real navigation
    const prevSeenTs = recentVisitCooldown.get(url);
    if (prevSeenTs !== undefined && Math.abs(visitTs - prevSeenTs) < VISIT_COOLDOWN_MS) {
        return;
    }
    recentVisitCooldown.set(url, visitTs);
    if (recentVisitCooldown.size > 600) {
        const oldestUrl = recentVisitCooldown.keys().next().value;
        if (oldestUrl !== undefined) recentVisitCooldown.delete(oldestUrl);
    }

    // Record visit details
    const visitRecord = {
        url: url,
        title: historyItem.title || 'Untitled Page',
        timestamp: visitTs
    };

    inMemoryQueue.push(visitRecord);

    // If buffer exceeds threshold, flush immediately to avoid RAM build-up and disk overhead
    if (inMemoryQueue.length >= MAX_QUEUE_SIZE) {
        flushQueue();
    } else if (!flushTimer) {
        // Otherwise, set a debounced timeout of 5 seconds to write to disk in a single batch
        flushTimer = setTimeout(flushQueue, FLUSH_INTERVAL_MS);
    }
});

// 2. Handle Extension Icon Clicks -> Open high-performance dashboard
chrome.action.onClicked.addListener(() => {
    chrome.tabs.create({ url: 'dashboard.html' });
});

// 3. Trigger automatic import on first install
chrome.runtime.onInstalled.addListener(async (details) => {
    console.log(`[ChronosArchiver] Extension runtime installed. Reason: ${details.reason}`);
    if (details.reason === 'install') {
        await checkAndInitializeDatabase();
    }
});

// 4. Handle manual re-import requests from Settings page
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message && message.type === 'TRIGGER_NATIVE_IMPORT') {
        console.log('[ChronosArchiver] Manual history re-import requested via options...');
        importExistingHistory(message.days || 90)
            .then(() => sendResponse({ success: true }))
            .catch(err => sendResponse({ success: false, error: err.message }));
        return true; // Keep channel open for async response
    }
});

// 5. Prevent Data Loss on Service Worker Suspend
chrome.runtime.onSuspend.addListener(() => {
    console.log('[ChronosArchiver] Service worker suspending. Flushing remaining queue...');
    flushQueue();
});
