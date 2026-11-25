const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const { encryptMessage, decryptMessage } = require("../utils/messageCrypto");

// Use a temporary test key, never the real encryption key.
const originalKey = process.env.MESSAGE_ENCRYPTION_KEY;

before(() => {
  process.env.MESSAGE_ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");
});

after(() => {
  if (originalKey === undefined) {
    delete process.env.MESSAGE_ENCRYPTION_KEY;
  } else {
    process.env.MESSAGE_ENCRYPTION_KEY = originalKey;
  }
});

test("Encrypt and decrypt a message", () => {
  const plaintext = "Hello Bob!";

  const encrypted = encryptMessage(plaintext);
  const decrypted = decryptMessage(encrypted);

  assert.equal(decrypted, plaintext);
  assert.notEqual(encrypted, plaintext);
});

test("Identical messages produce different ciphertexts", () => {
  const first = encryptMessage("Same message");
  const second = encryptMessage("Same message");

  assert.notEqual(first, second);
});

test("Unicode messages decrypt correctly", () => {
  const plaintext = "Hello 👋 नमस्ते नेपाल";

  assert.equal(decryptMessage(encryptMessage(plaintext)), plaintext);
});

test("Tampered authentication tag is rejected", () => {
  const parts = encryptMessage("Secret message").split(":");

  parts[3] = (parts[3][0] === "A" ? "B" : "A") + parts[3].slice(1);

  assert.throws(() => decryptMessage(parts.join(":")));
});

test("Tampered ciphertext is rejected", () => {
  const parts = encryptMessage("Secret message").split(":");

  parts[4] = (parts[4][0] === "A" ? "B" : "A") + parts[4].slice(1);

  assert.throws(() => decryptMessage(parts.join(":")));
});

test("Decryption with the wrong key fails", () => {
  const encrypted = encryptMessage("Confidential");
  const testKey = process.env.MESSAGE_ENCRYPTION_KEY;

  try {
    process.env.MESSAGE_ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");

    assert.throws(() => decryptMessage(encrypted));
  } finally {
    process.env.MESSAGE_ENCRYPTION_KEY = testKey;
  }
});

test("Invalid plaintext is rejected", () => {
  assert.throws(() => encryptMessage(""));
  assert.throws(() => encryptMessage(null));
  assert.throws(() => encryptMessage(123));
});

test("Invalid encrypted message format is rejected", () => {
  assert.throws(() => decryptMessage("invalid"));
  assert.throws(() => decryptMessage("gcm:v2:a:b:c"));
  assert.throws(() => decryptMessage(""));
});

test("Invalid encryption key is rejected", () => {
  const testKey = process.env.MESSAGE_ENCRYPTION_KEY;

  try {
    process.env.MESSAGE_ENCRYPTION_KEY = "invalid-key";

    assert.throws(() => encryptMessage("Test"));
  } finally {
    process.env.MESSAGE_ENCRYPTION_KEY = testKey;
  }
});
