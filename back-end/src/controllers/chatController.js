const { User, Message, Conversation } = require("../models");
const mongoose = require("mongoose");
const logger = require("../utils/logger");
const cacheService = require("../services/cacheService");
const keyExchangeService = require("../services/keyExchangeService");

/**
 * Get all conversations for the current user
 */
const getConversations = async (req, res) => {
  try {
    const userId = req.user.id;

    // Try to get from cache first
    const cachedConversations = await cacheService.getCachedConversations(
      userId
    );
    if (cachedConversations) {
      return res.status(200).json({
        success: true,
        conversations: cachedConversations,
        cached: true,
      });
    }

    const conversations = await Conversation.find({
      participants: userId,
    })
      .populate({
        path: "participants",
        select: "username fullname avatarURL",
      })
      .populate({
        path: "lastMessage",
        select: "content createdAt sender",
      })
      .sort({ updatedAt: -1 })
      .lean(); // Use lean for better performance

    // Format response to include participant details (excluding current user)
    const formattedConversations = conversations.map((conv) => {
      const otherParticipant = conv.participants.find(
        (p) => p._id.toString() !== userId
      );

      return {
        _id: conv._id,
        participant: otherParticipant,
        lastMessage: conv.lastMessage,
        unreadCount: conv.unreadCount?.[userId.toString()] || 0,
        updatedAt: conv.updatedAt,
      };
    });

    // Cache the result
    await cacheService.setCachedConversations(userId, formattedConversations);

    return res.status(200).json({
      success: true,
      conversations: formattedConversations,
      cached: false,
    });
  } catch (error) {
    logger.error("Error fetching conversations:", error);
    return res.status(500).json({
      success: false,
      message: "Error fetching conversations",
    });
  }
};

/**
 * Get messages with cursor-based pagination for better performance
 */
const getMessages = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const userId = req.user.id;

    // Check if conversation exists and user is a participant
    const conversation = await Conversation.findById(conversationId).lean();
    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    if (!conversation.participants.some((p) => p.toString() === userId)) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this conversation",
      });
    }

    // Cursor-based pagination
    const cursor = req.query.cursor; // Message ID to paginate from
    const limit = parseInt(req.query.limit) || 50; // Increased default for better UX

    // Try cache for initial load
    if (!cursor) {
      const cachedMessages = await cacheService.getCachedMessages(
        conversationId
      );
      if (cachedMessages && cachedMessages.length > 0) {
        return res.status(200).json({
          success: true,
          messages: cachedMessages,
          hasMore: cachedMessages.length >= limit,
          cached: true,
        });
      }
    }

    // Build query with cursor
    const query = { conversationId };
    if (cursor) {
      // Get messages older than cursor
      query._id = { $lt: cursor };
    }

    const messages = await Message.find(query)
      .sort({ createdAt: -1 })
      .limit(limit + 1) // Fetch one extra to check if there are more
      .populate({
        path: "sender",
        select: "username fullname avatarURL",
      })
      .lean();

    const hasMore = messages.length > limit;
    const messagesToReturn = hasMore ? messages.slice(0, limit) : messages;

    // Mark messages as read asynchronously (don't wait)
    Message.updateMany(
      {
        conversationId,
        recipient: userId,
        read: false,
      },
      { read: true }
    )
      .exec()
      .catch((err) => logger.error("Error marking messages as read:", err));

    // Reset unread count asynchronously
    if (!cursor) {
      Conversation.findByIdAndUpdate(conversationId, {
        [`unreadCount.${userId}`]: 0,
      })
        .exec()
        .catch((err) => logger.error("Error resetting unread count:", err));
    }

    // Cache the first page only
    if (!cursor && messagesToReturn.length > 0) {
      await cacheService.setCachedMessages(conversationId, messagesToReturn);
    }

    return res.status(200).json({
      success: true,
      messages: messagesToReturn.reverse(), // Reverse to show oldest first
      hasMore,
      nextCursor: hasMore
        ? messagesToReturn[messagesToReturn.length - 1]._id
        : null,
      cached: false,
    });
  } catch (error) {
    logger.error("Error fetching messages:", error);
    return res.status(500).json({
      success: false,
      message: "Error fetching messages",
    });
  }
};

/**
 * Get messages in batches for efficient bulk loading
 */
const getMessagesBatch = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const userId = req.user.id;
    const { messageIds } = req.body; // Array of message IDs to fetch

    // Validate conversation access
    const conversation = await Conversation.findById(conversationId).lean();
    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    if (!conversation.participants.some((p) => p.toString() === userId)) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this conversation",
      });
    }

    // Fetch specific messages
    const messages = await Message.find({
      _id: { $in: messageIds },
      conversationId,
    })
      .populate({
        path: "sender",
        select: "username fullname avatarURL",
      })
      .lean();

    return res.status(200).json({
      success: true,
      messages,
    });
  } catch (error) {
    logger.error("Error fetching message batch:", error);
    return res.status(500).json({
      success: false,
      message: "Error fetching messages",
    });
  }
};

/**
 * Get conversation statistics (message count, etc.)
 */
const getConversationStats = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const userId = req.user.id;

    // Validate access
    const conversation = await Conversation.findById(conversationId).lean();
    if (
      !conversation ||
      !conversation.participants.some((p) => p.toString() === userId)
    ) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    const messageCount = await Message.countDocuments({ conversationId });
    const unreadCount = await Message.countDocuments({
      conversationId,
      recipient: userId,
      read: false,
    });

    return res.status(200).json({
      success: true,
      stats: {
        totalMessages: messageCount,
        unreadMessages: unreadCount,
      },
    });
  } catch (error) {
    logger.error("Error fetching conversation stats:", error);
    return res.status(500).json({
      success: false,
      message: "Error fetching stats",
    });
  }
};

/**
 * Find or create a conversation with another user
 */
const findOrCreateConversation = async (req, res) => {
  try {
    const userId = req.user.id;
    const { recipientId } = req.params;

    // Validate recipient exists
    const recipient = await User.findById(recipientId).lean();
    if (!recipient) {
      return res.status(404).json({
        success: false,
        message: "Recipient user not found",
      });
    }

    // Find existing conversation
    let conversation = await Conversation.findOne({
      participants: { $all: [userId, recipientId] },
    })
      .populate({
        path: "participants",
        select: "username fullname avatarURL",
      })
      .lean();

    if (conversation) {
      return res.status(200).json({
        success: true,
        conversation,
      });
    }

    // Create new conversation
    const newConversation = await Conversation.create({
      participants: [userId, recipientId],
      unreadCount: new Map([
        [recipientId, 0],
        [userId, 0],
      ]),
    });

    await newConversation.populate({
      path: "participants",
      select: "username fullname avatarURL",
    });

    // Invalidate cache for both users
    await cacheService.invalidateConversationCache(userId);
    await cacheService.invalidateConversationCache(recipientId);

    return res.status(201).json({
      success: true,
      conversation: newConversation.toObject(),
    });
  } catch (error) {
    logger.error("Error creating conversation:", error);
    return res.status(500).json({
      success: false,
      message: "Error creating conversation",
    });
  }
};

/**
 * Get or create encryption key for a conversation
 */
const getEncryptionKey = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const userId = req.user.id;

    // Verify user is participant in conversation
    const conversation = await Conversation.findById(conversationId).lean();
    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    if (!conversation.participants.some((p) => p.toString() === userId)) {
      return res.status(403).json({
        success: false,
        message: "You do not have access to this conversation",
      });
    }

    // Get or create encryption key
    const participants = conversation.participants.map((p) => p.toString());
    const encryptionKey = keyExchangeService.getOrCreateKey(
      conversationId,
      participants
    );

    return res.status(200).json({
      success: true,
      conversationId,
      key: encryptionKey,
    });
  } catch (error) {
    logger.error("Error getting encryption key:", error);
    return res.status(500).json({
      success: false,
      message: "Error getting encryption key",
    });
  }
};

module.exports = {
  getConversations,
  getMessages,
  getMessagesBatch,
  getConversationStats,
  findOrCreateConversation,
  getEncryptionKey,
};
