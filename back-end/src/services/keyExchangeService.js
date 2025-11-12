const encryptionService = require("../utils/encryption");
const logger = require("../utils/logger");

/**
 * Key Exchange Service for managing encryption keys per conversation
 * In-memory storage (for production, use Redis or database)
 */
class KeyExchangeService {
  constructor() {
    // Map: conversationId -> { key, createdAt, participants }
    this.conversationKeys = new Map();
  }

  /**
   * Generate or retrieve encryption key for a conversation
   * @param {string} conversationId - Conversation ID
   * @param {Array<string>} participants - Array of participant user IDs
   * @returns {string} Base64 encoded encryption key
   */
  getOrCreateKey(conversationId, participants) {
    if (this.conversationKeys.has(conversationId)) {
      const keyData = this.conversationKeys.get(conversationId);
      logger.info(`Retrieved existing key for conversation ${conversationId}`);
      return keyData.key;
    }

    // Generate new key
    const key = encryptionService.generateKey();
    this.conversationKeys.set(conversationId, {
      key,
      createdAt: new Date(),
      participants: participants || [],
    });

    logger.info(
      `Generated new encryption key for conversation ${conversationId}`
    );
    return key;
  }

  /**
   * Get encryption key for a conversation
   * @param {string} conversationId - Conversation ID
   * @returns {string|null} Base64 encoded encryption key or null
   */
  getKey(conversationId) {
    const keyData = this.conversationKeys.get(conversationId);
    return keyData ? keyData.key : null;
  }

  /**
   * Set encryption key for a conversation
   * @param {string} conversationId - Conversation ID
   * @param {string} key - Base64 encoded encryption key
   * @param {Array<string>} participants - Array of participant user IDs
   */
  setKey(conversationId, key, participants = []) {
    this.conversationKeys.set(conversationId, {
      key,
      createdAt: new Date(),
      participants,
    });
    logger.info(`Set encryption key for conversation ${conversationId}`);
  }

  /**
   * Delete encryption key for a conversation
   * @param {string} conversationId - Conversation ID
   */
  deleteKey(conversationId) {
    const deleted = this.conversationKeys.delete(conversationId);
    if (deleted) {
      logger.info(`Deleted encryption key for conversation ${conversationId}`);
    }
  }

  /**
   * Rotate encryption key for a conversation
   * @param {string} conversationId - Conversation ID
   * @param {Array<string>} participants - Array of participant user IDs
   * @returns {string} New base64 encoded encryption key
   */
  rotateKey(conversationId, participants) {
    const newKey = encryptionService.generateKey();
    this.conversationKeys.set(conversationId, {
      key: newKey,
      createdAt: new Date(),
      participants: participants || [],
    });
    logger.info(`Rotated encryption key for conversation ${conversationId}`);
    return newKey;
  }

  /**
   * Check if user is participant in conversation
   * @param {string} conversationId - Conversation ID
   * @param {string} userId - User ID
   * @returns {boolean} True if user is participant
   */
  isParticipant(conversationId, userId) {
    const keyData = this.conversationKeys.get(conversationId);
    if (!keyData) return false;
    return keyData.participants.includes(userId);
  }

  /**
   * Clean up old keys (optional, for memory management)
   * Remove keys older than specified age
   * @param {number} maxAgeMs - Maximum age in milliseconds
   */
  cleanupOldKeys(maxAgeMs = 24 * 60 * 60 * 1000) {
    // Default: 24 hours
    const now = new Date();
    let cleaned = 0;

    for (const [conversationId, keyData] of this.conversationKeys.entries()) {
      const age = now - keyData.createdAt;
      if (age > maxAgeMs) {
        this.conversationKeys.delete(conversationId);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      logger.info(`Cleaned up ${cleaned} old encryption keys`);
    }
  }
}

// Singleton instance
const keyExchangeService = new KeyExchangeService();

// Optional: Run cleanup every hour
setInterval(() => {
  keyExchangeService.cleanupOldKeys();
}, 60 * 60 * 1000);

module.exports = keyExchangeService;
