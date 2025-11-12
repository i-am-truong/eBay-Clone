const logger = require("../utils/logger");

/**
 * No-op Cache Service
 * This is a stub implementation that does nothing but prevents errors
 * when Redis is not available or has been removed from the project.
 */
class CacheService {
  constructor() {
    this.isConnected = false;
    this.CACHE_TTL = {
      CONVERSATIONS: 300,
      MESSAGES: 600,
      USER_STATUS: 60,
    };
  }

  async connect() {
    logger.info("Cache service disabled (Redis removed)");
    this.isConnected = false;
    return false;
  }

  async disconnect() {
    // No-op
    return true;
  }

  async get(key) {
    return null;
  }

  async set(key, value, ttl = null) {
    return false;
  }

  async del(key) {
    return false;
  }

  async delPattern(pattern) {
    return false;
  }

  // Cache key generators
  conversationsKey(userId) {
    return `conversations:${userId}`;
  }

  messagesKey(conversationId, cursor = "latest") {
    return `messages:${conversationId}:${cursor}`;
  }

  userStatusKey(userId) {
    return `user:status:${userId}`;
  }

  // Specific cache methods
  async getCachedConversations(userId) {
    return null;
  }

  async setCachedConversations(userId, conversations) {
    return false;
  }

  async invalidateConversationCache(userId) {
    return false;
  }

  async getCachedMessages(conversationId, cursor = "latest") {
    return null;
  }

  async setCachedMessages(conversationId, messages, cursor = "latest") {
    return false;
  }

  async invalidateMessageCache(conversationId) {
    return false;
  }

  async invalidateAllUserCache(userId) {
    return false;
  }
}

// Singleton instance
const cacheService = new CacheService();

module.exports = cacheService;
