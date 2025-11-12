import { openDB } from 'idb';
import { compress, decompress } from 'lz-string';

const DB_NAME = 'ShopiiChatDB';
const DB_VERSION = 1;
const STORES = {
  MESSAGES: 'messages',
  CONVERSATIONS: 'conversations',
  METADATA: 'metadata'
};

/**
 * Initialize IndexedDB database
 */
const initDB = async () => {
  try {
    const db = await openDB(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion, newVersion, transaction) {
        // Create messages store
        if (!db.objectStoreNames.contains(STORES.MESSAGES)) {
          const messageStore = db.createObjectStore(STORES.MESSAGES, {
            keyPath: '_id'
          });
          messageStore.createIndex('conversationId', 'conversationId', { unique: false });
          messageStore.createIndex('createdAt', 'createdAt', { unique: false });
          messageStore.createIndex('conversationCreatedAt', ['conversationId', 'createdAt'], { unique: false });
        }

        // Create conversations store
        if (!db.objectStoreNames.contains(STORES.CONVERSATIONS)) {
          const conversationStore = db.createObjectStore(STORES.CONVERSATIONS, {
            keyPath: '_id'
          });
          conversationStore.createIndex('updatedAt', 'updatedAt', { unique: false });
        }

        // Create metadata store for cache info
        if (!db.objectStoreNames.contains(STORES.METADATA)) {
          db.createObjectStore(STORES.METADATA, {
            keyPath: 'key'
          });
        }
      }
    });
    return db;
  } catch (error) {
    console.error('Error initializing IndexedDB:', error);
    throw error;
  }
};

/**
 * Cache manager for IndexedDB
 */
class ChatStorageManager {
  constructor() {
    this.db = null;
    this.initialized = false;
    this.CACHE_EXPIRY_MS = 1000 * 60 * 60 * 24; // 24 hours
    this.MAX_MESSAGES_PER_CONVERSATION = 1000; // Store up to 1000 messages per conversation
  }

  async init() {
    if (!this.initialized) {
      this.db = await initDB();
      this.initialized = true;
    }
    return this.db;
  }

  /**
   * Save messages to IndexedDB
   */
  async saveMessages(conversationId, messages, append = false) {
    try {
      await this.init();
      const tx = this.db.transaction(STORES.MESSAGES, 'readwrite');
      const store = tx.objectStore(STORES.MESSAGES);

      if (!append) {
        // Clear existing messages for this conversation
        const index = store.index('conversationId');
        const keys = await index.getAllKeys(conversationId);
        await Promise.all(keys.map(key => store.delete(key)));
      }

      // Add new messages
      for (const message of messages) {
        await store.put(message);
      }

      await tx.done;

      // Update metadata
      await this.updateMetadata(`messages_${conversationId}`, {
        conversationId,
        lastUpdated: Date.now(),
        messageCount: messages.length
      });

      // Cleanup old messages if exceeds limit
      await this.cleanupOldMessages(conversationId);

      return true;
    } catch (error) {
      console.error('Error saving messages to IndexedDB:', error);
      return false;
    }
  }

  /**
   * Get messages from IndexedDB with pagination
   */
  async getMessages(conversationId, limit = 50, cursor = null) {
    try {
      await this.init();
      const tx = this.db.transaction(STORES.MESSAGES, 'readonly');
      const store = tx.objectStore(STORES.MESSAGES);
      const index = store.index('conversationCreatedAt');

      const messages = [];
      let cursorObj = await index.openCursor(
        IDBKeyRange.bound(
          [conversationId, cursor || 0],
          [conversationId, Date.now()],
          cursor !== null,
          false
        ),
        'prev' // Get newest first
      );

      let count = 0;
      while (cursorObj && count < limit) {
        messages.push(cursorObj.value);
        count++;
        cursorObj = await cursorObj.continue();
      }

      await tx.done;
      return messages.reverse(); // Return oldest first
    } catch (error) {
      console.error('Error getting messages from IndexedDB:', error);
      return [];
    }
  }

  /**
   * Get all messages for a conversation
   */
  async getAllMessages(conversationId) {
    try {
      await this.init();
      const tx = this.db.transaction(STORES.MESSAGES, 'readonly');
      const store = tx.objectStore(STORES.MESSAGES);
      const index = store.index('conversationId');

      const messages = await index.getAll(conversationId);
      await tx.done;

      // Sort by createdAt
      return messages.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    } catch (error) {
      console.error('Error getting all messages from IndexedDB:', error);
      return [];
    }
  }

  /**
   * Get message count for a conversation
   */
  async getMessageCount(conversationId) {
    try {
      await this.init();
      const tx = this.db.transaction(STORES.MESSAGES, 'readonly');
      const store = tx.objectStore(STORES.MESSAGES);
      const index = store.index('conversationId');

      const count = await index.count(conversationId);
      await tx.done;

      return count;
    } catch (error) {
      console.error('Error getting message count:', error);
      return 0;
    }
  }

  /**
   * Save conversations to IndexedDB
   */
  async saveConversations(conversations) {
    try {
      await this.init();
      const tx = this.db.transaction(STORES.CONVERSATIONS, 'readwrite');
      const store = tx.objectStore(STORES.CONVERSATIONS);

      for (const conversation of conversations) {
        await store.put(conversation);
      }

      await tx.done;

      // Update metadata
      await this.updateMetadata('conversations', {
        lastUpdated: Date.now(),
        count: conversations.length
      });

      return true;
    } catch (error) {
      console.error('Error saving conversations to IndexedDB:', error);
      return false;
    }
  }

  /**
   * Get conversations from IndexedDB
   */
  async getConversations() {
    try {
      await this.init();
      const tx = this.db.transaction(STORES.CONVERSATIONS, 'readonly');
      const store = tx.objectStore(STORES.CONVERSATIONS);

      const conversations = await store.getAll();
      await tx.done;

      // Sort by updatedAt
      return conversations.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    } catch (error) {
      console.error('Error getting conversations from IndexedDB:', error);
      return [];
    }
  }

  /**
   * Update metadata
   */
  async updateMetadata(key, data) {
    try {
      await this.init();
      const tx = this.db.transaction(STORES.METADATA, 'readwrite');
      const store = tx.objectStore(STORES.METADATA);

      await store.put({ key, ...data, timestamp: Date.now() });
      await tx.done;

      return true;
    } catch (error) {
      console.error('Error updating metadata:', error);
      return false;
    }
  }

  /**
   * Get metadata
   */
  async getMetadata(key) {
    try {
      await this.init();
      const tx = this.db.transaction(STORES.METADATA, 'readonly');
      const store = tx.objectStore(STORES.METADATA);

      const metadata = await store.get(key);
      await tx.done;

      // Check if expired
      if (metadata && Date.now() - metadata.timestamp > this.CACHE_EXPIRY_MS) {
        return null;
      }

      return metadata;
    } catch (error) {
      console.error('Error getting metadata:', error);
      return null;
    }
  }

  /**
   * Cleanup old messages to prevent database bloat
   */
  async cleanupOldMessages(conversationId) {
    try {
      await this.init();
      const count = await this.getMessageCount(conversationId);

      if (count > this.MAX_MESSAGES_PER_CONVERSATION) {
        const tx = this.db.transaction(STORES.MESSAGES, 'readwrite');
        const store = tx.objectStore(STORES.MESSAGES);
        const index = store.index('conversationCreatedAt');

        // Get oldest messages to delete
        const messagesToDelete = count - this.MAX_MESSAGES_PER_CONVERSATION;
        let cursorObj = await index.openCursor(
          IDBKeyRange.bound(
            [conversationId, 0],
            [conversationId, Date.now()]
          )
        );

        let deleteCount = 0;
        while (cursorObj && deleteCount < messagesToDelete) {
          await cursorObj.delete();
          deleteCount++;
          cursorObj = await cursorObj.continue();
        }

        await tx.done;
        console.log(`Cleaned up ${deleteCount} old messages from conversation ${conversationId}`);
      }
    } catch (error) {
      console.error('Error cleaning up old messages:', error);
    }
  }

  /**
   * Clear all messages for a conversation
   */
  async clearConversationMessages(conversationId) {
    try {
      await this.init();
      const tx = this.db.transaction(STORES.MESSAGES, 'readwrite');
      const store = tx.objectStore(STORES.MESSAGES);
      const index = store.index('conversationId');

      const keys = await index.getAllKeys(conversationId);
      await Promise.all(keys.map(key => store.delete(key)));

      await tx.done;

      // Clear metadata
      await this.updateMetadata(`messages_${conversationId}`, {
        conversationId,
        lastUpdated: Date.now(),
        messageCount: 0
      });

      return true;
    } catch (error) {
      console.error('Error clearing conversation messages:', error);
      return false;
    }
  }

  /**
   * Clear all data
   */
  async clearAll() {
    try {
      await this.init();

      const tx = this.db.transaction([STORES.MESSAGES, STORES.CONVERSATIONS, STORES.METADATA], 'readwrite');

      await tx.objectStore(STORES.MESSAGES).clear();
      await tx.objectStore(STORES.CONVERSATIONS).clear();
      await tx.objectStore(STORES.METADATA).clear();

      await tx.done;

      return true;
    } catch (error) {
      console.error('Error clearing all data:', error);
      return false;
    }
  }

  /**
   * Get database size estimate
   */
  async getStorageEstimate() {
    if ('storage' in navigator && 'estimate' in navigator.storage) {
      try {
        const estimate = await navigator.storage.estimate();
        return {
          usage: estimate.usage,
          quota: estimate.quota,
          percentUsed: (estimate.usage / estimate.quota * 100).toFixed(2)
        };
      } catch (error) {
        console.error('Error getting storage estimate:', error);
        return null;
      }
    }
    return null;
  }
}

// Singleton instance
const chatStorage = new ChatStorageManager();

export default chatStorage;

// Export individual functions for convenience
export const {
  init,
  saveMessages,
  getMessages,
  getAllMessages,
  getMessageCount,
  saveConversations,
  getConversations,
  clearConversationMessages,
  clearAll,
  getStorageEstimate
} = chatStorage;
