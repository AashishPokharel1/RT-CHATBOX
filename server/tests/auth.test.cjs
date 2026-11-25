require("dotenv").config();

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const User = require("../Models/userModel");

const DB = "mongodb://127.0.0.1:27017/rt_chatbox_security_test";
const API = "http://127.0.0.1:5001/api/users";

let aliceId;

before(async () => {
  assert.equal(
    process.env.ATLAS_URI,
    DB,
    "Tests must use the local test database",
  );

  assert.ok(process.env.JWT_SECRET_KEY);

  await mongoose.connect(DB);

  const alice = await User.findOne({
    email: "test-alice@example.invalid",
  });

  assert.ok(alice, "Alice test account must exist");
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

async function request(token) {
  return fetch(API, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.timeout(5000),
  });
}

test("Valid account is authorized", async () => {
  const response = await request(makeToken(aliceId));
  assert.equal(response.status, 200);
});

test("Missing JWT is rejected", async () => {
  const response = await request();
  assert.equal(response.status, 401);
});

test("Nonexistent account is rejected", async () => {
  const fakeId = String(new mongoose.Types.ObjectId());
  const response = await request(makeToken(fakeId));
  assert.equal(response.status, 401);
});

test("Expired JWT is rejected", async () => {
  const token = makeToken(aliceId, { expiresIn: -10 });
  const response = await request(token);
  assert.equal(response.status, 401);
});

test("Unsupported JWT algorithm is rejected", async () => {
  const token = makeToken(aliceId, {
    algorithm: "HS384",
  });

  const response = await request(token);
  assert.equal(response.status, 401);
});

test("Invalid JWT is rejected", async () => {
  const response = await request("invalid.jwt.token");
  assert.equal(response.status, 401);
});
