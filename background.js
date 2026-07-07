import { ACTIONS, STATUS } from './utils/constants.js';
import { logger } from './utils/helpers.js';
import { messaging } from './utils/messaging.js';
import { storage } from './utils/storage.js';
import { uploadJobsToGoogleSheets } from './utils/googleSheets.js';

function reportFailure(stepName, error, file, func, line, fix) {
  console.error(`Failed Step: ${stepName}\nExact file: ${file}\nExact function: ${func}\nExact line: ${line}\nRoot cause: ${error.message || error}\nSolution: ${fix}`);
}

console.log('Extension Loaded');

// Keep dynamic status tracking in service worker memory
let currentStatus = STATUS.IDLE;
let activeTabId = null;

// Initialize storage schema on installation
chrome.runtime.onInstalled.addListener(() => {
  try {
    storage.set('scraping_status', STATUS.IDLE);
  } catch (err) {
    reportFailure('Background Service Worker onInstalled Initialization', err, 'background.js', 'onInstalled.addListener', '14-17', 'Check manifest file permissions or storage API availability');
  }
});

async function ensureContentScriptInjected(tabId) {
  try {
    const response = await messaging.sendToTab(tabId, { action: ACTIONS.GET_STATUS });
    if (response && response.success) {
      console.log("Listener Registered");
      return true;
    }
  } catch (err) {
    // Ignore and proceed to inject
  }

  console.log(`Content script not detected in tab ${tabId}. Executing dynamic injection...`);
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tabId },
      files: ['content/parser.js', 'content/scroller.js', 'content/scraper.js']
    });
    console.log("Content Script Loaded");
    console.log("Listener Registered");
    await new Promise(resolve => setTimeout(resolve, 300));
    return true;
  } catch (injectErr) {
    console.error(`Failed Dynamic Injection:\nReason: ${injectErr.message}\nFile: background.js\nFunction: ensureContentScriptInjected\nExact line: 26-42`);
    throw injectErr;
  }
}

// Main message router in the service worker
messaging.addListener((message, sender, sendResponse) => {
  console.log('Message Received');

  switch (message.action) {
    case ACTIONS.START_SCRAPING:
      currentStatus = STATUS.SCRAPING;
      storage.set('scraping_status', STATUS.SCRAPING);
      
      // Determine active tab to route request
      chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
        if (tabs && tabs[0]) {
          const tab = tabs[0];
          const tabId = tab.id;
          activeTabId = tabId;

          console.log(`Active Tab ID: ${tabId}`);
          console.log(`Active Tab URL: ${tab.url}`);
          console.log(`Tab Status: ${tab.status}`);

          // Validate URL path is a LinkedIn Jobs page
          if (!tab.url || !tab.url.includes('/jobs')) {
            console.warn("Invalid LinkedIn Jobs Page");
            sendResponse({ success: false, error: 'Invalid LinkedIn Jobs Page' });
            return;
          }

          // Wait until the tab status becomes complete (polling backup)
          let tabState = tab;
          let pollAttempts = 0;
          while (tabState.status !== 'complete' && pollAttempts < 10) {
            await new Promise(resolve => setTimeout(resolve, 500));
            tabState = await new Promise((resolve) => chrome.tabs.get(tabId, resolve));
            console.log(`Polled Tab Status: ${tabState.status}`);
            pollAttempts++;
          }
          
          try {
            await ensureContentScriptInjected(tabId);
            console.log("Message Sent");
            
            const response = await messaging.sendToTab(tabId, { action: ACTIONS.START_SCRAPING });
            sendResponse({ 
              success: true, 
              message: 'Scraping request routed to active tab.', 
              tabResponse: response 
            });
          } catch (err) {
            reportFailure('Routing Scrape Action', err, 'background.js', 'START_SCRAPING', '46-88', 'Refresh the LinkedIn page and retry.');
            sendResponse({ success: false, error: err.message });
          }
        } else {
          sendResponse({ success: false, error: 'No active browser window tab found.' });
        }
      });
      return true;
      break;

    case ACTIONS.STOP_SCRAPING:
      currentStatus = STATUS.IDLE;
      storage.set('scraping_status', STATUS.IDLE);
      
      if (activeTabId) {
        messaging.sendToTab(activeTabId, { action: ACTIONS.STOP_SCRAPING })
          .then((response) => {
            sendResponse({ success: true, message: 'Stop instruction routed.', tabResponse: response });
          })
          .catch((err) => {
            sendResponse({ success: false, error: err.message });
          });
      } else {
        sendResponse({ success: true, message: 'Scraping stopped (no active tab session).' });
      }
      break;

    case ACTIONS.GET_STATUS:
      sendResponse({ success: true, status: currentStatus });
      break;

    case ACTIONS.SCRAPING_PROGRESS:
      logger.log(`Progress: ${message.message}`);
      storage.set('progress_message', message.message);
      storage.set('scraped_jobs_count', message.count);
      sendResponse({ success: true });
      break;

    case ACTIONS.SCRAPING_COMPLETE:
      logger.log(`Scraping complete. Received ${message.count} jobs. Merging...`);
      currentStatus = STATUS.IDLE;
      storage.set('scraping_status', STATUS.IDLE);
      
      if (!message.jobs || message.jobs.length === 0) {
        logger.error('Background received empty jobs payload. Skipping storage and upload.');
        chrome.runtime.sendMessage({
          action: ACTIONS.SCRAPING_ERROR,
          error: 'Extracted jobs array is empty. Storage and upload aborted.'
        });
        sendResponse({ success: false, error: 'Empty jobs payload.' });
        break;
      }

      storage.saveJobs(message.jobs).then(async (mergedJobs) => {
        const totalUnique = mergedJobs.length;
        console.log(`Jobs Stored: ${totalUnique}`);
        storage.set('scraped_jobs_count', totalUnique);
        
        console.log('Uploading To Google Sheet');
        const uploadResult = await uploadJobsToGoogleSheets(mergedJobs);
        
        let finalMsg = '';
        if (uploadResult.success) {
          console.log('Upload Successful');
          console.log(`Total Jobs Uploaded: ${totalUnique}`);
          finalMsg = `Successfully uploaded ${mergedJobs.length} jobs to Google Sheet.`;
          storage.set('progress_message', finalMsg);
          
          chrome.runtime.sendMessage({
            action: ACTIONS.SCRAPING_COMPLETE,
            count: totalUnique,
            message: finalMsg,
            uploadSuccess: true
          });
        } else {
          console.log(`❌ Google Sheets Upload Failed: ${uploadResult.error}`);
          finalMsg = `Google Sheets Upload Failed: ${uploadResult.error}`;
          storage.set('progress_message', finalMsg);
          
          chrome.runtime.sendMessage({
            action: ACTIONS.SCRAPING_COMPLETE,
            count: totalUnique,
            message: finalMsg,
            uploadSuccess: false,
            uploadError: uploadResult.error
          });
        }
      });
      sendResponse({ success: true });
      break;

    case ACTIONS.SCRAPING_ERROR:
      logger.error(`Scraping error: ${message.error}`);
      currentStatus = STATUS.ERROR;
      storage.set('scraping_status', STATUS.ERROR);
      storage.set('progress_message', `Error: ${message.error}`);
      chrome.runtime.sendMessage({
        action: ACTIONS.SCRAPING_ERROR,
        error: message.error
      });
      sendResponse({ success: true });
      break;

    default:
      sendResponse({ success: false, error: 'Unhandled action in service worker: ' + message.action });
      break;
  }
});
