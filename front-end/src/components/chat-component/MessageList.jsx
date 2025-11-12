import React, { useEffect, useRef, useState, useMemo } from "react";
import { useSelector } from "react-redux";
import { format } from "date-fns";

const MessageList = ({ conversationId }) => {
  const { messages, typingUsers } = useSelector((state) => state.chat);
  const currentUser = useSelector((state) => state.auth.user);
  const messagesEndRef = useRef(null);
  const [expandedImage, setExpandedImage] = useState(null);
  const [shouldAutoScroll, setShouldAutoScroll] = useState(true);
  const [isUserScrolling, setIsUserScrolling] = useState(false);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [previousMessageCount, setPreviousMessageCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const messagesContainerRef = useRef(null);

  const conversationMessages = useMemo(
    () => messages[conversationId] || [],
    [messages, conversationId]
  );

  // Check if user is manually scrolling
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const { scrollTop } = container;
      // With column-reverse, "bottom" is actually scrollTop = 0
      const isAtBottom = scrollTop < 50; // 50px threshold

      if (isAtBottom) {
        setIsUserScrolling(false);
        setShouldAutoScroll(true);
        setShowScrollButton(false);
      } else {
        setIsUserScrolling(true);
        setShouldAutoScroll(false);
        setShowScrollButton(true);
      }
    };

    container.addEventListener("scroll", handleScroll);
    return () => container.removeEventListener("scroll", handleScroll);
  }, [conversationId]);

  // Only auto-scroll when new messages arrive and user is not manually scrolling
  useEffect(() => {
    const currentMessageCount = conversationMessages.length;
    const hasNewMessages = currentMessageCount > previousMessageCount;

    if (
      shouldAutoScroll &&
      !isUserScrolling &&
      hasNewMessages &&
      currentMessageCount > 0
    ) {
      // Small delay to ensure DOM is updated
      setTimeout(() => {
        if (messagesContainerRef.current) {
          messagesContainerRef.current.scrollTop = 0;
        }
      }, 0);
    }

    setPreviousMessageCount(currentMessageCount);
  }, [
    conversationMessages.length,
    shouldAutoScroll,
    isUserScrolling,
    previousMessageCount,
  ]);

  // Auto-scroll when messages are first loaded for a conversation
  useEffect(() => {
    if (
      conversationMessages.length > 0 &&
      shouldAutoScroll &&
      !isUserScrolling
    ) {
      // Immediate scroll for better UX
      setTimeout(() => {
        if (messagesContainerRef.current) {
          messagesContainerRef.current.scrollTop = 0;
        }
      }, 0);
    }
  }, [conversationMessages, shouldAutoScroll, isUserScrolling]);

  // Reset auto-scroll when conversation changes
  useEffect(() => {
    setShouldAutoScroll(true);
    setIsUserScrolling(false);
    setShowScrollButton(false);
    setPreviousMessageCount(0);
    setIsLoading(true);

    // Force immediate scroll to top when conversation changes (since we're using column-reverse)
    setTimeout(() => {
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTop = 0;
      }

      // Show messages after scroll is complete
      setTimeout(() => {
        setIsLoading(false);
      }, 100);
    }, 50);
  }, [conversationId]);

  // Function to manually scroll to bottom
  const scrollToBottom = () => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = 0;
    }
    setShouldAutoScroll(true);
    setIsUserScrolling(false);
    setShowScrollButton(false);
  };

  // Check if someone is typing in this conversation
  const isTyping = Object.values(typingUsers[conversationId] || {}).some(
    (typing) => typing
  );

  if (!currentUser) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center text-gray-500">
          Please login to view messages
        </div>
      </div>
    );
  }

  const handleImageClick = (imageUrl) => {
    setExpandedImage(imageUrl);
  };

  return (
    <div className="h-full relative flex flex-col">
      <div
        ref={messagesContainerRef}
        className={`messages-container flex-1 overflow-y-auto p-4 space-y-4 transition-opacity duration-100 ${
          isLoading ? "opacity-0" : "opacity-100"
        }`}
        style={{
          scrollBehavior: "auto",
          overflowAnchor: "none",
          display: "flex",
          flexDirection: "column-reverse",
        }}
      >
        {conversationMessages.length === 0 && (
          <div className="text-center text-gray-500 my-10">
            No messages yet. Start the conversation!
          </div>
        )}

        {conversationMessages
          .slice()
          .reverse()
          .map((message, index) => {
            // Skip messages with missing sender info
            if (!message || !message.sender) return null;

            // Fix: Ensure proper comparison of sender IDs
            const senderId =
              message.sender._id || message.sender.id || message.sender;
            const currentUserId = currentUser.id || currentUser._id;
            const isMine =
              senderId === currentUserId ||
              senderId.toString() === currentUserId.toString();

            // Check if message has an image
            const hasImage =
              message.image && (message.image.url || message.image.secure_url);
            const imageUrl = hasImage
              ? message.image.secure_url || message.image.url
              : null;

            return (
              <div
                key={message._id}
                className={`flex ${isMine ? "justify-end" : "justify-start"}`}
              >
                <div className={`max-w-[70%]`}>
                  {/* Message content */}
                  <div
                    className={`p-3 rounded-lg ${
                      isMine
                        ? "bg-blue-600 text-white rounded-tr-none"
                        : "bg-gray-200 text-gray-800 rounded-tl-none"
                    }`}
                  >
                    {/* Text content */}
                    {message.content && (
                      <div className={hasImage ? "mb-2" : ""}>
                        {message.content}
                      </div>
                    )}

                    {/* Image content */}
                    {hasImage && (
                      <div className="mt-1">
                        <img
                          src={imageUrl}
                          alt="Message attachment"
                          className="max-w-full max-h-64 rounded cursor-pointer"
                          onClick={() => handleImageClick(imageUrl)}
                        />
                      </div>
                    )}
                  </div>

                  {/* Message timestamp */}
                  <div
                    className={`text-xs mt-1 ${
                      isMine ? "text-right" : "text-left"
                    } text-gray-500`}
                  >
                    {message.createdAt &&
                      format(new Date(message.createdAt), "h:mm a")}
                    {isMine && message.read && (
                      <span className="ml-1 text-blue-500">✓</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

        {/* Typing indicator */}
        {isTyping && (
          <div className="flex justify-start">
            <div className="bg-gray-200 p-3 rounded-lg text-gray-500">
              <div className="flex space-x-1">
                <div
                  className="w-2 h-2 bg-gray-500 rounded-full animate-bounce"
                  style={{ animationDelay: "0ms" }}
                ></div>
                <div
                  className="w-2 h-2 bg-gray-500 rounded-full animate-bounce"
                  style={{ animationDelay: "200ms" }}
                ></div>
                <div
                  className="w-2 h-2 bg-gray-500 rounded-full animate-bounce"
                  style={{ animationDelay: "400ms" }}
                ></div>
              </div>
            </div>
          </div>
        )}

        {/* Image viewer modal */}
        {expandedImage && (
          <div
            className="fixed inset-0 bg-black bg-opacity-75 z-50 flex items-center justify-center p-4"
            onClick={() => setExpandedImage(null)}
          >
            <div className="relative max-w-full max-h-full">
              <img
                src={expandedImage}
                alt="Expanded view"
                className="max-w-full max-h-[90vh] object-contain"
              />
              <button
                className="absolute top-2 right-2 bg-white rounded-full p-2 text-black"
                onClick={() => setExpandedImage(null)}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Invisible element to scroll to */}
        <div ref={messagesEndRef} />
      </div>

      {/* Scroll to bottom button */}
      {showScrollButton && (
        <button
          onClick={scrollToBottom}
          className="absolute bottom-4 right-4 bg-blue-600 hover:bg-blue-700 text-white rounded-full p-3 shadow-lg transition-all duration-200 z-10"
          title="Scroll to bottom"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 14l-7 7m0 0l-7-7m7 7V3"
            />
          </svg>
        </button>
      )}
    </div>
  );
};

export default MessageList;
