const express = require("express");
const { authMiddleware } = require("../middleware/auth.middleware");
const chatController = require("../controllers/chatController");

const chatRouter = express.Router();

// Apply authentication middleware to all chat routes
chatRouter.use(authMiddleware);

// Get all conversations for the current user
chatRouter.get("/conversations", chatController.getConversations);

// Get messages for a specific conversation (with cursor pagination)
chatRouter.get(
  "/conversations/:conversationId/messages",
  chatController.getMessages
);

// Get conversation statistics
chatRouter.get(
  "/conversations/:conversationId/stats",
  chatController.getConversationStats
);

// Get messages in batch
chatRouter.post(
  "/conversations/:conversationId/messages/batch",
  chatController.getMessagesBatch
);

// Find or create a conversation with another user
chatRouter.get(
  "/conversations/user/:recipientId",
  chatController.findOrCreateConversation
);

// Get encryption key for a conversation
chatRouter.get(
  "/conversations/:conversationId/encryption-key",
  chatController.getEncryptionKey
);

module.exports = chatRouter;
