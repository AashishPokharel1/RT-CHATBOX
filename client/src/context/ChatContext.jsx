import { createContext, useState, useEffect, useCallback } from "react";
import { baseUrl, getRequest, postRequest } from "../utils/services";
export const ChatContext = createContext();
import { io } from "socket.io-client";

export const ChatContextProvider = ({ children, user }) => {
  const [userChats, setUserChats] = useState(null);
  const [isUserChatsLoading, setIsUserChatsLoading] = useState(false);
  const [userChatsError, setUserChatsError] = useState(null);
  const [potentialChats, setPotentialChats] = useState([]);
  const [currentChat, setCurrentChat] = useState(null);
  const [messages, setMessages] = useState(null);
  const [isMessagesLoading, setIsMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState(false);
  const [sendTextMessageError, setSendTextMessageError] = useState(null);
  const [socket, setSocket] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [allUsers, setAllUsers] = useState([]);

  //initial socket

  useEffect(() => {
    const token = user?.token;

    // Do not connect if the user is not logged in
    if (!token) {
      setSocket(null);
      return;
    }

    // Connect using the user's JWT
    const newSocket = io(import.meta.env.VITE_SOCKET_URL, {
      auth: {
        token: token,
      },
    });

    newSocket.on("connect_error", (error) => {
      console.error("Socket connection rejected:", error.message);
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [user?.token]);

  //add online users
  useEffect(() => {
    if (socket === null) return;
    socket.emit("addNewUser");
    socket.on("getOnlineUsers", (res) => {
      setOnlineUsers(res);
    });

    return () => {
      socket.off("getOnlineUsers");
    };
  }, [socket]);

  // recieve message and notification
  useEffect(() => {
    if (socket === null) return;

    socket.on("getMessage", async (res) => {
      if (!res?.chatId || currentChat?._id !== res.chatId) {
        return;
      }

      // Retrieve messages through the authorized backend
      const response = await getRequest(`${baseUrl}/messages/${res.chatId}`);

      if (!Array.isArray(response)) {
        console.error("Unable to retrieve messages");
        return;
      }

      setMessages(response);
      getUserChats();
    });

    socket.on("getNotification", (res) => {
      const isChatOpen = currentChat?.members.some((id) => id === res.senderId);
      if (isChatOpen) {
        setNotifications((prev) => [{ ...res, isRead: true }, ...prev]);
      } else {
        setNotifications((prev) => [res, ...prev]);
      }
      getUserChats();
    });

    return () => {
      socket.off("getMessage");
      socket.off("getNotifications");
    };
  }, [socket, currentChat]);

  useEffect(() => {
    const getUsers = async () => {
      const response = await getRequest(`${baseUrl}/users`);

      if (response.error) {
        return console.log("Error fetching users", response);
      }

      const pChats = response.filter((u) => {
        let isChatCreated = false;

        if (user?._id === u._id) return false;

        if (userChats) {
          isChatCreated = userChats?.some((chat) => {
            return chat.members[0] === u._id || chat.members[1] === u._id;
          });
        }

        return !isChatCreated;
      });

      setPotentialChats(pChats);
      setAllUsers(response);
    };

    getUsers();
  }, [userChats]);

  useEffect(() => {
    getUserChats();
  }, [user]);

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

      const response = await getRequest(
        `${baseUrl}/messages/${currentChat?._id}`,
      );

      setIsMessagesLoading(false);

      if (response.error) {
        return setMessagesError(response);
      }
      setMessages(response);
    };

    getMessages();
  }, [currentChat]);

  async function getUserChats() {
    if (user?._id) {
      setIsUserChatsLoading(true);
      setUserChatsError(null);

      const response = await getRequest(`${baseUrl}/chats/${user?._id}`);
      setIsUserChatsLoading(false);

      if (response.error) {
        return setUserChatsError(response);
      }

      setUserChats(response);
    }
  }

  const sendTextMessage = useCallback(
    async (
      textMessage,
      sender,
      currentChatId,
      setTextMessage,
      recipientUser,
    ) => {
      if (!textMessage) return console.log("You must type something");

      const response = await postRequest(
        `${baseUrl}/messages`,
        JSON.stringify({
          chatId: currentChatId,
          text: textMessage,
        }),
      );

      socket?.emit("sendMessage", {
        messageId: String(response._id),
      });

      if (response.error) {
        return setSendTextMessageError(response);
      }

      socket?.emit("sendMessage", {
        messageId: String(response._id),
      });

      setMessages((prev) => [...(prev ?? []), response]);
      getUserChats();
      setTextMessage("");
    },
    [socket, user?._id],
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
    if (response.error) {
      return console.log("Error creating chat", response);
    }

    setUserChats((prev) => [...prev, response]);
  }, []);

  const markAllNotificationsAsRead = useCallback((notifications) => {
    const mNotifications = notifications.map((n) => {
      return { ...n, isRead: true };
    });

    setNotifications(mNotifications);
  }, []);

  const markNotificationAsRead = useCallback(
    (n, userChats, user, notifications) => {
      //find chat to open

      const desiredChat = userChats.find((chat) => {
        const chatMembers = [user._id, n.senderId];
        const isDesiredChat = chat?.members.every((member) => {
          return chatMembers.includes(member);
        });

        return isDesiredChat;
      });

      // mark notification as read
      const mNotifications = notifications.map((el) => {
        if (n.senderId === el.senderId) {
          return { ...n, isRead: true };
        } else {
          return el;
        }
      });

      updateCurrentChat(desiredChat);
      setNotifications(mNotifications);
    },
    [],
  );

  const markThisUserNotificationsAsRead = useCallback(
    (thisUserNotifications, notifications) => {
      //mark notifications as read

      const mNotifications = notifications.map((el) => {
        let notification;

        thisUserNotifications.forEach((n) => {
          if (n.senderId === el.senderId) {
            notification = { ...n, isRead: true };
          } else {
            notification = el;
          }
        });

        return notification;
      });

      setNotifications(mNotifications);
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
