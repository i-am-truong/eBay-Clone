const crypto = require("crypto");

/**
 * Encryption Utility for End-to-End Message Encryption
 * Uses AES-256-GCM for authenticated encryption
 */

class EncryptionService {
  constructor() {
    this.algorithm = "aes-256-gcm";
    this.keyLength = 32; // 256 bits
    this.ivLength = 16; // 128 bits
    this.saltLength = 64;
    this.tagLength = 16;
  }

  /**
   * Generate a random encryption key
   * @returns {string} Base64 encoded key
   */
  generateKey() {
    return crypto.randomBytes(this.keyLength).toString("base64");
  }

  /**
   * Derive a key from a password using PBKDF2
   * @param {string} password - Password to derive from
   * @param {string} salt - Salt (optional, will generate if not provided)
   * @returns {Object} { key, salt }
   */
  deriveKey(password, salt = null) {
    const actualSalt = salt
      ? Buffer.from(salt, "base64")
      : crypto.randomBytes(this.saltLength);

    const key = crypto.pbkdf2Sync(
      password,
      actualSalt,
      100000, // iterations
      this.keyLength,
      "sha512"
    );

    return {
      key: key.toString("base64"),
      salt: actualSalt.toString("base64"),
    };
  }

  /**
   * Encrypt data using AES-256-GCM
   * @param {string} plaintext - Data to encrypt
   * @param {string} keyBase64 - Base64 encoded key
   * @returns {Object} { ciphertext, iv, tag }
   */
  encrypt(plaintext, keyBase64) {
    try {
      const key = Buffer.from(keyBase64, "base64");
      const iv = crypto.randomBytes(this.ivLength);

      const cipher = crypto.createCipheriv(this.algorithm, key, iv);

      let ciphertext = cipher.update(plaintext, "utf8", "base64");
      ciphertext += cipher.final("base64");

      const tag = cipher.getAuthTag();

      return {
        ciphertext,
        iv: iv.toString("base64"),
        tag: tag.toString("base64"),
      };
    } catch (error) {
      throw new Error(`Encryption failed: ${error.message}`);
    }
  }

  /**
   * Decrypt data using AES-256-GCM
   * @param {string} ciphertext - Encrypted data
   * @param {string} ivBase64 - Base64 encoded IV
   * @param {string} tagBase64 - Base64 encoded auth tag
   * @param {string} keyBase64 - Base64 encoded key
   * @returns {string} Decrypted plaintext
   */
  decrypt(ciphertext, ivBase64, tagBase64, keyBase64) {
    try {
      const key = Buffer.from(keyBase64, "base64");
      const iv = Buffer.from(ivBase64, "base64");
      const tag = Buffer.from(tagBase64, "base64");

      const decipher = crypto.createDecipheriv(this.algorithm, key, iv);
      decipher.setAuthTag(tag);

      let plaintext = decipher.update(ciphertext, "base64", "utf8");
      plaintext += decipher.final("utf8");

      return plaintext;
    } catch (error) {
      throw new Error(`Decryption failed: ${error.message}`);
    }
  }

  /**
   * Generate a conversation encryption key
   * @param {string} conversationId - ID of the conversation
   * @returns {string} Base64 encoded key
   */
  generateConversationKey(conversationId) {
    // In production, you might want to derive this from participant keys
    // For simplicity, we'll generate a random key
    return this.generateKey();
  }

  /**
   * Hash data using SHA-256
   * @param {string} data - Data to hash
   * @returns {string} Hex encoded hash
   */
  hash(data) {
    return crypto.createHash("sha256").update(data).digest("hex");
  }

  /**
   * Generate HMAC for message integrity verification
   * @param {string} message - Message to sign
   * @param {string} keyBase64 - Base64 encoded key
   * @returns {string} Base64 encoded HMAC
   */
  generateHMAC(message, keyBase64) {
    const key = Buffer.from(keyBase64, "base64");
    return crypto.createHmac("sha256", key).update(message).digest("base64");
  }

  /**
   * Verify HMAC
   * @param {string} message - Message to verify
   * @param {string} hmacBase64 - Base64 encoded HMAC to verify
   * @param {string} keyBase64 - Base64 encoded key
   * @returns {boolean} True if HMAC is valid
   */
  verifyHMAC(message, hmacBase64, keyBase64) {
    try {
      const expectedHmac = this.generateHMAC(message, keyBase64);
      return crypto.timingSafeEqual(
        Buffer.from(hmacBase64, "base64"),
        Buffer.from(expectedHmac, "base64")
      );
    } catch (error) {
      return false;
    }
  }
}

// Singleton instance
const encryptionService = new EncryptionService();

module.exports = encryptionService;
