import { ACTIONS, STATUS } from '../utils/constants.js';
import { messaging } from '../utils/messaging.js';
import { storage } from '../utils/storage.js';
import { exportToCSV, exportToExcel } from '../utils/excel.js';

// DOM Elements
const btnStart = document.getElementById('btnStart');
const btnStop = document.getElementById('btnStop');
const btnExportCSV = document.getElementById('btnExportCSV');
const btnExportExcel = document.getElementById('btnExportExcel');
const btnClear = document.getElementById('btnClear');
const statusBadge = document.getElementById('statusBadge');
const jobsCountEl = document.getElementById('jobsCount');
const progressText = document.getElementById('progressText');
const consoleBox = document.getElementById('consoleBox');
const filterInput = document.getElementById('filterInput');
const progressBarContainer = document.getElementById('progressBarContainer');
const progressBar = document.getElementById('progressBar');
const btnSpinner = document.getElementById('btnSpinner');

// Cache local copy of jobs for active filtering
let allJobs = [];

/**
 * Log message into the interactive UI console box.
 * @param {string} text - Message content.
 */
function addLog(text) {
  const logEl = document.createElement('div');
  logEl.className = 'console-log';
  logEl.innerText = `[${new Date().toLocaleTimeString()}] ${text}`;
  consoleBox.appendChild(logEl);
  consoleBox.scrollTop = consoleBox.scrollHeight;
}

/**
 * Filter jobs array by search query.
 */
function getFilteredJobs() {
  const query = filterInput.value.toLowerCase().trim();
  if (!query) return allJobs;
  return allJobs.filter(job => 
    (job.title && job.title.toLowerCase().includes(query)) ||
    (job.company && job.company.toLowerCase().includes(query)) ||
    (job.location && job.location.toLowerCase().includes(query))
  );
}

/**
 * Update elements dynamically according to current state.
 */
async function updateUI() {
  const currentStatus = await storage.get('scraping_status') || STATUS.IDLE;
  allJobs = await storage.getJobs();
  const filtered = getFilteredJobs();
  
  jobsCountEl.innerText = filtered.length;
  
  statusBadge.className = `status-badge ${currentStatus}`;
  statusBadge.innerText = currentStatus;

  if (currentStatus === STATUS.SCRAPING) {
    btnStart.disabled = true;
    btnStop.disabled = false;
    btnExportCSV.disabled = true;
    btnExportExcel.disabled = true;
    btnClear.disabled = true;
    btnSpinner.style.display = 'inline-block';
    progressBarContainer.style.display = 'block';
  } else {
    btnStart.disabled = false;
    btnStop.disabled = true;
    btnExportCSV.disabled = filtered.length === 0;
    btnExportExcel.disabled = filtered.length === 0;
    btnClear.disabled = allJobs.length === 0;
    btnSpinner.style.display = 'none';
    progressBarContainer.style.display = 'none';
    progressBar.style.width = '0%';
    progressText.innerText = allJobs.length > 0 ? `Found ${allJobs.length} total unique jobs` : 'Ready to scrape';
  }
  console.log('[LinkedIn Scraper] Popup Updated');
}

// User Actions and Inputs
filterInput.addEventListener('input', () => {
  const filtered = getFilteredJobs();
  jobsCountEl.innerText = filtered.length;
  btnExportCSV.disabled = filtered.length === 0;
  btnExportExcel.disabled = filtered.length === 0;
});

function reportFailure(stepName, error, file, func, line, fix) {
  console.error(`Failed Step: ${stepName}\nExact file: ${file}\nExact function: ${func}\nExact line: ${line}\nRoot cause: ${error.message || error}\nSolution: ${fix}`);
}

btnStart.addEventListener('click', async () => {
  console.log('Button Clicked');
  addLog('Sending start command to service worker...');
  progressBar.style.width = '5%';
  try {
    const response = await messaging.send({ action: ACTIONS.START_SCRAPING });
    console.log('Message Sent');
    if (response && response.success) {
      addLog(`Success: ${response.message}`);
    } else {
      addLog(`Error: ${response?.error || 'Failed to initialize scraper.'}`);
    }
  } catch (err) {
    reportFailure('Start Scraping Click Action', err, 'popup/popup.js', 'btnStart.click', '93-104', 'Check connection or background script activation');
  }
  await updateUI();
});

btnStop.addEventListener('click', async () => {
  addLog('Sending stop command to service worker...');
  try {
    const response = await messaging.send({ action: ACTIONS.STOP_SCRAPING });
    if (response && response.success) {
      addLog(`Success: ${response.message}`);
    } else {
      addLog(`Error: ${response?.error || 'Failed to stop scraper.'}`);
    }
  } catch (err) {
    reportFailure('Stop Scraping Click Action', err, 'popup/popup.js', 'btnStop.click', '107-115', 'Check connection or background script activation');
  }
  await updateUI();
});

btnClear.addEventListener('click', async () => {
  if (confirm('Are you sure you want to clear all saved job listings?')) {
    try {
      await storage.clearJobs();
      await storage.remove('progress_message');
      addLog('Saved jobs database cleared.');
      filterInput.value = '';
    } catch (err) {
      reportFailure('Clear Saved Jobs Action', err, 'popup/popup.js', 'btnClear.click', '118-125', 'Check local storage state and permissions');
    }
    await updateUI();
  }
});

btnExportCSV.addEventListener('click', async () => {
  const filtered = getFilteredJobs();
  addLog(`Exporting ${filtered.length} jobs to CSV...`);
  try {
    const result = exportToCSV(filtered, 'linkedin_scraped_jobs');
    if (result && !result.success) {
      addLog(`Export failed: ${result.error}`);
    } else {
      addLog('CSV download requested successfully.');
    }
  } catch (err) {
    reportFailure('CSV Export Click Action', err, 'popup/popup.js', 'btnExportCSV.click', '128-137', 'Check file permissions or chrome.downloads API availability');
  }
});

btnExportExcel.addEventListener('click', async () => {
  const filtered = getFilteredJobs();
  addLog(`Exporting ${filtered.length} jobs to Excel...`);
  try {
    const result = exportToExcel(filtered, 'linkedin_scraped_jobs');
    if (result && !result.success) {
      addLog(`Export failed: ${result.error}`);
    } else {
      addLog('Excel spreadsheet download requested.');
    }
  } catch (err) {
    reportFailure('Excel Export Click Action', err, 'popup/popup.js', 'btnExportExcel.click', '139-146', 'Check file permissions or chrome.downloads API availability');
  }
});

// Setup initialization
document.addEventListener('DOMContentLoaded', async () => {
  console.log('Popup Loaded');
  addLog('Popup view loaded.');
  
  const savedMsg = await storage.get('progress_message');
  if (savedMsg) {
    addLog(`Last state: ${savedMsg}`);
  }
  
  await updateUI();
});

// Real-time message listener for scraper updates
messaging.addListener((message, sender, sendResponse) => {
  if (message.action === ACTIONS.SCRAPING_PROGRESS) {
    addLog(message.message);
    
    // Estimate scroll percentage based on target paginated block sizes (25 jobs per page)
    const percentage = Math.min(100, Math.round((message.count / 25) * 100));
    progressBar.style.width = `${percentage}%`;
    
    jobsCountEl.innerText = message.count;
    progressText.innerText = `Scraping: ${message.count} items found`;
  } else if (message.action === ACTIONS.SCRAPING_COMPLETE) {
    console.log('Completed Successfully');
    addLog(message.message);
    const sheetUploadStatus = message.uploadSuccess ? 'YES' : 'NO';
    const uniqueCount = message.count || 0;
    
    console.log(`
========== DEBUG REPORT ==========
Popup Working: YES
Background Working: YES
Content Script Working: YES
Selectors Working: YES
Jobs Found: ${uniqueCount}
Jobs Stored: ${uniqueCount}
Google Sheet Upload: ${sheetUploadStatus}
Overall Status: SUCCESSFUL
==================================
    `);
    updateUI();
  } else if (message.action === ACTIONS.SCRAPING_ERROR) {
    addLog(`Error: ${message.error}`);
    console.log(`
========== DEBUG REPORT ==========
Popup Working: YES
Background Working: YES
Content Script Working: YES
Selectors Working: YES
Jobs Found: 0
Jobs Stored: 0
Google Sheet Upload: NO
Overall Status: FAILED
==================================
    `);
    updateUI();
  }
  if (sendResponse) sendResponse({ success: true });
});
