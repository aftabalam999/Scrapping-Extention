console.log("✅ Content Script Loaded");
/**
 * LinkedIn Job Scraper - Orchestrator entry point.
 * Binds content modules and routes runtime extension events.
 */

window.isScrapingActive = false;

window.reportFailure = function(stepName, error, file, func, line, fix) {
  console.error(`Failed Step: ${stepName}\nExact file: ${file}\nExact function: ${func}\nExact line: ${line}\nRoot cause: ${error.message || error}\nSolution: ${fix}`);
};

// Global Chrome message routing listener
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'START_SCRAPING') {
    console.log('START_SCRAPING received');
    console.log('Message Received');
    
    if (!window.location.href.includes('/jobs')) {
      sendResponse({ success: false, error: 'Please navigate to a LinkedIn Jobs page first.' });
      return;
    }
    
    if (window.isScrapingActive) {
      sendResponse({ success: false, error: 'Scraper is already active.' });
      return;
    }
    
    if (typeof window.runAutoScrollAndScrape !== 'function') {
      const errorMsg = 'runAutoScrollAndScrape is not defined. The content/scroller.js dependency failed to initialize or bind to the global window namespace.';
      console.error(errorMsg);
      sendResponse({ success: false, error: errorMsg });
      return;
    }

    try {
      window.runAutoScrollAndScrape().catch(err => {
        console.error('Scrape execution promise rejection:', err.stack || err);
        chrome.runtime.sendMessage({
          action: 'SCRAPING_ERROR',
          error: err.message
        }, () => {
          if (chrome.runtime.lastError) { /* ignore */ }
        });
      });
    } catch (syncErr) {
      console.error('Scrape execution synchronous exception:', syncErr.stack || syncErr);
      chrome.runtime.sendMessage({
        action: 'SCRAPING_ERROR',
        error: syncErr.message
      }, () => {
        if (chrome.runtime.lastError) { /* ignore */ }
      });
    }
    
    sendResponse({ success: true, message: 'Scraper started successfully.' });
  } 
  
  else if (message.action === 'STOP_SCRAPING') {
    if (window.isScrapingActive) {
      window.isScrapingActive = false;
      sendResponse({ success: true, message: 'Scraping stopped by user request.' });
    } else {
      sendResponse({ success: false, error: 'Scraper is not active.' });
    }
  }
  
  else if (message.action === 'GET_STATUS') {
    sendResponse({
      success: true,
      status: window.isScrapingActive ? 'scraping' : 'idle',
      jobsCount: typeof window.getJobCards === 'function' ? window.getJobCards().length : 0
    });
  }

  return true; // Keep message channel open
});

console.log("Listener Registered");
