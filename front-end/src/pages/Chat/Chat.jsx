import React, { useEffect, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { FaPlus, FaArrowLeft, FaTimes } from "react-icons/fa";
import { useLocation } from "react-router-dom";
import store from "../../redux/store";

import ConversationList from "../../components/chat-component/ConversationList";
import MessageList from "../../components/chat-component/MessageList";
import MessageInput from "../../components/chat-component/MessageInput";
import UserSearch from "../../components/chat-component/UserSearch";

import {
  fetchConversations,
  fetchMessages,
  setActiveConversation,
  startConversation,
} from "../../features/chat/chatSlice";

import {
  initSocketConnection,
  joinConversation,
  leaveConversation,
  sendMessage as socketSendMessage,
  sendTypingStatus,
  markAsRead,
} from "../../services/socketService";

const Chat = () => {
  const dispatch = useDispatch();
  const location = useLocation();
  const { conversations, activeConversation, messages, loading } = useSelector(
    (state) => state.chat
  );
  const user = useSelector((state) => state.auth.user);

  const [showNewChat, setShowNewChat] = useState(false);
  const [socket, setSocket] = useState(null);
  const [isMobile, setIsMobile] = useState(false);
  const [showConversations, setShowConversations] = useState(true);
  const [fetchedConversations, setFetchedConversations] = useState(new Set());

  // Check if we're on mobile view
  useEffect(() => {
    const checkIfMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };

    checkIfMobile();
    window.addEventListener("resize", checkIfMobile);

    return () => {
      window.removeEventListener("resize", checkIfMobile);
    };
  }, []);

  // Connect to socket on component mount
  useEffect(() => {
    const newSocket = initSocketConnection();
    setSocket(newSocket);

    // Fetch all conversations
    dispatch(fetchConversations());

    // Restore active conversation from localStorage
    const savedActiveConversation = localStorage.getItem("activeConversation");
    if (savedActiveConversation) {
      dispatch(setActiveConversation(savedActiveConversation));
      // Also fetch messages for the restored conversation
      dispatch(fetchMessages({ conversationId: savedActiveConversation }));
      setFetchedConversations((prev) =>
        new Set(prev).add(savedActiveConversation)
      );
    }

    // Disable body scroll when chat is open
    document.body.style.overflow = "hidden";

    return () => {
      // Re-enable body scroll when chat is closed
      document.body.style.overflow = "unset";
    };
  }, [dispatch]); // Remove activeConversation from dependencies

  // Handle page unload and visibility change
  useEffect(() => {
    const handleBeforeUnload = () => {
      // Keep the active conversation in localStorage for next visit
      if (activeConversation) {
        localStorage.setItem("activeConversation", activeConversation);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden" && activeConversation) {
        localStorage.setItem("activeConversation", activeConversation);
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [activeConversation]);

  // Reset fetched conversations when component unmounts or user changes
  useEffect(() => {
    return () => {
      setFetchedConversations(new Set());
      // Clear active conversation when user changes (logout)
      localStorage.removeItem("activeConversation");
    };
  }, [user]);

  // Handle initial conversation selection
  useEffect(() => {
    if (location.state?.conversationId) {
      dispatch(setActiveConversation(location.state.conversationId));
      localStorage.setItem("activeConversation", location.state.conversationId);
    }
  }, [location.state, dispatch]);

  // Join conversation room when active conversation changes
  useEffect(() => {
    if (!activeConversation || !socket) return;

    // Only fetch messages if we haven't fetched them before
    if (!fetchedConversations.has(activeConversation)) {
      dispatch(fetchMessages({ conversationId: activeConversation }));
      setFetchedConversations((prev) => new Set(prev).add(activeConversation));
    }

    // Get recipientId from conversations
    const conversation = conversations.find(
      (c) => c._id === activeConversation
    );
    const recipientId = conversation?.participant?._id;

    // Join the conversation room with recipientId for encryption key request
    joinConversation(activeConversation, recipientId);

    // Mobile: Switch to message view
    if (isMobile) {
      setShowConversations(false);
    }

    const messagesContainer = document.querySelector(".messages-container");
    if (messagesContainer) {
      messagesContainer.scrollTop = 0; // With column-reverse, bottom is scrollTop = 0
    }

    return () => {
      leaveConversation(activeConversation);
    };
  }, [
    activeConversation,
    socket,
    dispatch,
    isMobile,
    fetchedConversations,
    conversations,
  ]);

  // Handle marking messages as read when messages change
  useEffect(() => {
    if (!activeConversation || !user) return;

    const conversationMessages = messages[activeConversation] || [];
    const unreadMessages = conversationMessages
      .filter((msg) => !msg.read && msg.sender._id !== user.id)
      .map((msg) => msg._id);

    if (unreadMessages.length > 0) {
      markAsRead(activeConversation, unreadMessages);
    }

    // Auto-scroll to bottom when messages change (scrollTop = 0 with column-reverse)
    if (conversationMessages.length > 0) {
      setTimeout(() => {
        const messagesContainer = document.querySelector(".messages-container");
        if (messagesContainer) {
          messagesContainer.scrollTop = 0;
        }
      }, 100);
    }
  }, [messages, activeConversation, user]);

  const handleSelectConversation = (conversationId) => {
    dispatch(setActiveConversation(conversationId));

    // Save active conversation to localStorage
    localStorage.setItem("activeConversation", conversationId);

    // If we haven't fetched messages for this conversation, fetch them
    if (!fetchedConversations.has(conversationId)) {
      dispatch(fetchMessages({ conversationId }));
      setFetchedConversations((prev) => new Set(prev).add(conversationId));
    }

    // Get recipientId from conversations
    const conversation = conversations.find((c) => c._id === conversationId);
    const recipientId = conversation?.participant?._id;

    // Join the conversation room immediately with recipientId
    if (socket) {
      joinConversation(conversationId, recipientId);
    }

    // Force immediate scroll to bottom (scrollTop = 0 with column-reverse)
    setTimeout(() => {
      const messagesContainer = document.querySelector(".messages-container");
      if (messagesContainer) {
        messagesContainer.scrollTop = 0;
      }
    }, 100);

    // Additional scroll after messages are loaded
    setTimeout(() => {
      const messagesContainer = document.querySelector(".messages-container");
      if (messagesContainer) {
        messagesContainer.scrollTop = 0;
      }
    }, 0);
  };

  const handleSendMessage = (content, imageData = null) => {
    if (!activeConversation) return;
    if (!content.trim() && !imageData) return;

    // Find the conversation
    const conversation = conversations.find(
      (c) => c._id === activeConversation
    );
    if (!conversation) return;

    console.log("Sending message:", {
      content,
      conversationId: activeConversation,
      recipientId: conversation.participant._id,
    });

    // Prepare message data for socket
    const messageData = {
      content: content.trim(),
      recipientId: conversation.participant._id,
      conversationId: activeConversation,
    };

    // Add image data if available
    if (imageData) {
      messageData.image = {
        public_id: imageData.public_id,
        url: imageData.url,
        secure_url: imageData.secure_url,
      };
    }

    // Send message via socket
    socketSendMessage(messageData);

    // Fallback: If socket doesn't work, refetch messages after 2 seconds
    setTimeout(() => {
      const state = store.getState();
      const conversationMessages =
        state.chat.messages[activeConversation] || [];
      const hasRecentMessage = conversationMessages.some(
        (msg) =>
          msg.content === content.trim() &&
          new Date(msg.createdAt) > new Date(Date.now() - 5000)
      );

      if (!hasRecentMessage) {
        console.log("Socket may not have worked, refetching messages");
        dispatch(fetchMessages({ conversationId: activeConversation }));
      }
    }, 2000);
  };

  const handleTyping = (isTyping) => {
    if (!activeConversation) return;
    sendTypingStatus(activeConversation, isTyping);
  };

  const handleSelectUser = (user) => {
    dispatch(startConversation(user._id));
    setShowNewChat(false);
  };

  const handleBackToList = () => {
    setShowConversations(true);
  };

  return (
    <div
      className="fixed inset-0 bg-gray-100 flex items-center justify-center p-4 z-[9999]"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 9999,
      }}
    >
      <div className="w-full max-w-6xl h-[calc(100vh-2rem)] bg-white rounded-lg shadow-lg flex relative">
        {/* Close button */}
        <button
          onClick={() => {
            // Clear active conversation from localStorage when closing chat
            localStorage.removeItem("activeConversation");
            window.history.back();
          }}
          className="absolute top-4 right-4 z-10 p-2 bg-gray-100 hover:bg-gray-200 rounded-full transition-colors"
          title="Close chat"
        >
          <FaTimes className="text-gray-600" />
        </button>
        {/* Left sidebar - Conversations list */}
        {(!isMobile || showConversations) && (
          <div className="w-full md:w-1/3 h-full border-r border-gray-200 flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-gray-200 flex-shrink-0">
              <h2 className="text-lg font-semibold">Messages</h2>
              <button
                className="p-2 bg-blue-600 text-white rounded-full hover:bg-blue-700 transition-colors"
                onClick={() => setShowNewChat(!showNewChat)}
              >
                <FaPlus />
              </button>
            </div>

            {/* Search for new users */}
            {showNewChat && (
              <div className="p-4 border-b border-gray-200 flex-shrink-0">
                <UserSearch onSelectUser={handleSelectUser} />
              </div>
            )}

            {/* Conversations list */}
            <div className="flex-1 overflow-y-auto">
              {loading && !conversations.length ? (
                <div className="p-4 text-center text-gray-500">
                  Loading conversations...
                </div>
              ) : conversations.length === 0 ? (
                <div className="p-4 text-center text-gray-500">
                  No conversations yet. Start a new chat!
                </div>
              ) : (
                <ConversationList
                  onSelectConversation={handleSelectConversation}
                />
              )}
            </div>
          </div>
        )}

        {/* Right area - Messages */}
        {(!isMobile || !showConversations) && (
          <div className="w-full md:w-2/3 h-full flex flex-col">
            {activeConversation ? (
              <>
                {/* Chat header */}
                <div className="flex items-center p-4 border-b border-gray-200 flex-shrink-0">
                  {isMobile && (
                    <button
                      className="mr-3 p-1 rounded-full hover:bg-gray-200 transition-colors"
                      onClick={handleBackToList}
                    >
                      <FaArrowLeft className="text-gray-600" />
                    </button>
                  )}

                  {conversations.find((c) => c._id === activeConversation) && (
                    <>
                      <div className="w-10 h-10 rounded-full bg-gray-300 mr-3 flex items-center justify-center overflow-hidden">
                        {(() => {
                          const activeConv = conversations.find(
                            (c) => c._id === activeConversation
                          );
                          const participant = activeConv?.participant;

                          if (participant?.avatarURL) {
                            return (
                              <img
                                src={participant.avatarURL}
                                alt={participant.username || "User"}
                                className="w-full h-full object-cover"
                              />
                            );
                          } else {
                            return (
                              <span className="text-lg font-bold text-gray-600">
                                {participant?.fullname?.[0] ||
                                  participant?.username?.[0] ||
                                  "?"}
                              </span>
                            );
                          }
                        })()}
                      </div>
                      <div>
                        <h3 className="font-medium">
                          {(() => {
                            const activeConv = conversations.find(
                              (c) => c._id === activeConversation
                            );
                            const participant = activeConv?.participant;
                            return (
                              participant?.fullname ||
                              participant?.username ||
                              "Unknown User"
                            );
                          })()}
                        </h3>
                      </div>
                    </>
                  )}
                </div>

                {/* Messages */}
                <div className="flex-1 min-h-0">
                  <MessageList conversationId={activeConversation} />
                </div>

                {/* Message input */}
                <div className="flex-shrink-0">
                  <MessageInput
                    onSendMessage={handleSendMessage}
                    onTyping={handleTyping}
                  />
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center p-4 text-center text-gray-500">
                <div>
                  <p className="mb-4 text-lg">
                    Select a conversation or start a new one
                  </p>
                  <button
                    className="bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 transition-colors"
                    onClick={() => setShowNewChat(true)}
                  >
                    Start New Conversation
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Chat;
