import { io } from "socket.io-client";
import store from "../redux/store";
import {
  addMessage,
  updateOnlineStatus,
  updateTypingStatus,
  incrementUnreadCount,
  replaceOptimisticMessage,
} from "../features/chat/chatSlice";
import encryptionService from "../utils/encryption";

let socket;
// Track rooms to join when socket connects (or reconnects)
const pendingRooms = new Set();
// Track rooms we've already asked the server to join (best-effort)
const joinedRooms = new Set();
// Store encryption keys for conversations
const conversationKeys = new Map();

export const initSocketConnection = () => {
  try {
    // If socket already exists and is connected, return it
    if (socket && socket.connected) {
      console.log("Socket already connected, returning existing socket");
      return socket;
    }

    const state = store.store.getState();
    const token = state.auth.token;

    if (!token) {
      console.warn("No authentication token found. Socket connection aborted.");
      return null;
    }

    const API_URL = process.env.REACT_APP_API_URL || "http://localhost:9999";

    // Disconnect existing socket if any
    if (socket) {
      console.log("Disconnecting existing socket");
      socket.disconnect();
    }

    // Initialize the socket connection
    console.log("Creating new socket connection to:", API_URL);
    socket = io(API_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
    });

    // Remove all existing listeners to prevent duplicates
    socket.removeAllListeners();

    // Setup event listeners
    socket.on("connect", () => {
      console.log("Connected to chat server with socket ID:", socket.id);
      // (Re)join any pending rooms on connect
      if (pendingRooms.size > 0) {
        pendingRooms.forEach((roomId) => {
          try {
            console.log("Auto-joining pending room on connect:", roomId);
            socket.emit("joinConversation", roomId);
            joinedRooms.add(roomId);
          } catch (e) {
            console.error("Failed to auto-join room on connect:", roomId, e);
          }
        });
      }
    });

    socket.on("connect_error", (error) => {
      console.error("Socket connection error:", error.message);
    });

    socket.on("disconnect", (reason) => {
      console.log("Socket disconnected:", reason);
      // On disconnect, keep joinedRooms as pending so we rejoin later
      joinedRooms.forEach((roomId) => pendingRooms.add(roomId));
      joinedRooms.clear();
    });

    // Handle encryption key response
    socket.on("encryptionKey", ({ conversationId, key }) => {
      console.log(
        "✅ Received encryption key for conversation:",
        conversationId
      );
      console.log("Key length:", key?.length);
      conversationKeys.set(conversationId, key);
      // Also store in sessionStorage for persistence
      encryptionService.setConversationKey(conversationId, key);
    });

    // Handle new messages from other users
    socket.on("newMessage", async (message) => {
      console.log("Received newMessage from other user:", message);
      const state = store.store.getState();
      const activeConversation = state.chat.activeConversation;

      // Decrypt message if encrypted
      if (message.encrypted && message.content) {
        try {
          const key =
            conversationKeys.get(message.conversationId) ||
            encryptionService.getConversationKey(message.conversationId);

          if (key && message.iv) {
            const decryptedContent = await encryptionService.decrypt(
              message.content,
              message.iv,
              key
            );
            message.content = decryptedContent;
            message.decrypted = true;
            console.log("Message decrypted successfully");
          } else {
            console.warn("Cannot decrypt message: missing key or IV");
            message.content = "[Encrypted message - key not available]";
          }
        } catch (error) {
          console.error("Error decrypting message:", error);
          message.content = "[Failed to decrypt message]";
        }
      }

      // Add new message from other users
      console.log(
        "Adding message from other user to conversation:",
        message.conversationId
      );
      store.store.dispatch(
        addMessage({
          conversationId: message.conversationId,
          message,
        })
      );

      // If not the active conversation, increment unread count
      if (activeConversation !== message.conversationId) {
        store.store.dispatch(
          incrementUnreadCount({
            conversationId: message.conversationId,
          })
        );
      }
    });

    // Handle message sent confirmation (for the sender)
    socket.on("messageSent", async (message) => {
      console.log("Received messageSent confirmation:", message);

      // Decrypt message if encrypted (for display purposes)
      if (message.encrypted && message.content) {
        try {
          const key =
            conversationKeys.get(message.conversationId) ||
            encryptionService.getConversationKey(message.conversationId);

          if (key && message.iv) {
            const decryptedContent = await encryptionService.decrypt(
              message.content,
              message.iv,
              key
            );
            message.content = decryptedContent;
            message.decrypted = true;
          }
        } catch (error) {
          console.error("Error decrypting sent message:", error);
        }
      }

      // Simply add the message to the conversation
      store.store.dispatch(
        addMessage({
          conversationId: message.conversationId,
          message,
        })
      );

      // Force scroll to bottom after message is added
      setTimeout(() => {
        const messagesContainer = document.querySelector(".messages-container");
        if (messagesContainer) {
          messagesContainer.scrollTop = 0; // With column-reverse, bottom is scrollTop = 0
        }
      }, 100);
    });

    socket.on("userStatus", ({ userId, status }) => {
      store.store.dispatch(updateOnlineStatus({ userId, status }));
    });

    socket.on("userTyping", ({ userId, isTyping, conversationId }) => {
      store.store.dispatch(
        updateTypingStatus({
          userId,
          conversationId,
          isTyping,
        })
      );
    });

    socket.on("messagesRead", ({ reader, messageIds, conversationId }) => {
      // Handle messages being marked as read by the other user
    });

    socket.on("disconnect", () => {
      console.log("Disconnected from chat server");
    });

    return socket;
  } catch (error) {
    console.error("Error initializing socket connection:", error);
    return null;
  }
};

export const joinConversation = (conversationId, recipientId = null) => {
  if (!conversationId || !socket || !socket.connected) {
    // Queue the room to be joined on next connect
    if (conversationId) {
      pendingRooms.add(conversationId);
      console.log(
        "Queued join for conversation (waiting for socket connect):",
        conversationId
      );
    }
    return;
  }

  try {
    console.log(
      "Joining conversation:",
      conversationId,
      "Socket ID:",
      socket.id
    );
    socket.emit("joinConversation", conversationId);
    pendingRooms.delete(conversationId);
    joinedRooms.add(conversationId);

    // Request encryption key if we don't have one
    const existingKey =
      conversationKeys.get(conversationId) ||
      encryptionService.getConversationKey(conversationId);

    if (!existingKey && recipientId) {
      console.log(
        "🔑 Requesting encryption key for conversation:",
        conversationId,
        "recipientId:",
        recipientId
      );
      socket.emit("requestEncryptionKey", { conversationId, recipientId });
    } else if (existingKey) {
      console.log(
        "✅ Using existing encryption key for conversation:",
        conversationId,
        "Key length:",
        existingKey?.length
      );
      conversationKeys.set(conversationId, existingKey);
    } else {
      console.warn(
        "⚠️ No recipientId provided, cannot request encryption key for:",
        conversationId
      );
    }
  } catch (error) {
    console.error("Error joining conversation:", error);
  }
};

export const leaveConversation = (conversationId) => {
  if (!conversationId || !socket || !socket.connected) return;

  try {
    socket.emit("leaveConversation", conversationId);
    pendingRooms.delete(conversationId);
    joinedRooms.delete(conversationId);
  } catch (error) {
    console.error("Error leaving conversation:", error);
  }
};

export const sendMessage = async (messageData) => {
  if (!messageData || !socket || !socket.connected) {
    console.error("Cannot send message:", {
      hasMessageData: !!messageData,
      hasSocket: !!socket,
      isConnected: socket?.connected,
    });
    return;
  }

  try {
    console.log("Preparing to send message:", messageData);

    // Encrypt message content if available
    if (messageData.content) {
      const key =
        conversationKeys.get(messageData.conversationId) ||
        encryptionService.getConversationKey(messageData.conversationId);

      console.log(
        "🔐 Encryption check - ConversationId:",
        messageData.conversationId,
        "Has key:",
        !!key,
        "Key length:",
        key?.length
      );

      if (key) {
        try {
          const encrypted = await encryptionService.encrypt(
            messageData.content,
            key
          );
          messageData.content = encrypted.ciphertext;
          messageData.iv = encrypted.iv;
          messageData.encrypted = true;
          console.log(
            "✅ Message encrypted successfully - IV:",
            encrypted.iv?.substring(0, 10) + "..."
          );
        } catch (error) {
          console.error("❌ Encryption error:", error);
          // Send unencrypted if encryption fails
          messageData.encrypted = false;
        }
      } else {
        console.warn("⚠️ No encryption key available, sending unencrypted");
        messageData.encrypted = false;
      }
    }

    console.log(
      "📤 Emitting sendMessage event - Encrypted:",
      messageData.encrypted
    );
    socket.emit("sendMessage", messageData);
  } catch (error) {
    console.error("Error sending message:", error);
  }
};

export const markAsRead = (conversationId, messageIds) => {
  if (!conversationId || !messageIds || !socket || !socket.connected) return;

  try {
    socket.emit("markAsRead", { conversationId, messageIds });
  } catch (error) {
    console.error("Error marking messages as read:", error);
  }
};

export const sendTypingStatus = (conversationId, isTyping) => {
  if (!conversationId || !socket || !socket.connected) return;

  try {
    socket.emit("typing", { conversationId, isTyping });
  } catch (error) {
    console.error("Error sending typing status:", error);
  }
};

export const disconnectSocket = () => {
  if (!socket) return;

  try {
    socket.disconnect();
  } catch (error) {
    console.error("Error disconnecting socket:", error);
  }
};
