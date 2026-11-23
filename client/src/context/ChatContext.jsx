import { createContext, useState, useEffect, useCallback } from "react";
import PropTypes from "prop-types";
import { io } from "socket.io-client";
import { baseUrl, getRequest, postRequest } from "../utils/services";

export const ChatContext = createContext();

export const ChatContextProvider = ({ children, user }) => {
  const [userChats, setUserChats] = useState(null);
  const [isUserChatsLoading, setIsUserChatsLoading] = useState(false);
  const [userChatsError, setUserChatsError] = useState(null);
  const [potentialChats, setPotentialChats] = useState([]);
  const [currentChat, setCurrentChat] = useState(null);
  const [messages, setMessages] = useState(null);
  const [isMessagesLoading, setIsMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState(null);
  const [sendTextMessageError, setSendTextMessageError] = useState(null);
  const [socket, setSocket] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [allUsers, setAllUsers] = useState([]);

  // Fetch chats belonging to the authenticated user.
  const getUserChats = useCallback(async () => {
    if (!user?._id) return;

    setIsUserChatsLoading(true);
    setUserChatsError(null);

    try {
      const response = await getRequest(`${baseUrl}/chats/${user._id}`);

      if (!Array.isArray(response)) {
        setUserChatsError(response);
        return;
      }

      setUserChats(response);
    } catch (error) {
      setUserChatsError({
        message: error.message,
      });
    } finally {
      setIsUserChatsLoading(false);
    }
  }, [user?._id]);

  // Connect to Socket.IO with the authenticated JWT.
  useEffect(() => {
    const token = user?.token;

    if (!token) {
      setSocket(null);
      setOnlineUsers([]);
      return;
    }

    const newSocket = io(import.meta.env.VITE_SOCKET_URL, {
      auth: { token },
    });

    newSocket.on("connect_error", (error) => {
      console.error("Socket connection rejected:", error.message);
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [user?.token]);

  // Register the authenticated user as online.
  useEffect(() => {
    if (!socket) return;

    const handleConnect = () => {
      socket.emit("addNewUser");
    };

    const handleOnlineUsers = (users) => {
      setOnlineUsers(users);
    };

    socket.on("connect", handleConnect);
    socket.on("getOnlineUsers", handleOnlineUsers);

    if (socket.connected) {
      handleConnect();
    }

    return () => {
      socket.off("connect", handleConnect);
      socket.off("getOnlineUsers", handleOnlineUsers);
    };
  }, [socket]);

  // Receive real-time messages and notifications.
  useEffect(() => {
    if (!socket) return;

    const handleMessage = async (res) => {
      if (!res?.chatId || currentChat?._id !== res.chatId) {
        return;
      }

      // Retrieve messages from the authorized backend.
      const response = await getRequest(`${baseUrl}/messages/${res.chatId}`);

      if (!Array.isArray(response)) {
        console.error("Unable to retrieve messages");
        return;
      }

      setMessages(response);
      getUserChats();
    };

    const handleNotification = (res) => {
      const isChatOpen = currentChat?.members?.some(
        (id) => id === res.senderId,
      );

      setNotifications((prev) => [
        { ...res, isRead: Boolean(isChatOpen) },
        ...prev,
      ]);

      getUserChats();
    };

    socket.on("getMessage", handleMessage);
    socket.on("getNotification", handleNotification);

    return () => {
      socket.off("getMessage", handleMessage);
      socket.off("getNotification", handleNotification);
    };
  }, [socket, currentChat, getUserChats]);

  // Fetch users and calculate potential chats.
  useEffect(() => {
    if (!user?._id) {
      setPotentialChats([]);
      setAllUsers([]);
      return;
    }

    const getUsers = async () => {
      const response = await getRequest(`${baseUrl}/users`);

      if (!Array.isArray(response)) {
        console.error("Error fetching users");
        return;
      }

      const pChats = response.filter((otherUser) => {
        if (user._id === otherUser._id) {
          return false;
        }

        const isChatCreated = userChats?.some((chat) =>
          chat.members?.includes(otherUser._id),
        );

        return !isChatCreated;
      });

      setPotentialChats(pChats);
      setAllUsers(response);
    };

    getUsers();
  }, [user?._id, userChats]);

  // Load the authenticated user's chats.
  useEffect(() => {
    getUserChats();
  }, [getUserChats]);

  // Load messages when the selected chat changes.
  useEffect(() => {
    if (!currentChat?._id) {
      setMessages([]);
      setIsMessagesLoading(false);
      setMessagesError(null);
      return;
    }

    const getMessages = async () => {
      setIsMessagesLoading(true);
      setMessagesError(null);

      try {
        const response = await getRequest(
          `${baseUrl}/messages/${currentChat._id}`,
        );

        if (!Array.isArray(response)) {
          setMessagesError(response);
          return;
        }

        setMessages(response);
      } catch (error) {
        setMessagesError({
          message: error.message,
        });
      } finally {
        setIsMessagesLoading(false);
      }
    };

    getMessages();
  }, [currentChat?._id]);

  // Save a message before requesting real-time delivery.
  const sendTextMessage = useCallback(
    async (...args) => {
      // Preserve the existing calling convention.
      const [textMessage, , currentChatId, setTextMessage] = args;

      if (!textMessage?.trim()) {
        return;
      }

      setSendTextMessageError(null);

      try {
        const response = await postRequest(
          `${baseUrl}/messages`,
          JSON.stringify({
            chatId: currentChatId,
            text: textMessage,
          }),
        );

        if (!response?._id || response.error) {
          setSendTextMessageError(
            response || { message: "Unable to send message" },
          );
          return;
        }

        // Emit once, and only after successful persistence.
        socket?.emit("sendMessage", {
          messageId: String(response._id),
        });

        setMessages((prev) => [...(prev ?? []), response]);

        getUserChats();
        setTextMessage("");
      } catch (error) {
        setSendTextMessageError({
          message: error.message,
        });
      }
    },
    [socket, getUserChats],
  );

  const updateCurrentChat = useCallback((chat) => {
    setCurrentChat(chat);
  }, []);

  const createChat = useCallback(async (firstId, secondId) => {
    const response = await postRequest(
      `${baseUrl}/chats`,
      JSON.stringify({
        firstId,
        secondId,
      }),
    );

    if (response?.error || !response?._id) {
      console.error("Error creating chat", response);
      return;
    }

    setUserChats((prev) => [...(prev ?? []), response]);
  }, []);

  const markAllNotificationsAsRead = useCallback((items) => {
    setNotifications(items.map((n) => ({ ...n, isRead: true })));
  }, []);

  const markNotificationAsRead = useCallback(
    (n, chats, currentUser, items) => {
      const desiredChat = chats?.find((chat) => {
        const chatMembers = [currentUser?._id, n.senderId];

        return chat?.members?.every((member) => chatMembers.includes(member));
      });

      const updatedNotifications = items.map((item) =>
        item.senderId === n.senderId ? { ...item, isRead: true } : item,
      );

      if (desiredChat) {
        updateCurrentChat(desiredChat);
      }

      setNotifications(updatedNotifications);
    },
    [updateCurrentChat],
  );

  const markThisUserNotificationsAsRead = useCallback(
    (thisUserNotifications, items) => {
      const updatedNotifications = items.map((item) => {
        const shouldMarkRead = thisUserNotifications.some(
          (n) => n.senderId === item.senderId,
        );

        return shouldMarkRead ? { ...item, isRead: true } : item;
      });

      setNotifications(updatedNotifications);
    },
    [],
  );

  return (
    <ChatContext.Provider
      value={{
        userChats,
        isUserChatsLoading,
        userChatsError,
        potentialChats,
        currentChat,
        createChat,
        updateCurrentChat,
        messages,
        isMessagesLoading,
        messagesError,
        sendTextMessage,
        sendTextMessageError,
        onlineUsers,
        notifications,
        allUsers,
        markAllNotificationsAsRead,
        markNotificationAsRead,
        markThisUserNotificationsAsRead,
        getUserChats,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};

ChatContextProvider.propTypes = {
  children: PropTypes.node.isRequired,
  user: PropTypes.shape({
    _id: PropTypes.string,
    token: PropTypes.string,
  }),
};
