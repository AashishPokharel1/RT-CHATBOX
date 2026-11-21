const express = require("express");
const {
  registerUser,
  loginUser,
  findUser,
  getUsers,
  verifyEmail,
} = require("../Controllers/userController");

const router = express.Router();

const requireAuth = require("../middleware/requireAuth");

router.post("/register", registerUser);
router.post("/login", loginUser);
router.get("/find/:userId", requireAuth, findUser);
router.get("/", requireAuth, getUsers);
router.post("/verify-email", verifyEmail);

module.exports = router;
