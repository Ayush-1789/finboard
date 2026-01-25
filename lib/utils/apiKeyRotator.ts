/**
 * API Key Rotator
 * Manages multiple API keys and rotates through them on rate limit errors
 */

interface KeyRotatorState {
  keys: string[];
  currentIndex: number;
  failedKeys: Set<string>;
  lastRotation: number;
}

class ApiKeyRotator {
  private rotators: Map<string, KeyRotatorState> = new Map();
  private readonly RESET_FAILED_KEYS_AFTER = 5 * 60 * 1000; // 5 minutes

  /**
   * Initialize rotator with keys from environment variables
   */
  private initializeRotator(prefix: string): KeyRotatorState {
    const keys: string[] = [];

    // Try numbered keys first (KEY_1, KEY_2, KEY_3, etc.)
    for (let i = 1; i <= 10; i++) {
      const key = process.env[`${prefix}_${i}`];
      if (key && key.trim()) {
        keys.push(key.trim());
      }
    }

    // Fallback to single key without number
    if (keys.length === 0) {
      const singleKey = process.env[prefix];
      if (singleKey && singleKey.trim()) {
        keys.push(singleKey.trim());
      }
    }

    return {
      keys,
      currentIndex: 0,
      failedKeys: new Set(),
      lastRotation: Date.now(),
    };
  }

  /**
   * Get the current API key for a service
   */
  getKey(service: 'ALPHA_VANTAGE_API_KEY' | 'INDIANAPI_STOCK_API_KEY'): string | null {
    if (!this.rotators.has(service)) {
      this.rotators.set(service, this.initializeRotator(service));
    }

    const rotator = this.rotators.get(service)!;

    // Reset failed keys after timeout
    if (Date.now() - rotator.lastRotation > this.RESET_FAILED_KEYS_AFTER) {
      rotator.failedKeys.clear();
      rotator.lastRotation = Date.now();
    }

    if (rotator.keys.length === 0) {
      return null;
    }

    // Find next available key that hasn't failed
    let attempts = 0;
    while (attempts < rotator.keys.length) {
      const key = rotator.keys[rotator.currentIndex];

      if (!rotator.failedKeys.has(key)) {
        return key;
      }

      // Move to next key
      rotator.currentIndex = (rotator.currentIndex + 1) % rotator.keys.length;
      attempts++;
    }

    // All keys have failed, reset and return first key
    console.warn(`[ApiKeyRotator] All keys for ${service} have failed, resetting...`);
    rotator.failedKeys.clear();
    rotator.currentIndex = 0;
    return rotator.keys[0];
  }

  /**
   * Mark current key as failed and rotate to next
   */
  rotateKey(
    service: 'ALPHA_VANTAGE_API_KEY' | 'INDIANAPI_STOCK_API_KEY',
    reason?: string
  ): string | null {
    if (!this.rotators.has(service)) {
      this.rotators.set(service, this.initializeRotator(service));
    }

    const rotator = this.rotators.get(service)!;

    if (rotator.keys.length === 0) {
      return null;
    }

    // Mark current key as failed
    const failedKey = rotator.keys[rotator.currentIndex];
    rotator.failedKeys.add(failedKey);
    rotator.lastRotation = Date.now();

    console.log(`[ApiKeyRotator] Rotating ${service} key (reason: ${reason || 'unknown'})`);
    console.log(`[ApiKeyRotator] Failed keys: ${rotator.failedKeys.size}/${rotator.keys.length}`);

    // Move to next key
    rotator.currentIndex = (rotator.currentIndex + 1) % rotator.keys.length;

    return this.getKey(service);
  }

  /**
   * Get total number of keys for a service
   */
  getKeyCount(service: 'ALPHA_VANTAGE_API_KEY' | 'INDIANAPI_STOCK_API_KEY'): number {
    if (!this.rotators.has(service)) {
      this.rotators.set(service, this.initializeRotator(service));
    }
    return this.rotators.get(service)!.keys.length;
  }

  /**
   * Get number of available (non-failed) keys
   */
  getAvailableKeyCount(service: 'ALPHA_VANTAGE_API_KEY' | 'INDIANAPI_STOCK_API_KEY'): number {
    if (!this.rotators.has(service)) {
      this.rotators.set(service, this.initializeRotator(service));
    }
    const rotator = this.rotators.get(service)!;
    return rotator.keys.length - rotator.failedKeys.size;
  }

  /**
   * Reset all failed keys for a service
   */
  resetFailedKeys(service: 'ALPHA_VANTAGE_API_KEY' | 'INDIANAPI_STOCK_API_KEY'): void {
    if (!this.rotators.has(service)) {
      return;
    }
    const rotator = this.rotators.get(service)!;
    rotator.failedKeys.clear();
    rotator.lastRotation = Date.now();
    console.log(`[ApiKeyRotator] Reset failed keys for ${service}`);
  }
}

// Singleton instance
export const apiKeyRotator = new ApiKeyRotator();
