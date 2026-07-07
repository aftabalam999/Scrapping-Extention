/**
 * Utility helper functions for LinkedIn Job Scraper extension
 */

export const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

export const logger = {
  log: (...args) => console.log('[LinkedIn Scraper]', ...args),
  error: (...args) => console.error('[LinkedIn Scraper ERROR]', ...args),
  warn: (...args) => console.warn('[LinkedIn Scraper WARN]', ...args)
};

export const sanitizeFileName = (name) => {
  return name.replace(/[^a-z0-9]/gi, '_').toLowerCase();
};

export const formatDate = (date) => {
  return new Date(date).toISOString().slice(0, 10);
};
