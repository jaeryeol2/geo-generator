'use client';

import { internalApiFetch } from '@/lib/http/api-fetch';
import { VLMProviderConfig, VLMProviderId } from '@/types/product';
import { useEffect, useMemo, useSyncExternalStore } from 'react';

const STORAGE_PROVIDERS_KEY = 'geo_generator_available_providers';
const PROVIDERS_CHANGE_EVENT = 'vlm-providers-change';
const DEFAULT_AVAILABLE_PROVIDERS: Record<VLMProviderId, boolean> = {
  gemini: true,
  openai: false,
  claude: false,
  ollama: true,
};
const DEFAULT_PROVIDERS_STR = JSON.stringify(DEFAULT_AVAILABLE_PROVIDERS);

const sanitizeProviders = (raw: unknown): Record<VLMProviderId, boolean> => {
  if (!raw || typeof raw !== 'object') return DEFAULT_AVAILABLE_PROVIDERS;
  const parsed = raw as Record<string, unknown>;
  return {
    gemini: Boolean(parsed.gemini),
    openai: Boolean(parsed.openai),
    claude: Boolean(parsed.claude),
    ollama: Boolean(parsed.ollama),
  };
};

const subscribe = (callback: () => void) => {
  window.addEventListener('storage', callback);
  window.addEventListener(PROVIDERS_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(PROVIDERS_CHANGE_EVENT, callback);
  };
};

const getSnapshot = (): string => {
  try {
    return localStorage.getItem(STORAGE_PROVIDERS_KEY) || DEFAULT_PROVIDERS_STR;
  } catch {
    return DEFAULT_PROVIDERS_STR;
  }
};

const getServerSnapshot = (): string => {
  return DEFAULT_PROVIDERS_STR;
};

export const useProviderStatus = (
  config: VLMProviderConfig,
  onConfigChange: (newConfig: VLMProviderConfig) => void,
) => {
  // useSyncExternalStore keeps the server-rendered pass and the first client
  // pass identical (both use getServerSnapshot), so reading localStorage here
  // never causes a hydration mismatch - unlike a useState lazy initializer
  // that reads localStorage directly during render.
  const providersSnapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const availableProviders = useMemo<Record<VLMProviderId, boolean>>(() => {
    try {
      return sanitizeProviders(JSON.parse(providersSnapshot));
    } catch {
      return DEFAULT_AVAILABLE_PROVIDERS;
    }
  }, [providersSnapshot]);

  // Check server environment variables on mount & persist to cache
  useEffect(() => {
    internalApiFetch('/api/providers/status')
      .then((res) => res.json())
      .then((data) => {
        if (data && typeof data === 'object') {
          const updated = sanitizeProviders(data);
          try {
            localStorage.setItem(
              STORAGE_PROVIDERS_KEY,
              JSON.stringify(updated),
            );
            window.dispatchEvent(new Event(PROVIDERS_CHANGE_EVENT));
          } catch {
            // Ignore storage write errors
          }
        }
      })
      .catch(() => {
        // Fallback keep default
      });
  }, []);

  // Auto-switch engine if selected provider is unavailable
  useEffect(() => {
    if (!availableProviders[config.providerId]) {
      const firstAvailable = (
        ['gemini', 'openai', 'claude', 'ollama'] as VLMProviderId[]
      ).find((id) => availableProviders[id]);
      if (firstAvailable) {
        onConfigChange({ providerId: firstAvailable });
      }
    }
  }, [availableProviders, config.providerId, onConfigChange]);

  return { availableProviders };
};
