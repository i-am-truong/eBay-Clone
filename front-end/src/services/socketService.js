import { io } from 'socket.io-client';
import store from '../redux/store';
import {
  addMessage,
  updateOnlineStatus,
  updateTypingStatus,
  incrementUnreadCount,
  replaceOptimisticMessage
} from '../features/chat/chatSlice';

let socket;
// Track rooms to join when socket connects (or reconnects)
const pendingRooms = new Set();
// Track rooms we've already asked the server to join (best-effort)
const joinedRooms = new Set();

export const initSocketConnection = () => {
  try {
    // If socket already exists and is connected, return it
    if (socket && socket.connected) {
      console.log('Socket already connected, returning existing socket');
      return socket;
    }
    
    const state = store.store.getState();
    const token = state.auth.token;
    
    if (!token) {
      console.warn('No authentication token found. Socket connection aborted.');
      return null;
    }
    
    const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:9999';
    
    // Disconnect existing socket if any
    if (socket) {
      console.log('Disconnecting existing socket');
      socket.disconnect();
    }
    
    // Initialize the socket connection
    console.log('Creating new socket connection to:', API_URL);
    socket = io(API_URL, {
      auth: { token },
      transports: ['websocket', 'polling']
    });
    
    // Remove all existing listeners to prevent duplicates
    socket.removeAllListeners();
    
    // Setup event listeners
    socket.on('connect', () => {
      console.log('Connected to chat server with socket ID:', socket.id);
      // (Re)join any pending rooms on connect
      if (pendingRooms.size > 0) {
        pendingRooms.forEach((roomId) => {
          try {
            console.log('Auto-joining pending room on connect:', roomId);
            socket.emit('joinConversation', roomId);
            joinedRooms.add(roomId);
          } catch (e) {
            console.error('Failed to auto-join room on connect:', roomId, e);
          }
        });
      }
    });
    
    socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error.message);
    });
    
    socket.on('disconnect', (reason) => {
      console.log('Socket disconnected:', reason);
      // On disconnect, keep joinedRooms as pending so we rejoin later
      joinedRooms.forEach((roomId) => pendingRooms.add(roomId));
      joinedRooms.clear();
    });
    
    // Handle new messages from other users
    socket.on('newMessage', (message) => {
      console.log('Received newMessage from other user:', message);
      const state = store.store.getState();
      const activeConversation = state.chat.activeConversation;
      
      // Add new message from other users
      console.log('Adding message from other user to conversation:', message.conversationId);
      store.store.dispatch(addMessage({
        conversationId: message.conversationId,
        message
      }));
      
      // If not the active conversation, increment unread count
      if (activeConversation !== message.conversationId) {
        store.store.dispatch(incrementUnreadCount({
          conversationId: message.conversationId
        }));
      }
    });
    
    // Handle message sent confirmation (for the sender)
    socket.on('messageSent', (message) => {
      console.log('Received messageSent confirmation:', message);
      
      // Simply add the message to the conversation
      store.store.dispatch(addMessage({
        conversationId: message.conversationId,
        message
      }));
      
      // Force scroll to bottom after message is added
      setTimeout(() => {
        const messagesContainer = document.querySelector('.messages-container');
        if (messagesContainer) {
          messagesContainer.scrollTop = 0; // With column-reverse, bottom is scrollTop = 0
        }
      }, 100);
    });
    
    socket.on('userStatus', ({ userId, status }) => {
      store.store.dispatch(updateOnlineStatus({ userId, status }));
    });
    
    socket.on('userTyping', ({ userId, isTyping, conversationId }) => {
      store.store.dispatch(updateTypingStatus({
        userId,
        conversationId,
        isTyping
      }));
    });
    
    socket.on('messagesRead', ({ reader, messageIds, conversationId }) => {
      // Handle messages being marked as read by the other user
    });
    
    socket.on('disconnect', () => {
      console.log('Disconnected from chat server');
    });
    
    return socket;
  } catch (error) {
    console.error('Error initializing socket connection:', error);
    return null;
  }
};

export const joinConversation = (conversationId) => {
  if (!conversationId || !socket || !socket.connected) {
    // Queue the room to be joined on next connect
    if (conversationId) {
      pendingRooms.add(conversationId);
      console.log('Queued join for conversation (waiting for socket connect):', conversationId);
    }
    return;
  }
  
  try {
    console.log('Joining conversation:', conversationId, 'Socket ID:', socket.id);
    socket.emit('joinConversation', conversationId);
    pendingRooms.delete(conversationId);
    joinedRooms.add(conversationId);
  } catch (error) {
    console.error('Error joining conversation:', error);
  }
};

export const leaveConversation = (conversationId) => {
  if (!conversationId || !socket || !socket.connected) return;
  
  try {
    socket.emit('leaveConversation', conversationId);
    pendingRooms.delete(conversationId);
    joinedRooms.delete(conversationId);
  } catch (error) {
    console.error('Error leaving conversation:', error);
  }
};

export const sendMessage = (messageData) => {
  if (!messageData || !socket || !socket.connected) {
    console.error('Cannot send message:', { 
      hasMessageData: !!messageData, 
      hasSocket: !!socket, 
      isConnected: socket?.connected 
    });
    return;
  }
  
  try {
    console.log('Emitting sendMessage event:', messageData);
    socket.emit('sendMessage', messageData);
  } catch (error) {
    console.error('Error sending message:', error);
  }
};

export const markAsRead = (conversationId, messageIds) => {
  if (!conversationId || !messageIds || !socket || !socket.connected) return;
  
  try {
    socket.emit('markAsRead', { conversationId, messageIds });
  } catch (error) {
    console.error('Error marking messages as read:', error);
  }
};

export const sendTypingStatus = (conversationId, isTyping) => {
  if (!conversationId || !socket || !socket.connected) return;
  
  try {
    socket.emit('typing', { conversationId, isTyping });
  } catch (error) {
    console.error('Error sending typing status:', error);
  }
};

export const disconnectSocket = () => {
  if (!socket) return;
  
  try {
    socket.disconnect();
  } catch (error) {
    console.error('Error disconnecting socket:', error);
  }
}; 