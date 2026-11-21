
const express = require("express");

const {
  createMessage,
  getMessages,
} = require("../Controllers/messageController");

const requireAuth = require("../middleware/requireAuth");

const router = express.Router();

// Require authentication for all message routes
router.use(requireAuth);

router.post("/", createMessage);
router.get("/:chatId", getMessages);

module.exports = router;
