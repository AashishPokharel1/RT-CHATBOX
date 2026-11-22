const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

require("dotenv").config();
const http = require("http");
const { Server } = require("socket.io");

const server = http.createServer();

const io = new Server(server, { cors: { origin: "*" } });

if (!process.env.JWT_SECRET_KEY) {
  throw new Error("JWT_SECRET_KEY is missing");
}

// Authenticate every incoming Socket.IO connection

io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token;

  if (typeof token !== "string" || !token) {
    return next(new Error("Authentication required"));
  }

  let decoded;

  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET_KEY, {
      algorithms: ["HS256"],
    });
  } catch (error) {
    return next(new Error("Invalid or expired token"));
  }

  if (!decoded || !mongoose.isObjectIdOrHexString(decoded._id)) {
    return next(new Error("Invalid token identity"));
  }

  try {
    const user = await mongoose.connection.db.collection("users").findOne(
      {
        _id: new mongoose.Types.ObjectId(decoded._id),
      },
      {
        projection: { _id: 1 },
      },
    );

    if (!user) {
      return next(new Error("Account no longer exists"));
    }

    socket.data.userId = String(user._id);

    return next();
  } catch (error) {
    return next(new Error("Authentication service unavailable"));
  }
});

let onlineUsers = [];

io.on("connection", (socket) => {
  console.log("new connection", socket.id);

  //listen to connection

  socket.on("addNewUser", () => {
    // Identity comes from the verified JWT, not the client
    const userId = socket.data.userId;

    if (!userId) {
      return socket.disconnect(true);
    }

    // Register this connection only once
    const alreadyRegistered = onlineUsers.some(
      (user) => user.socketId === socket.id,
    );

    if (!alreadyRegistered) {
      onlineUsers.push({
        userId,
        socketId: socket.id,
      });
    }

    io.emit("getOnlineUsers", onlineUsers);
  });

  // add message

  socket.on("sendMessage", async ({ messageId } = {}) => {
    try {
      const senderId = String(socket.data.userId);

      // Validate the message ID
      if (
        typeof messageId !== "string" ||
        !mongoose.isValidObjectId(messageId)
      ) {
        return socket.emit("messageError", {
          message: "Invalid message ID",
        });
      }

      const db = mongoose.connection.db;

      // Retrieve the original saved message
      const message = await db.collection("messages").findOne({
        _id: new mongoose.Types.ObjectId(messageId),
      });

      // Verify the authenticated sender
      if (
        !message ||
        String(message.senderId) !== senderId ||
        !mongoose.isValidObjectId(message.chatId)
      ) {
        return socket.emit("messageError", {
          message: "Message not authorized",
        });
      }

      // Retrieve the associated conversation
      const chat = await db.collection("chats").findOne({
        _id: new mongoose.Types.ObjectId(message.chatId),
      });

      const members = chat?.members?.map(String);

      // Verify conversation membership
      if (
        !members ||
        members.length !== 2 ||
        new Set(members).size !== 2 ||
        !members.includes(senderId)
      ) {
        return socket.emit("messageError", {
          message: "Access denied",
        });
      }

      // Determine the authorized recipient
      const recipientId = members.find((id) => id !== senderId);

      // Atomically claim this message for real-time notification.
      // Only the first request can successfully claim it.
      const claim = await db.collection("messages").updateOne(
        {
          _id: message._id,
          realtimeEventClaimedAt: { $exists: false },
        },
        {
          $set: {
            realtimeEventClaimedAt: new Date(),
          },
        },
      );

      if (claim.modifiedCount !== 1) {
        return socket.emit("messageError", {
          message: "Message already processed",
        });
      }

      // Use message data from MongoDB, not the client

      const safeMessage = {
        messageId: String(message._id),
        chatId: String(message.chatId),
        senderId,
      };

      const recipients = onlineUsers.filter(
        (user) => String(user.userId) === recipientId,
      );

      for (const recipient of recipients) {
        io.to(recipient.socketId).emit("getMessage", safeMessage);

        io.to(recipient.socketId).emit("getNotification", {
          senderId,
          isRead: false,
          date: new Date(),
        });
      }
    } catch (error) {
      console.error("Message delivery failed");

      socket.emit("messageError", {
        message: "Unable to deliver message",
      });
    }
  });

  socket.on("disconnect", () => {
    onlineUsers = onlineUsers.filter((user) => user.socketId !== socket.id);

    io.emit("getOnlineUsers", onlineUsers);
  });
});

async function startServer() {
  if (!process.env.ATLAS_URI) {
    throw new Error("Database URI is missing");
  }

  await mongoose.connect(process.env.ATLAS_URI);

  console.log("Socket MongoDB connection established");

  server.listen(process.env.PORT, () => {
    console.log(`Listening on ${process.env.PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Socket server startup failed:", error.message);
  process.exit(1);
});
