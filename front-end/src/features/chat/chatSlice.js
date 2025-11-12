import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axios from 'axios';
import chatStorage from '../../utils/indexedDBStorage';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:9999/api';

// Async thunk for fetching conversations
export const fetchConversations = createAsyncThunk(
  'chat/fetchConversations',
  async (_, { getState, rejectWithValue }) => {
    try {
      const token = getState().auth.token;
      if (!token) {
        return rejectWithValue('No token found');
      }

      // Try to get from IndexedDB first
      const cachedConversations = await chatStorage.getConversations();
      
      const response = await axios.get(`${API_URL}/chat/conversations`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      const conversations = response.data.conversations;

      // Save to IndexedDB
      await chatStorage.saveConversations(conversations);
      
      return {
        conversations,
        fromCache: false
      };
    } catch (error) {
      // If network fails, return cached data
      const cachedConversations = await chatStorage.getConversations();
      if (cachedConversations.length > 0) {
        return {
          conversations: cachedConversations,
          fromCache: true
        };
      }
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch conversations');
    }
  }
);

// Async thunk for fetching messages with cursor pagination
export const fetchMessages = createAsyncThunk(
  'chat/fetchMessages',
  async ({ conversationId, cursor = null, limit = 50 }, { getState, rejectWithValue }) => {
    try {
      const token = getState().auth.token;
      if (!token) {
        return rejectWithValue('No token found');
      }

      // If no cursor, try to get from IndexedDB first
      if (!cursor) {
        const cachedMessages = await chatStorage.getAllMessages(conversationId);
        if (cachedMessages.length > 0) {
          // Return cached messages immediately for faster UX
          // We'll still fetch from server in background
        }
      }
      
      const params = new URLSearchParams();
      if (cursor) params.append('cursor', cursor);
      params.append('limit', limit);

      const response = await axios.get(
        `${API_URL}/chat/conversations/${conversationId}/messages?${params}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      
      const { messages, hasMore, nextCursor } = response.data;

      // Save to IndexedDB (append if cursor, replace if initial load)
      await chatStorage.saveMessages(conversationId, messages, !!cursor);

      return {
        conversationId,
        messages,
        hasMore,
        nextCursor,
        isInitialLoad: !cursor
      };
    } catch (error) {
      // If network fails and it's initial load, return cached data
      if (!cursor) {
        const cachedMessages = await chatStorage.getAllMessages(conversationId);
        if (cachedMessages.length > 0) {
          return {
            conversationId,
            messages: cachedMessages,
            hasMore: false,
            nextCursor: null,
            isInitialLoad: true,
            fromCache: true
          };
        }
      }
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch messages');
    }
  }
);

// Async thunk for loading more (older) messages
export const loadMoreMessages = createAsyncThunk(
  'chat/loadMoreMessages',
  async ({ conversationId }, { getState, rejectWithValue }) => {
    try {
      const token = getState().auth.token;
      if (!token) {
        return rejectWithValue('No token found');
      }

      const { messages, messageCursors } = getState().chat;
      const cursor = messageCursors[conversationId];

      if (!cursor) {
        return rejectWithValue('No cursor available');
      }

      const params = new URLSearchParams();
      params.append('cursor', cursor);
      params.append('limit', '50');

      const response = await axios.get(
        `${API_URL}/chat/conversations/${conversationId}/messages?${params}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      
      const { messages: newMessages, hasMore, nextCursor } = response.data;

      // Save to IndexedDB (append)
      await chatStorage.saveMessages(conversationId, newMessages, true);

      return {
        conversationId,
        messages: newMessages,
        hasMore,
        nextCursor
      };
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to load more messages');
    }
  }
);

// Async thunk for starting a new conversation
export const startConversation = createAsyncThunk(
  'chat/startConversation',
  async (userId, { getState, rejectWithValue }) => {
    try {
      const token = getState().auth.token;
      if (!token) {
        return rejectWithValue('No token found');
      }
      
      const response = await axios.get(
        `${API_URL}/chat/conversations/user/${userId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      
      return response.data.conversation;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to start conversation');
    }
  }
);

const initialState = {
  conversations: [],
  activeConversation: null,
  messages: {}, // { conversationId: [messages] }
  messageCursors: {}, // { conversationId: cursor }
  hasMoreMessages: {}, // { conversationId: boolean }
  loadingMore: {}, // { conversationId: boolean }
  loading: false,
  error: null,
  onlineUsers: {},
  typingUsers: {}
};

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    setActiveConversation: (state, action) => {
      state.activeConversation = action.payload;
    },
    addMessage: (state, action) => {
      const { conversationId, message } = action.payload;
      if (!state.messages[conversationId]) {
        state.messages[conversationId] = [];
      }
      state.messages[conversationId].push(message);

      // Save to IndexedDB asynchronously
      chatStorage.saveMessages(conversationId, [message], true).catch(console.error);
      
      // Update the last message of the conversation
      const conversationIndex = state.conversations.findIndex(
        conv => conv._id === conversationId
      );
      
      if (conversationIndex !== -1) {
        state.conversations[conversationIndex].lastMessage = message;
        
        // Move this conversation to the top
        const conversation = state.conversations[conversationIndex];
        state.conversations.splice(conversationIndex, 1);
        state.conversations.unshift(conversation);
      }
    },
    replaceOptimisticMessage: (state, action) => {
      const { conversationId, tempId, realMessage } = action.payload;
      
      if (state.messages[conversationId]) {
        // Find the optimistic message to replace (most recent one)
        let messageIndex = -1;
        if (tempId) {
          // Try to find by tempId first
          messageIndex = state.messages[conversationId].findIndex(
            msg => (msg.tempId === tempId || msg._id === tempId) && msg.isOptimistic
          );
        }
        
        // If not found by tempId, find the most recent optimistic message
        if (messageIndex === -1) {
          messageIndex = state.messages[conversationId].findLastIndex(
            msg => msg.isOptimistic && msg.sender._id === realMessage.sender._id
          );
        }
        
        if (messageIndex !== -1) {
          // Replace optimistic message with real message
          state.messages[conversationId][messageIndex] = realMessage;
          console.log('Replaced optimistic message with real message:', realMessage._id);
        } else {
          // If no optimistic message found, add the real message
          state.messages[conversationId].push(realMessage);
          console.log('No optimistic message found, added real message:', realMessage._id);
        }

        // Update IndexedDB
        chatStorage.saveMessages(conversationId, [realMessage], true).catch(console.error);
        
        // Update the last message of the conversation
        const conversationIndex = state.conversations.findIndex(
          conv => conv._id === conversationId
        );
        
        if (conversationIndex !== -1) {
          state.conversations[conversationIndex].lastMessage = realMessage;
          
          // Move this conversation to the top
          const conversation = state.conversations[conversationIndex];
          state.conversations.splice(conversationIndex, 1);
          state.conversations.unshift(conversation);
        }
      }
    },
    markMessagesAsRead: (state, action) => {
      const { conversationId, messageIds } = action.payload;
      
      if (state.messages[conversationId]) {
        state.messages[conversationId] = state.messages[conversationId].map(
          message => messageIds.includes(message._id) 
            ? { ...message, read: true } 
            : message
        );
      }
      
      // Update unread count for this conversation
      const conversationIndex = state.conversations.findIndex(
        conv => conv._id === conversationId
      );
      
      if (conversationIndex !== -1) {
        state.conversations[conversationIndex].unreadCount = 0;
      }
    },
    updateOnlineStatus: (state, action) => {
      const { userId, status } = action.payload;
      state.onlineUsers[userId] = status === 'online';
    },
    updateTypingStatus: (state, action) => {
      const { userId, conversationId, isTyping } = action.payload;
      
      if (!state.typingUsers[conversationId]) {
        state.typingUsers[conversationId] = {};
      }
      
      state.typingUsers[conversationId][userId] = isTyping;
    },
    incrementUnreadCount: (state, action) => {
      const { conversationId } = action.payload;
      const conversationIndex = state.conversations.findIndex(
        conv => conv._id === conversationId
      );
      
      if (conversationIndex !== -1) {
        const currentCount = state.conversations[conversationIndex].unreadCount || 0;
        state.conversations[conversationIndex].unreadCount = currentCount + 1;
      }
    },
    clearChatState: (state) => {
      // Clear IndexedDB asynchronously
      chatStorage.clearAll().catch(console.error);
      return initialState;
    }
  },
  extraReducers: (builder) => {
    builder
      // Handle fetchConversations
      .addCase(fetchConversations.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchConversations.fulfilled, (state, action) => {
        state.conversations = action.payload.conversations;
        state.loading = false;
      })
      .addCase(fetchConversations.rejected, (state, action) => {
        state.error = action.payload;
        state.loading = false;
      })
      
      // Handle fetchMessages
      .addCase(fetchMessages.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchMessages.fulfilled, (state, action) => {
        const { conversationId, messages, hasMore, nextCursor, isInitialLoad } = action.payload;
        
        if (isInitialLoad) {
          state.messages[conversationId] = messages;
        } else {
          // Prepend older messages
          state.messages[conversationId] = [
            ...messages,
            ...(state.messages[conversationId] || [])
          ];
        }
        
        state.hasMoreMessages[conversationId] = hasMore;
        state.messageCursors[conversationId] = nextCursor;
        state.loading = false;
        
        // Reset unread count
        const conversationIndex = state.conversations.findIndex(
          conv => conv._id === conversationId
        );
        
        if (conversationIndex !== -1) {
          state.conversations[conversationIndex].unreadCount = 0;
        }
      })
      .addCase(fetchMessages.rejected, (state, action) => {
        state.error = action.payload;
        state.loading = false;
      })
      
      // Handle loadMoreMessages
      .addCase(loadMoreMessages.pending, (state, action) => {
        const conversationId = action.meta.arg.conversationId;
        state.loadingMore[conversationId] = true;
      })
      .addCase(loadMoreMessages.fulfilled, (state, action) => {
        const { conversationId, messages, hasMore, nextCursor } = action.payload;
        
        // Prepend older messages
        state.messages[conversationId] = [
          ...messages,
          ...(state.messages[conversationId] || [])
        ];
        
        state.hasMoreMessages[conversationId] = hasMore;
        state.messageCursors[conversationId] = nextCursor;
        state.loadingMore[conversationId] = false;
      })
      .addCase(loadMoreMessages.rejected, (state, action) => {
        const conversationId = action.meta.arg.conversationId;
        state.loadingMore[conversationId] = false;
      })
      
      // Handle startConversation
      .addCase(startConversation.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(startConversation.fulfilled, (state, action) => {
        // Check if conversation already exists
        const existingIndex = state.conversations.findIndex(
          conv => conv._id === action.payload._id
        );
        
        if (existingIndex === -1) {
          state.conversations.unshift(action.payload);
        }
        
        state.activeConversation = action.payload._id;
        state.loading = false;
      })
      .addCase(startConversation.rejected, (state, action) => {
        state.error = action.payload;
        state.loading = false;
      });
  }
});

export const {
  setActiveConversation,
  addMessage,
  replaceOptimisticMessage,
  markMessagesAsRead,
  updateOnlineStatus,
  updateTypingStatus,
  incrementUnreadCount,
  clearChatState
} = chatSlice.actions;

export default chatSlice.reducer; 