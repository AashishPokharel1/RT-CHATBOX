require("dotenv").config();

const { test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { io } = require("../../client/node_modules/socket.io-client");

const User = require("../Models/userModel");
const Chat = require("../Models/chatModel");

const DB = "mongodb://127.0.0.1:27017/rt_chatbox_security_test";
const SOCKET_URL = "http://127.0.0.1:3000";
const API = "http://127.0.0.1:5001/api/messages";

const sockets = [];

function makeToken(user) {
  return jwt.sign({ _id: String(user._id) }, process.env.JWT_SECRET_KEY, {
    algorithm: "HS256",
    expiresIn: "5m",
  });
}

function connect(user) {
  return new Promise((resolve, reject) => {
    const socket = io(SOCKET_URL, {
      auth: { token: makeToken(user) },
      reconnection: false,
      timeout: 3000,
    });

    sockets.push(socket);

    const timer = setTimeout(() => {
      reject(new Error("Socket connection timeout"));
      socket.disconnect();
    }, 5000);

    socket.on("connect", () => {
      socket.emit("addNewUser");
    });

    socket.on("getOnlineUsers", (users) => {
      if (Array.isArray(users) && users.some((u) => u.socketId === socket.id)) {
        clearTimeout(timer);
        resolve(socket);
      }
    });

    socket.on("connect_error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

test("Repeated message ID is delivered only once", async () => {
  assert.equal(process.env.ATLAS_URI, DB, "Wrong database. Test cancelled.");

  assert.ok(process.env.JWT_SECRET_KEY);

  await mongoose.connect(DB);

  try {
    const alice = await User.findOne({
      email: "test-alice@example.invalid",
    });

    const bob = await User.findOne({
      email: "test-bob@example.invalid",
    });

    assert.ok(alice && bob, "Test accounts missing");

    const chat = await Chat.findOne({
      members: {
        $all: [String(alice._id), String(bob._id)],
        $size: 2,
      },
    });

    assert.ok(chat, "Test conversation missing");

    const bobSocket = await connect(bob);
    const aliceSocket = await connect(alice);

    let deliveries = 0;
    let replayRejected = false;

    bobSocket.on("getMessage", () => {
      deliveries++;
    });

    aliceSocket.on("messageError", (error) => {
      if (error?.message === "Message already processed") {
        replayRejected = true;
      }
    });

    const response = await fetch(API, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${makeToken(alice)}`,
      },
      body: JSON.stringify({
        chatId: String(chat._id),
        text: `Automated replay test ${Date.now()}`,
      }),
      signal: AbortSignal.timeout(5000),
    });

    assert.equal(response.status, 201);

    const message = await response.json();
    assert.ok(message._id);

    // Attempt delivery twice using the same message ID.
    aliceSocket.emit("sendMessage", {
      messageId: String(message._id),
    });

    aliceSocket.emit("sendMessage", {
      messageId: String(message._id),
    });

    await new Promise((resolve) => setTimeout(resolve, 2000));

    assert.equal(deliveries, 1, "Duplicate message delivered");
    assert.equal(replayRejected, true, "Replay was not rejected");
  } finally {
    sockets.forEach((socket) => socket.disconnect());
    await mongoose.disconnect();
  }
});
