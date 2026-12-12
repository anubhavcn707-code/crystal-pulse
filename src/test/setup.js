import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

function createMemoryStorage() {
  let store = {};
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
    },
    setItem(key, value) {
      store[String(key)] = String(value);
    },
    removeItem(key) {
      delete store[String(key)];
    },
    clear() {
      store = {};
    },
    key(index) {
      return Object.keys(store)[index] ?? null;
    },
    get length() {
      return Object.keys(store).length;
    }
  };
}

function ensureStorage(name) {
  const existing = globalThis[name];
  if (!existing || typeof existing.clear !== 'function') {
    const impl = createMemoryStorage();
    Object.defineProperty(globalThis, name, {
      value: impl,
      configurable: true,
      writable: true
    });
    if (typeof window !== 'undefined') {
      Object.defineProperty(window, name, {
        value: impl,
        configurable: true,
        writable: true
      });
    }
  }
}

ensureStorage('localStorage');
ensureStorage('sessionStorage');

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  vi.restoreAllMocks();
});
