const socketIO = require("socket.io");
const jwt = require("jsonwebtoken");
const { User, Message, Conversation } = require("../models");
const logger = require("../utils/logger");
const cacheService = require("./cacheService");
const keyExchangeService = require("./keyExchangeService");
const encryptionService = require("../utils/encryption");

// Map to store online users: { userId: socketId }
const onlineUsers = new Map();

// Initialize Socket.IO server
const initSocketServer = (server) => {
  const io = socketIO(server, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:3000",
      methods: ["GET", "POST"],
      credentials: true,
    },
    transports: ["websocket", "polling"],
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // Authentication middleware for Socket.IO
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;

      if (!token) {
        logger.warn(
          `Socket connection attempt without token from ${socket.handshake.address}`
        );
        return next(new Error("Authentication error: Token not provided"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = decoded;

      logger.info(`Socket authenticated for user: ${decoded.id}`);
      next();
    } catch (error) {
      logger.error("Socket authentication error:", error.message);
      next(new Error("Authentication error: Invalid token"));
    }
  });

  // Connection handler
  io.on("connection", (socket) => {
    const userId = socket.user.id;
    const timestamp = new Date().toISOString();

    logger.info(
      `[${timestamp}] User connected: ${userId} | Socket ID: ${socket.id}`
    );

    // Add user to online users map
    onlineUsers.set(userId, socket.id);

    // Broadcast user online status
    io.emit("userStatus", { userId, status: "online" });

    // Handle join conversation
    socket.on("joinConversation", (conversationId) => {
      socket.join(conversationId);
      logger.info(
        `[${new Date().toISOString()}] User ${userId} joined conversation ${conversationId}`
      );

      // Debug: Check room membership
      const rooms = Array.from(socket.rooms);
      logger.info(
        `[${new Date().toISOString()}] User ${userId} is now in rooms:`,
        rooms
      );
    });

    // Handle encryption key request
    socket.on(
      "requestEncryptionKey",
      async ({ conversationId, recipientId }) => {
        try {
          logger.info(
            `[${new Date().toISOString()}] User ${userId} requesting encryption key for conversation ${conversationId}`
          );

          // Get or create encryption key for this conversation
          const participants = [userId, recipientId];
          const encryptionKey = keyExchangeService.getOrCreateKey(
            conversationId,
            participants
          );

          // Send key back to requester
          socket.emit("encryptionKey", {
            conversationId,
            key: encryptionKey,
          });

          // Also send to the other participant if they're online
          const recipientSocketId = onlineUsers.get(recipientId);
          if (recipientSocketId) {
            io.to(recipientSocketId).emit("encryptionKey", {
              conversationId,
              key: encryptionKey,
            });
          }

          logger.info(
            `[${new Date().toISOString()}] Encryption key sent for conversation ${conversationId}`
          );
        } catch (error) {
          logger.error(`Error handling encryption key request:`, error);
          socket.emit("keyError", {
            message: "Failed to get encryption key",
            error: error.message,
          });
        }
      }
    );

    // Handle leave conversation
    socket.on("leaveConversation", (conversationId) => {
      socket.leave(conversationId);
      logger.info(
        `[${new Date().toISOString()}] User ${userId} left conversation ${conversationId}`
      );
    });

    // Handle new message
    socket.on("sendMessage", async (messageData) => {
      const messageTimestamp = new Date().toISOString();

      try {
        logger.info(
          `[${messageTimestamp}] Received sendMessage event from user ${userId}:`,
          messageData
        );
        const {
          recipientId,
          content,
          conversationId,
          image,
          encrypted,
          iv,
          tag,
        } = messageData;

        logger.info(
          `[${messageTimestamp}] Message from ${userId} to ${recipientId} in conversation ${conversationId}`
        );

        // Create new message
        const messagePayload = {
          sender: userId,
          recipient: recipientId,
          conversationId,
          read: false,
        };

        // Handle encrypted content
        if (encrypted) {
          messagePayload.encrypted = true;
          messagePayload.content = content; // Already encrypted
          if (iv) messagePayload.iv = iv;
          if (tag) messagePayload.tag = tag;
          logger.info(`[${messageTimestamp}] Storing encrypted message`);
        } else if (content) {
          // Plain text content (backward compatibility)
          messagePayload.content = content;
          messagePayload.encrypted = false;
        }

        // Add image if provided
        if (image) {
          messagePayload.image = {
            public_id: image.public_id,
            url: image.url,
            secure_url: image.secure_url,
          };
        }

        const newMessage = new Message(messagePayload);

        await newMessage.save();
        await newMessage.populate("sender", "username fullname avatarURL");

        logger.info(`[${messageTimestamp}] Message saved: ${newMessage._id}`);

        // Update or create conversation
        let conversation = await Conversation.findById(conversationId);

        if (!conversation) {
          // This should not happen normally, but just in case
          logger.warn(
            `Conversation ${conversationId} not found, creating new one`
          );
          conversation = new Conversation({
            _id: conversationId,
            participants: [userId, recipientId],
            lastMessage: newMessage._id,
            unreadCount: new Map([[recipientId, 1]]),
          });
        } else {
          // Update last message
          conversation.lastMessage = newMessage._id;

          // Increment unread count for recipient
          const currentCount = conversation.unreadCount.get(recipientId) || 0;
          conversation.unreadCount.set(recipientId, currentCount + 1);
        }

        await conversation.save();

        // Invalidate cache for both users
        await cacheService.invalidateConversationCache(userId);
        await cacheService.invalidateConversationCache(recipientId);
        await cacheService.invalidateMessageCache(conversationId);

        // Emit message to conversation room (excluding sender)
        logger.info(
          `[${messageTimestamp}] Emitting newMessage to room ${conversationId} (excluding sender ${userId})`
        );
        socket.to(conversationId).emit("newMessage", newMessage);

        // Also emit to sender for confirmation (but with a different event)
        logger.info(
          `[${messageTimestamp}] Sending messageSent to sender ${userId} for message ${newMessage._id}`
        );
        socket.emit("messageSent", newMessage);

        logger.info(
          `[${messageTimestamp}] Message ${newMessage._id} delivered successfully`
        );
      } catch (error) {
        logger.error(`[${messageTimestamp}] Error sending message:`, error);
        socket.emit("messageError", {
          message: "Failed to send message",
          error: error.message,
        });
      }
    });

    // Handle read receipts
    socket.on("markAsRead", async ({ conversationId, messageIds }) => {
      try {
        logger.info(
          `[${new Date().toISOString()}] User ${userId} marking ${
            messageIds.length
          } messages as read in ${conversationId}`
        );

        await Message.updateMany({ _id: { $in: messageIds } }, { read: true });

        // Update conversation unread count
        const conversation = await Conversation.findById(conversationId);
        if (conversation) {
          conversation.unreadCount.set(userId, 0);
          await conversation.save();
        }

        // Emit read receipt to conversation
        io.to(conversationId).emit("messagesRead", {
          reader: userId,
          messageIds,
        });
      } catch (error) {
        logger.error("Error marking messages as read:", error);
      }
    });

    // Handle user typing status
    socket.on("typing", ({ conversationId, isTyping }) => {
      socket.to(conversationId).emit("userTyping", {
        userId,
        isTyping,
      });
    });

    // Handle disconnect
    socket.on("disconnect", () => {
      const disconnectTimestamp = new Date().toISOString();
      logger.info(
        `[${disconnectTimestamp}] User disconnected: ${userId} | Socket ID: ${socket.id}`
      );

      // Remove user from online users map
      onlineUsers.delete(userId);

      // Broadcast user offline status
      io.emit("userStatus", { userId, status: "offline" });
    });

    // Handle errors
    socket.on("error", (error) => {
      logger.error(`Socket error for user ${userId}:`, error);
    });
  });

  logger.info("Socket.IO server initialized successfully");

  return io;
};

module.exports = { initSocketServer };
