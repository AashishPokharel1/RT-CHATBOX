require("dotenv").config();

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { io } = require("../../client/node_modules/socket.io-client");

const User = require("../Models/userModel");

const DB = "mongodb://127.0.0.1:27017/rt_chatbox_security_test";

let aliceId;

before(async () => {
  assert.equal(process.env.ATLAS_URI, DB);
  assert.ok(process.env.JWT_SECRET_KEY);

  await mongoose.connect(DB);

  const alice = await User.findOne({
    email: "test-alice@example.invalid",
  });

  assert.ok(alice, "Alice test account missing");
  aliceId = String(alice._id);
});

after(async () => {
  await mongoose.disconnect();
});

function makeToken(id, options = {}) {
  return jwt.sign({ _id: id }, process.env.JWT_SECRET_KEY, {
    algorithm: "HS256",
    expiresIn: "5m",
    ...options,
  });
}

function testConnection(token) {
  return new Promise((resolve, reject) => {
    const socket = io("http://127.0.0.1:3000", {
      auth: token ? { token } : {},
      reconnection: false,
      timeout: 3000,
    });

    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error("Socket connection timed out"));
    }, 5000);

    socket.once("connect", () => {
      clearTimeout(timer);
      socket.disconnect();
      resolve(true);
    });

    socket.once("connect_error", () => {
      clearTimeout(timer);
      socket.disconnect();
      resolve(false);
    });
  });
}

test("Valid Alice JWT connects", async () => {
  assert.equal(await testConnection(makeToken(aliceId)), true);
});

test("Missing JWT is rejected", async () => {
  assert.equal(await testConnection(null), false);
});

test("Nonexistent account is rejected", async () => {
  const fakeId = String(new mongoose.Types.ObjectId());

  assert.equal(await testConnection(makeToken(fakeId)), false);
});

test("Expired JWT is rejected", async () => {
  assert.equal(
    await testConnection(makeToken(aliceId, { expiresIn: -10 })),
    false,
  );
});

test("Unsupported JWT algorithm is rejected", async () => {
  assert.equal(
    await testConnection(makeToken(aliceId, { algorithm: "HS384" })),
    false,
  );
});

test("Invalid JWT is rejected", async () => {
  assert.equal(await testConnection("invalid.jwt.token"), false);
});
