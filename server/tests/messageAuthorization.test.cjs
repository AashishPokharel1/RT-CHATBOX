require("dotenv").config();

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

const User = require("../Models/userModel");
const Chat = require("../Models/chatModel");

const DB = "mongodb://127.0.0.1:27017/rt_chatbox_security_test";
const API = "http://127.0.0.1:5001/api/messages";

let alice;
let bob;
let charlie;
let chatId;

before(async () => {
  assert.equal(process.env.ATLAS_URI, DB, "Wrong database. Test cancelled.");

  assert.ok(process.env.JWT_SECRET_KEY);

  await mongoose.connect(DB);

  [alice, bob, charlie] = await Promise.all(
    ["alice", "bob", "charlie"].map((name) =>
      User.findOne({
        email: `test-${name}@example.invalid`,
      }),
    ),
  );

  assert.ok(alice, "Alice test account missing");
  assert.ok(bob, "Bob test account missing");
  assert.ok(charlie, "Charlie test account missing");

  const chat = await Chat.findOne({
    members: {
      $all: [String(alice._id), String(bob._id)],
      $size: 2,
    },
  });

  assert.ok(chat, "Alice-Bob test chat missing");

  assert.ok(
    !chat.members.some((id) => String(id) === String(charlie._id)),
    "Charlie must not belong to the test chat",
  );

  chatId = String(chat._id);
});

after(async () => {
  await mongoose.disconnect();
});

function token(user) {
  return jwt.sign({ _id: String(user._id) }, process.env.JWT_SECRET_KEY, {
    algorithm: "HS256",
    expiresIn: "5m",
  });
}

async function request(method, path, user, body) {
  const headers = {};

  if (user) {
    headers.Authorization = `Bearer ${token(user)}`;
  }

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  return fetch(`${API}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(5000),
  });
}

test("Alice can read her messages", async () => {
  const res = await request("GET", `/${chatId}`, alice);
  assert.equal(res.status, 200);
});

test("Bob can read his messages", async () => {
  const res = await request("GET", `/${chatId}`, bob);
  assert.equal(res.status, 200);
});

test("Charlie cannot read private messages", async () => {
  const res = await request("GET", `/${chatId}`, charlie);
  assert.equal(res.status, 403);
});

test("Charlie cannot send messages to their chat", async () => {
  const res = await request("POST", "", charlie, {
    chatId,
    text: "Unauthorized message",
  });

  assert.equal(res.status, 403);
});

test("Charlie cannot impersonate Alice", async () => {
  const res = await request("POST", "", charlie, {
    chatId,
    senderId: String(alice._id),
    text: "Forged sender test",
  });

  assert.equal(res.status, 403);
});

test("Reading messages without JWT is rejected", async () => {
  const res = await request("GET", `/${chatId}`, null);
  assert.equal(res.status, 401);
});

test("Sending messages without JWT is rejected", async () => {
  const res = await request("POST", "", null, {
    chatId,
    text: "Unauthorized",
  });

  assert.equal(res.status, 401);
});

test("Invalid chat ID is rejected", async () => {
  const res = await request("GET", "/invalid-id", alice);
  assert.equal(res.status, 400);
});

test("Nonexistent chat returns 404", async () => {
  const nonexistentId = String(new mongoose.Types.ObjectId());

  const res = await request("GET", `/${nonexistentId}`, alice);

  assert.equal(res.status, 404);
});

test("Empty message is rejected", async () => {
  const res = await request("POST", "", alice, {
    chatId,
    text: "",
  });

  assert.equal(res.status, 400);
});
