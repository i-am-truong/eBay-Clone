/**
 * Browser-based Encryption Utility for End-to-End Message Encryption
 * Uses Web Crypto API with AES-GCM
 */

class EncryptionService {
  constructor() {
    this.algorithm = { name: "AES-GCM", length: 256 };
    this.keyLength = 32; // 256 bits
    this.ivLength = 12; // 96 bits (recommended for GCM)
  }

  /**
   * Generate a random encryption key
   * @returns {Promise<CryptoKey>} CryptoKey object
   */
  async generateKey() {
    return await window.crypto.subtle.generateKey(
      this.algorithm,
      true, // extractable
      ["encrypt", "decrypt"]
    );
  }

  /**
   * Export key to base64 string
   * @param {CryptoKey} key - CryptoKey to export
   * @returns {Promise<string>} Base64 encoded key
   */
  async exportKey(key) {
    const exported = await window.crypto.subtle.exportKey("raw", key);
    return this.arrayBufferToBase64(exported);
  }

  /**
   * Import key from base64 string
   * @param {string} keyBase64 - Base64 encoded key
   * @returns {Promise<CryptoKey>} CryptoKey object
   */
  async importKey(keyBase64) {
    const keyBuffer = this.base64ToArrayBuffer(keyBase64);
    return await window.crypto.subtle.importKey(
      "raw",
      keyBuffer,
      this.algorithm,
      true,
      ["encrypt", "decrypt"]
    );
  }

  /**
   * Derive a key from a password using PBKDF2
   * @param {string} password - Password to derive from
   * @param {string} saltBase64 - Base64 salt (optional)
   * @returns {Promise<Object>} { key, salt }
   */
  async deriveKey(password, saltBase64 = null) {
    const enc = new TextEncoder();
    const passwordBuffer = enc.encode(password);

    const saltBuffer = saltBase64
      ? this.base64ToArrayBuffer(saltBase64)
      : window.crypto.getRandomValues(new Uint8Array(64));

    // Import password as key material
    const keyMaterial = await window.crypto.subtle.importKey(
      "raw",
      passwordBuffer,
      "PBKDF2",
      false,
      ["deriveBits", "deriveKey"]
    );

    // Derive actual encryption key
    const key = await window.crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: saltBuffer,
        iterations: 100000,
        hash: "SHA-512",
      },
      keyMaterial,
      this.algorithm,
      true,
      ["encrypt", "decrypt"]
    );

    return {
      key,
      salt: this.arrayBufferToBase64(saltBuffer),
    };
  }

  /**
   * Encrypt data using AES-GCM
   * @param {string} plaintext - Data to encrypt
   * @param {CryptoKey|string} key - CryptoKey or base64 encoded key
   * @returns {Promise<Object>} { ciphertext, iv }
   */
  async encrypt(plaintext, key) {
    try {
      // Import key if it's a base64 string
      const cryptoKey =
        typeof key === "string" ? await this.importKey(key) : key;

      const iv = window.crypto.getRandomValues(new Uint8Array(this.ivLength));
      const enc = new TextEncoder();
      const plaintextBuffer = enc.encode(plaintext);

      const ciphertextBuffer = await window.crypto.subtle.encrypt(
        {
          name: "AES-GCM",
          iv: iv,
        },
        cryptoKey,
        plaintextBuffer
      );

      return {
        ciphertext: this.arrayBufferToBase64(ciphertextBuffer),
        iv: this.arrayBufferToBase64(iv),
      };
    } catch (error) {
      console.error("Encryption error:", error);
      throw new Error(`Encryption failed: ${error.message}`);
    }
  }

  /**
   * Decrypt data using AES-GCM
   * @param {string} ciphertextBase64 - Encrypted data
   * @param {string} ivBase64 - Base64 encoded IV
   * @param {CryptoKey|string} key - CryptoKey or base64 encoded key
   * @returns {Promise<string>} Decrypted plaintext
   */
  async decrypt(ciphertextBase64, ivBase64, key) {
    try {
      // Import key if it's a base64 string
      const cryptoKey =
        typeof key === "string" ? await this.importKey(key) : key;

      const ciphertext = this.base64ToArrayBuffer(ciphertextBase64);
      const iv = this.base64ToArrayBuffer(ivBase64);

      const plaintextBuffer = await window.crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: iv,
        },
        cryptoKey,
        ciphertext
      );

      const dec = new TextDecoder();
      return dec.decode(plaintextBuffer);
    } catch (error) {
      console.error("Decryption error:", error);
      throw new Error(`Decryption failed: ${error.message}`);
    }
  }

  /**
   * Generate a conversation encryption key and store it
   * @param {string} conversationId - ID of the conversation
   * @returns {Promise<string>} Base64 encoded key
   */
  async generateConversationKey(conversationId) {
    const key = await this.generateKey();
    const keyBase64 = await this.exportKey(key);

    // Store in sessionStorage (or localStorage for persistence)
    sessionStorage.setItem(`chat_key_${conversationId}`, keyBase64);

    return keyBase64;
  }

  /**
   * Get conversation key from storage
   * @param {string} conversationId - ID of the conversation
   * @returns {string|null} Base64 encoded key or null
   */
  getConversationKey(conversationId) {
    return sessionStorage.getItem(`chat_key_${conversationId}`);
  }

  /**
   * Set conversation key in storage
   * @param {string} conversationId - ID of the conversation
   * @param {string} keyBase64 - Base64 encoded key
   */
  setConversationKey(conversationId, keyBase64) {
    sessionStorage.setItem(`chat_key_${conversationId}`, keyBase64);
  }

  /**
   * Remove conversation key from storage
   * @param {string} conversationId - ID of the conversation
   */
  removeConversationKey(conversationId) {
    sessionStorage.removeItem(`chat_key_${conversationId}`);
  }

  /**
   * Hash data using SHA-256
   * @param {string} data - Data to hash
   * @returns {Promise<string>} Hex encoded hash
   */
  async hash(data) {
    const enc = new TextEncoder();
    const dataBuffer = enc.encode(data);
    const hashBuffer = await window.crypto.subtle.digest("SHA-256", dataBuffer);
    return this.arrayBufferToHex(hashBuffer);
  }

  // Utility methods
  arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary);
  }

  base64ToArrayBuffer(base64) {
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  arrayBufferToHex(buffer) {
    const bytes = new Uint8Array(buffer);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
}

// Singleton instance
const encryptionService = new EncryptionService();

export default encryptionService;
