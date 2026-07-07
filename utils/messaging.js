import { logger } from './helpers.js';

/**
 * Message utility class wrapping chrome.runtime messaging APIs.
 */
export const messaging = {
  /**
   * Send a message to runtime context (Popup -> Background or Content -> Background).
   * @param {Object} message - The payload containing action and optional data.
   */
  send: async (message) => {
    try {
      return await chrome.runtime.sendMessage(message);
    } catch (error) {
      logger.warn('Failed to send runtime message:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Send a message to a specific tab's content script.
   * @param {number} tabId - Target tab ID.
   * @param {Object} message - Message payload.
   */
  sendToTab: async (tabId, message) => {
    try {
      return await chrome.tabs.sendMessage(tabId, message);
    } catch (error) {
      logger.warn(`Failed to send message to tab ${tabId}:`, error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Register a listener for incoming messages.
   * @param {Function} callback - Callback processing (message, sender, sendResponse).
   */
  addListener: (callback) => {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      callback(message, sender, sendResponse);
      return true; // Keep channel open for async response
    });
  }
};
