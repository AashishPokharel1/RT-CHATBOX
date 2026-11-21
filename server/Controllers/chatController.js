const mongoose = require("mongoose");
const userModel = require("../Models/userModel");

const chatModel = require("../Models/chatModel");

//createChat
//getUserChats
//findChat


const createChat = async (req, res) => {
  const firstId = String(req.userId);
  const { secondId } = req.body;

  // Validate recipient
  if (
    typeof secondId !== "string" ||
    !mongoose.isValidObjectId(secondId)
  ) {
    return res.status(400).json({
      message: "Invalid recipient ID",
    });
  }

  // Prevent conversations with yourself
  if (firstId === secondId) {
    return res.status(400).json({
      message: "Cannot create a chat with yourself",
    });
  }

  try {
    // Verify both users exist
    const users = await userModel.countDocuments({
      _id: { $in: [firstId, secondId] },
    });

    if (users !== 2) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    // Check for an existing conversation
    const existingChat = await chatModel.findOne({
      members: {
        $all: [firstId, secondId],
        $size: 2,
      },
    });

    if (existingChat) {
      return res.status(200).json(existingChat);
    }

    // Use the authenticated user's identity
    const newChat = new chatModel({
      members: [firstId, secondId],
      lastMessage: "",
      lastSenderId: "",
    });

    const savedChat = await newChat.save();

    return res.status(201).json(savedChat);
  } catch (error) {
    console.error("Chat creation failed");

    return res.status(500).json({
      message: "Unable to create chat",
    });
  }
};



const findUserChats = async (req, res) => {
  const userId = req.params.userId;

  // Check whether the logged-in user owns this request
  if (String(req.userId) !== userId) {
    return res.status(403).json({
      message: "Access denied",
    });
  }

  try {
    const chats = await chatModel.find({
      members: { $in: [userId] },
    });

    return res.status(200).json(chats);
  } catch (error) {
    return res.status(500).json({
      message: "Unable to fetch chats",
    });
  }
};



const findChat = async (req, res) => {
  const { firstId, secondId } = req.params;
  const authenticatedUserId = String(req.userId);

  // Validate both user IDs
  if (
    !mongoose.isValidObjectId(firstId) ||
    !mongoose.isValidObjectId(secondId)
  ) {
    return res.status(400).json({
      message: "Invalid user ID",
    });
  }

  // The logged-in user must be a participant
  if (
    authenticatedUserId !== firstId &&
    authenticatedUserId !== secondId
  ) {
    return res.status(403).json({
      message: "Access denied",
    });
  }

  try {
    const chat = await chatModel.findOne({
      members: {
        $all: [firstId, secondId],
        $size: 2,
      },
    });

    if (!chat) {
      return res.status(404).json({
        message: "Chat not found",
      });
    }

    return res.status(200).json(chat);
  } catch (error) {
    return res.status(500).json({
      message: "Unable to find chat",
    });
  }
};


module.exports = { createChat, findUserChats, findChat };
