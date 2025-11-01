/**
 * Chat Storage Utility
 * Provides offline caching and persistence for chat messages
 */

const CHAT_CACHE_KEY = 'shopii_chat_cache';
const CACHE_EXPIRY_MS = 1000 * 60 * 60 * 24; // 24 hours

/**
 * Save messages to local storage
 */
export const cacheMessages = (conversationId, messages) => {
  try {
    const cache = getCache();
    cache[conversationId] = {
      messages,
      timestamp: Date.now()
    };
    localStorage.setItem(CHAT_CACHE_KEY, JSON.stringify(cache));
  } catch (error) {
    console.error('Error caching messages:', error);
  }
};

/**
 * Get cached messages for a conversation
 */
export const getCachedMessages = (conversationId) => {
  try {
    const cache = getCache();
    const conversationCache = cache[conversationId];
    
    if (!conversationCache) return null;
    
    // Check if cache is expired
    if (Date.now() - conversationCache.timestamp > CACHE_EXPIRY_MS) {
      delete cache[conversationId];
      localStorage.setItem(CHAT_CACHE_KEY, JSON.stringify(cache));
      return null;
    }
    
    return conversationCache.messages;
  } catch (error) {
    console.error('Error getting cached messages:', error);
    return null;
  }
};

/**
 * Get all cached data
 */
const getCache = () => {
  try {
    const cached = localStorage.getItem(CHAT_CACHE_KEY);
    return cached ? JSON.parse(cached) : {};
  } catch (error) {
    console.error('Error reading cache:', error);
    return {};
  }
};

/**
 * Clear all chat cache
 */
export const clearChatCache = () => {
  try {
    localStorage.removeItem(CHAT_CACHE_KEY);
  } catch (error) {
    console.error('Error clearing cache:', error);
  }
};

/**
 * Clear cache for a specific conversation
 */
export const clearConversationCache = (conversationId) => {
  try {
    const cache = getCache();
    delete cache[conversationId];
    localStorage.setItem(CHAT_CACHE_KEY, JSON.stringify(cache));
  } catch (error) {
    console.error('Error clearing conversation cache:', error);
  }
};
