import React, { useRef, useEffect, useState, useCallback } from 'react';
import { VariableSizeList as List } from 'react-window';
import InfiniteLoader from 'react-window-infinite-loader';
import { useDispatch, useSelector } from 'react-redux';
import { loadMoreMessages } from '../../features/chat/chatSlice';
import './MessageList.css';

const VirtualizedMessageList = ({ 
  conversationId, 
  messages = [],
  currentUserId 
}) => {
  const dispatch = useDispatch();
  const listRef = useRef(null);
  const rowHeights = useRef({});
  const [listHeight, setListHeight] = useState(600);
  const [listWidth, setListWidth] = useState(600);
  
  const { hasMoreMessages, loadingMore } = useSelector(state => state.chat);
  const hasMore = hasMoreMessages[conversationId] || false;
  const isLoadingMore = loadingMore[conversationId] || false;

  // Calculate container dimensions
  useEffect(() => {
    const updateDimensions = () => {
      const container = document.querySelector('.messages-container');
      if (container) {
        setListHeight(container.clientHeight || 600);
        setListWidth(container.clientWidth || 600);
      }
    };

    updateDimensions();
    window.addEventListener('resize', updateDimensions);
    return () => window.removeEventListener('resize', updateDimensions);
  }, []);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (listRef.current && messages.length > 0) {
      // Scroll to bottom for new messages
      listRef.current.scrollToItem(messages.length - 1, 'end');
    }
  }, [messages.length]);

  // Get row height - dynamic based on message content
  const getRowHeight = useCallback((index) => {
    if (rowHeights.current[index]) {
      return rowHeights.current[index];
    }
    
    const message = messages[index];
    if (!message) return 80;

    // Estimate height based on content
    const hasImage = message.image && message.image.url;
    const contentLength = message.content?.length || 0;
    
    let estimatedHeight = 60; // Base height for message bubble
    
    if (hasImage) {
      estimatedHeight += 200; // Add height for image
    }
    
    // Estimate text height (roughly 20px per 50 characters)
    if (contentLength > 0) {
      const lines = Math.ceil(contentLength / 50);
      estimatedHeight += lines * 20;
    }
    
    rowHeights.current[index] = estimatedHeight;
    return estimatedHeight;
  }, [messages]);

  // Set row height after rendering
  const setRowHeight = useCallback((index, size) => {
    if (listRef.current) {
      listRef.current.resetAfterIndex(0);
    }
    rowHeights.current = { ...rowHeights.current, [index]: size };
  }, []);

  // Load more messages when scrolling to top
  const loadMoreItems = useCallback(
    (startIndex, stopIndex) => {
      if (!isLoadingMore && hasMore) {
        return dispatch(loadMoreMessages({ conversationId }));
      }
      return Promise.resolve();
    },
    [dispatch, conversationId, hasMore, isLoadingMore]
  );

  // Check if item is loaded
  const isItemLoaded = useCallback(
    (index) => !hasMore || index < messages.length,
    [hasMore, messages.length]
  );

  // Format timestamp
  const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffInMs = now - date;
    const diffInHours = diffInMs / (1000 * 60 * 60);

    if (diffInHours < 24) {
      return date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit'
      });
    } else if (diffInHours < 168) {
      return date.toLocaleDateString('en-US', {
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit'
      });
    } else {
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    }
  };

  // Row renderer
  const Row = ({ index, style }) => {
    const message = messages[index];
    const rowRef = useRef(null);

    useEffect(() => {
      if (rowRef.current) {
        const height = rowRef.current.getBoundingClientRect().height;
        setRowHeight(index, height);
      }
    }, [index]);

    if (!message) {
      return (
        <div style={style} className="message-loading">
          <div className="loading-spinner"></div>
        </div>
      );
    }

    const isOwnMessage = message.sender?._id === currentUserId;
    const isOptimistic = message.isOptimistic;

    return (
      <div style={style}>
        <div 
          ref={rowRef}
          className={`message ${isOwnMessage ? 'own-message' : 'other-message'} ${
            isOptimistic ? 'optimistic' : ''
          }`}
        >
          {!isOwnMessage && message.sender?.avatarURL && (
            <img
              src={message.sender.avatarURL}
              alt={message.sender.fullname || message.sender.username}
              className="message-avatar"
            />
          )}
          
          <div className="message-content-wrapper">
            {!isOwnMessage && (
              <div className="message-sender-name">
                {message.sender?.fullname || message.sender?.username || 'Unknown User'}
              </div>
            )}
            
            <div className="message-bubble">
              {message.image && message.image.url && (
                <div className="message-image-container">
                  <img
                    src={message.image.url}
                    alt="Sent image"
                    className="message-image"
                    loading="lazy"
                  />
                </div>
              )}
              
              {message.content && (
                <div className="message-text">{message.content}</div>
              )}
              
              <div className="message-metadata">
                <span className="message-time">
                  {formatTime(message.createdAt)}
                </span>
                {isOwnMessage && (
                  <span className={`message-status ${message.read ? 'read' : 'sent'}`}>
                    {message.read ? '✓✓' : '✓'}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // If no messages, show empty state
  if (messages.length === 0) {
    return (
      <div className="messages-empty">
        <p>No messages yet. Start the conversation!</p>
      </div>
    );
  }

  // Calculate item count (add 1 for loading indicator if loading more)
  const itemCount = hasMore ? messages.length + 1 : messages.length;

  return (
    <div className="virtualized-message-list" style={{ height: listHeight, width: listWidth }}>
      <InfiniteLoader
        isItemLoaded={isItemLoaded}
        itemCount={itemCount}
        loadMoreItems={loadMoreItems}
        minimumBatchSize={20}
        threshold={10}
      >
        {({ onItemsRendered, ref }) => (
          <List
            ref={(list) => {
              ref(list);
              listRef.current = list;
            }}
            height={listHeight}
            width={listWidth}
            itemCount={itemCount}
            itemSize={getRowHeight}
            onItemsRendered={onItemsRendered}
            overscanCount={5}
            className="message-list-virtual"
          >
            {Row}
          </List>
        )}
      </InfiniteLoader>
      
      {isLoadingMore && (
        <div className="loading-more-indicator">
          <div className="loading-spinner"></div>
          <span>Loading more messages...</span>
        </div>
      )}
    </div>
  );
};

export default VirtualizedMessageList;
