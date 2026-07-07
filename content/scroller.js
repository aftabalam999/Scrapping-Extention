console.log("✅ Content Script Loaded");
/**
 * LinkedIn Job Scraper - Scroller Module
 * Handles scroll boundaries, lazy loading waits, and list pagination.
 */

window.detectLinkedInLayout = function() {
  const currentUrl = window.location.href;
  const currentTitle = document.title;
  let detectedLayout = 'Unknown';
  
  const path = window.location.pathname;
  if (path.includes('/jobs/search')) {
    detectedLayout = '/jobs/search/';
  } else if (path.includes('/jobs/collections')) {
    detectedLayout = '/jobs/collections/';
  } else if (path.includes('/jobs/view')) {
    detectedLayout = '/jobs/view/';
  } else if (path === '/jobs' || path === '/jobs/') {
    detectedLayout = '/jobs/';
  }
  
  console.log(`Current URL: ${currentUrl}`);
  console.log(`Current Title: ${currentTitle}`);
  console.log(`Detected Layout: ${detectedLayout}`);
  
  return detectedLayout;
};

// Auto-execute layout check on content injection
window.detectLinkedInLayout();

// Helper utility to sleep
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Find the container scroll window dynamically by tracking job listings
window.findScrollContainer = function() {
  const discovery = typeof window.discoverJobContainersAndCards === 'function'
    ? window.discoverJobContainersAndCards()
    : { container: null, cards: [] };

  if (discovery.container) {
    return discovery.container;
  }

  // Fallback detection in case parser.js has not finished mounting
  const anchors = Array.from(document.querySelectorAll('a')).filter(a => {
    const href = a.getAttribute('href') || '';
    return href.includes('/jobs/view/') || href.includes('/jobs/view?') || href.includes('/jobs-guest/jobs/view/');
  });

  if (anchors.length > 0) {
    const cards = anchors.map(a => a.closest('li') || a.parentElement).filter(Boolean);
    const uniqueCards = [...new Set(cards)];
    if (uniqueCards.length > 0) {
      return uniqueCards[0].parentElement;
    }
  }

  return window;
};

// Find the right-side details panel containing full descriptions
window.findDetailsPanel = function() {
  const selectors = [
    '.jobs-search__job-details',
    '.jobs-description',
    'div.jobs-search-two-pane__details',
    '.job-view-layout',
    '.jobs-box__html-content'
  ];
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el) return el;
  }
  return null;
};

// Wait until the details panel updates its text contents
window.waitForDetailsPanelToLoad = function(oldText, timeoutMs = 4000) {
  return new Promise((resolve) => {
    const startTime = Date.now();
    const check = () => {
      const panel = window.findDetailsPanel();
      const currentText = panel ? panel.innerText.trim() : '';
      
      // Resolve once content loads and is different from the prior job card's detail
      if (currentText && currentText.length > 50 && currentText !== oldText) {
        resolve(true);
        return;
      }
      
      if (Date.now() - startTime > timeoutMs) {
        resolve(false); // Resolve on timeout to keep the pipeline moving
        return;
      }
      setTimeout(check, 300);
    };
    check();
  });
};

window.waitForJobCards = function(timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    
    // Immediate verification check
    const initialCards = typeof window.getJobCards === 'function' ? window.getJobCards() : [];
    if (initialCards && initialCards.length > 0) {
      resolve(initialCards);
      return;
    }

    let observer;
    let timer;

    const cleanup = () => {
      if (observer) observer.disconnect();
      if (timer) clearTimeout(timer);
    };

    const check = () => {
      try {
        const cards = typeof window.getJobCards === 'function' ? window.getJobCards() : [];
        if (cards && cards.length > 0) {
          cleanup();
          resolve(cards);
          return true;
        }
      } catch (err) {
        cleanup();
        reject(err);
        return true;
      }
      return false;
    };

    // Setup MutationObserver for instantaneous reactions on DOM shifts
    observer = new MutationObserver(() => {
      check();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    // Polling backup interval in case structural rendering is static
    const pollInterval = setInterval(() => {
      if (check()) {
        clearInterval(pollInterval);
      }
    }, 1000);

    // Timeout failure trigger
    timer = setTimeout(() => {
      cleanup();
      clearInterval(pollInterval);
      
      const currentUrl = window.location.href;
      const docTitle = document.title;
      
      const containerEl = window.findScrollContainer();
      const containerSnippet = (containerEl && containerEl !== window) ? containerEl.innerHTML.substring(0, 1000) : 'No Scroll Container Element Located';
      const cardsCount = typeof window.getJobCards === 'function' ? window.getJobCards().length : 0;

      console.error(`[LinkedIn Scraper Timeout]\nURL: ${currentUrl}\nTitle: ${docTitle}\nJob Cards Found: ${cardsCount}\nJobs Container Snippet:\n${containerSnippet}`);
      
      reject(new Error(`Timeout waiting for job cards to render in the DOM.`));
    }, timeoutMs);
  });
};

// Auto scroll scrolling loop with incremental parsed checks
window.runAutoScrollAndScrape = async function() {
  window.isScrapingActive = true;
  console.log('Auto Scroll Started');

  try {
    console.log('[LinkedIn Scraper] Waiting for job cards to render...');
    await window.waitForJobCards();
  } catch (readyError) {
    window.reportFailure(
      'DOM Readiness Wait Verification',
      readyError,
      'content/scroller.js',
      'runAutoScrollAndScrape',
      '128-140',
      'Confirm you are on an active LinkedIn Jobs search results page layout containing card elements'
    );
    window.isScrapingActive = false;
    chrome.runtime.sendMessage({
      action: 'SCRAPING_ERROR',
      error: readyError.message
    }, () => {
      if (chrome.runtime.lastError) { /* ignore */ }
    });
    return [];
  }

  const scrollContainer = window.findScrollContainer();
  let lastScrollTop = -1;
  const maxScrollAttempts = 60; // Safeguard limit to avoid infinite scrolling
  let attempts = 0;
  let noNewCardsCount = 0;

  const jobsMap = new Map();

  try {
    while (window.isScrapingActive && attempts < maxScrollAttempts) {
      attempts++;
      
      const cardsBefore = typeof window.getJobCards === 'function' ? window.getJobCards().length : 0;
      console.log(`Cards Before: ${cardsBefore}`);

      const cards = typeof window.getJobCards === 'function' ? window.getJobCards() : [];
      
      // Click every card in the viewport and wait for details panel to update
      for (const card of cards) {
        if (!window.isScrapingActive) break;
        if (card.clientHeight === 0) continue;

        const clickTarget = card.querySelector('a[href*="/jobs/view/"], a[href*="/jobs/view?"], a[href*="/jobs-guest/jobs/view/"]');
        if (clickTarget) {
          const panel = window.findDetailsPanel();
          const oldText = panel ? panel.innerText.trim() : '';

          clickTarget.click();
          console.log('Card Clicked');

          await window.waitForDetailsPanelToLoad(oldText);
          console.log('Details Loaded');
          await sleep(500); // Operational cooldown
        }
      }

      // Handle scroll command depending on container target type
      if (scrollContainer === window) {
        window.scrollBy(0, 300);
      } else {
        scrollContainer.scrollTop += 300;
      }

      await sleep(2500); // Sleep to let content lazy-load

      const currentScrollTop = (scrollContainer === window) ? window.scrollY : scrollContainer.scrollTop;
      console.log(`Current Scroll: ${currentScrollTop}`);

      const cardsAfter = typeof window.getJobCards === 'function' ? window.getJobCards().length : 0;
      console.log(`Cards After: ${cardsAfter}`);

      // Extract jobs visible in the current viewport/recycler frame
      const currentJobs = window.parseJobCards();
      
      const previousJobsCount = jobsMap.size;
      currentJobs.forEach(job => {
        if (job.link) jobsMap.set(job.link, job);
      });
      const currentJobsCount = jobsMap.size;

      // Send incremental status report to popup/background
      chrome.runtime.sendMessage({
        action: 'SCRAPING_PROGRESS',
        count: currentJobsCount,
        message: `Scrolling LinkedIn list... Loaded ${currentJobsCount} job cards so far.`
      }, () => {
        if (chrome.runtime.lastError) { /* ignore */ }
      });

      // Detect if no new cards loaded
      if (cardsAfter === cardsBefore) {
        noNewCardsCount++;
        if (noNewCardsCount >= 3) {
          console.log('End Reached');
          break;
        }
      } else {
        noNewCardsCount = 0;
      }

      if (currentScrollTop === lastScrollTop) {
        if (noNewCardsCount >= 2) {
          console.log('End Reached');
          break;
        }
      } else {
        lastScrollTop = currentScrollTop;
      }
    }
  } catch (loopError) {
    window.reportFailure(
      'Auto-Scroll Scrolling Loop',
      loopError,
      'content/scroller.js',
      'runAutoScrollAndScrape',
      '142-252',
      'Verify that findScrollContainer returns a valid scrollable element or fallback'
    );
    window.isScrapingActive = false;
    throw loopError;
  }

  window.isScrapingActive = false;

  const scrapedJobs = Array.from(jobsMap.values());

  if (scrapedJobs.length === 0) {
    console.warn('⚠️ No jobs were extracted from the current page view.');
    chrome.runtime.sendMessage({
      action: 'SCRAPING_ERROR',
      error: 'Extracted jobs array is empty. Selectors may be outdated or elements lazy-loaded.'
    }, () => {
      if (chrome.runtime.lastError) { /* ignore */ }
    });
    return [];
  }

  console.log(`Jobs Sent To Background: ${scrapedJobs.length}`);

  chrome.runtime.sendMessage({
    action: 'SCRAPING_COMPLETE',
    jobs: scrapedJobs,
    count: scrapedJobs.length,
    message: `Completed scraping. Collected ${scrapedJobs.length} jobs.`
  }, () => {
    if (chrome.runtime.lastError) { /* ignore */ }
  });

  return scrapedJobs;
};
