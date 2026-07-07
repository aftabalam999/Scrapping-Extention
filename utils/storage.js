import { STORAGE_KEYS } from './constants.js';
import { logger } from './helpers.js';

/**
 * Storage helper abstraction wrapping chrome.storage.local.
 */
export const storage = {
  /**
   * Get value from local storage.
   * @param {string} key
   */
  get: (key) => {
    return new Promise((resolve, reject) => {
      try {
        chrome.storage.local.get([key], (result) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(result[key]);
          }
        });
      } catch (err) {
        reject(err);
      }
    });
  },

  /**
   * Set value in local storage.
   * @param {string} key
   * @param {any} value
   */
  set: (key, value) => {
    return new Promise((resolve, reject) => {
      try {
        chrome.storage.local.set({ [key]: value }, () => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(true);
          }
        });
      } catch (err) {
        reject(err);
      }
    });
  },

  /**
   * Remove key from local storage.
   * @param {string} key
   */
  remove: (key) => {
    return new Promise((resolve, reject) => {
      try {
        chrome.storage.local.remove([key], () => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(true);
          }
        });
      } catch (err) {
        reject(err);
      }
    });
  },

  /**
   * Clear all local storage data.
   */
  clear: () => {
    return new Promise((resolve, reject) => {
      try {
        chrome.storage.local.clear(() => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(true);
          }
        });
      } catch (err) {
        reject(err);
      }
    });
  },

  /**
   * Helper to fetch stored job listings.
   */
  getJobs: async () => {
    try {
      return (await storage.get(STORAGE_KEYS.SCRAPED_JOBS)) || [];
    } catch (err) {
      console.error('Storage failed to get jobs:', err.message);
      return [];
    }
  },

  /**
   * Helper to write scraped job listings.
   * @param {Array} jobs
   */
  saveJobs: async (newJobs) => {
    console.log(`Jobs Parsed: ${newJobs.length}`);
    try {
      const existingJobs = await storage.getJobs();
      const jobsMap = new Map();

      // Map existing jobs by URL link
      existingJobs.forEach(job => {
        if (job.link) jobsMap.set(job.link, job);
      });

      // Map/overwrite with newly scraped jobs to prevent duplicates
      newJobs.forEach(job => {
        if (job.link) jobsMap.set(job.link, job);
      });

      const mergedJobs = Array.from(jobsMap.values());
      
      await storage.set(STORAGE_KEYS.SCRAPED_JOBS, mergedJobs);
      console.log(`Jobs Stored: ${mergedJobs.length}`);
      
      // Immediate verification read-back check
      const verifiedJobs = await storage.getJobs();
      console.log(`Jobs Retrieved: ${verifiedJobs.length}`);

      if (!verifiedJobs || verifiedJobs.length !== mergedJobs.length) {
        console.error('Storage failed: Saved item counts do not match target merge counts.');
      }

      return mergedJobs;
    } catch (err) {
      console.error(`Storage failed: ${err.message}`);
      throw err;
    }
  },

  /**
   * Clear all saved jobs.
   */
  clearJobs: async () => {
    try {
      return await storage.remove(STORAGE_KEYS.SCRAPED_JOBS);
    } catch (err) {
      console.error('Storage failed to clear jobs:', err.message);
      return false;
    }
  }
};
