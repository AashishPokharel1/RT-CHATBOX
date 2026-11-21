const crypto = require("node:crypto");

function getEncryptionKey() {
  const hexKey = process.env.MESSAGE_ENCRYPTION_KEY;

  if (!hexKey || !/^[0-9a-fA-F]{64}$/.test(hexKey)) {
    throw new Error("Invalid message encryption key");
  }

  return Buffer.from(hexKey, "hex");
}

function encryptMessage(plaintext) {
  if (typeof plaintext !== "string" || !plaintext.length) {
    throw new Error("Invalid message");
  }

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return [
    "gcm",
    "v1",
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(":");
}

function decryptMessage(payload) {
  const parts = payload?.split(":");

  if (parts?.length !== 5 || parts[0] !== "gcm" || parts[1] !== "v1") {
    throw new Error("Unsupported encrypted message");
  }

  const iv = Buffer.from(parts[2], "base64url");
  const tag = Buffer.from(parts[3], "base64url");
  const ciphertext = Buffer.from(parts[4], "base64url");

  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error("Invalid encrypted message");
  }

  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    iv,
  );

  decipher.setAuthTag(tag);

  const plaintext = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return plaintext.toString("utf8");
}

module.exports = {
  encryptMessage,
  decryptMessage,
};
