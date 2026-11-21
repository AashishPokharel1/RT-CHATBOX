const mongoose = require("mongoose");
const { encryptMessage, decryptMessage } = require("../utils/messageCrypto");
const chatModel = require("../Models/chatModel");
const messageModel = require("../Models/messageModel");

//createMessage

const createMessage = async (req, res) => {
  const { chatId, text } = req.body;

  // Validate input
  if (
    !mongoose.isValidObjectId(chatId) ||
    typeof text !== "string" ||
    text.length === 0 ||
    text.length > 20000
  ) {
    return res.status(400).json({
      message: "Invalid message data",
    });
  }

  try {
    const chat = await chatModel.findById(chatId);

    if (!chat) {
      return res.status(404).json({
        message: "Chat not found",
      });
    }

    // Check conversation membership
    const isMember = chat.members.some(
      (id) => String(id) === String(req.userId),
    );

    if (!isMember) {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    // Use the verified JWT identity
    const encryptedText = encryptMessage(text);

    const message = new messageModel({
      chatId,
      senderId: req.userId,
      text: encryptedText,
    });

    const savedMessage = await message.save();

    chat.lastMessage = encryptedText;
    chat.lastSenderId = req.userId;
    await chat.save();

    return res.status(201).json({
      ...savedMessage.toObject(),
      text,
    });
  } catch (error) {
    console.error("Message creation failed");

    return res.status(500).json({
      message: "Unable to send message",
    });
  }
};

//getMessage

const getMessages = async (req, res) => {
  const { chatId } = req.params;

  if (!mongoose.isValidObjectId(chatId)) {
    return res.status(400).json({
      message: "Invalid chat ID",
    });
  }

  try {
    const chat = await chatModel.findById(chatId);

    if (!chat) {
      return res.status(404).json({
        message: "Chat not found",
      });
    }

    const isMember = chat.members.some(
      (memberId) => String(memberId) === String(req.userId),
    );

    if (!isMember) {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    const messages = await messageModel.find({ chatId }).sort({ createdAt: 1 });

    const decryptedMessages = messages.map((message) => {
      const data = message.toObject();

      // Older test messages use a different format.
      if (typeof data.text !== "string" || !data.text.startsWith("gcm:v1:")) {
        return {
          ...data,
          text: "[Legacy message unavailable]",
        };
      }

      try {
        return {
          ...data,
          text: decryptMessage(data.text),
        };
      } catch (error) {
        return {
          ...data,
          text: "[Message could not be decrypted]",
        };
      }
    });

    return res.status(200).json(decryptedMessages);
  } catch (error) {
    console.error("Failed to fetch messages");

    return res.status(500).json({
      message: "Unable to fetch messages",
    });
  }
};

module.exports = { createMessage, getMessages };
