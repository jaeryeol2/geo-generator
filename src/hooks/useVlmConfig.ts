'use client';

import { VLMProviderConfig } from '@/types/product';
import { useCallback, useMemo, useSyncExternalStore } from 'react';

const STORAGE_CONFIG_KEY = 'geo_generator_vlm_config';
const DEFAULT_CONFIG_STR = JSON.stringify({ providerId: 'gemini' });
const VALID_PROVIDER_IDS: ReadonlySet<VLMProviderConfig['providerId']> =
  new Set(['gemini', 'openai', 'claude', 'ollama']);

const sanitizeConfig = (raw: unknown): VLMProviderConfig => {
  if (
    raw &&
    typeof raw === 'object' &&
    VALID_PROVIDER_IDS.has((raw as VLMProviderConfig).providerId)
  ) {
    return raw as VLMProviderConfig;
  }
  return { providerId: 'gemini' };
};

const subscribe = (callback: () => void) => {
  window.addEventListener('storage', callback);
  window.addEventListener('vlm-config-change', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('vlm-config-change', callback);
  };
};

const getSnapshot = (): string => {
  try {
    return localStorage.getItem(STORAGE_CONFIG_KEY) || DEFAULT_CONFIG_STR;
  } catch {
    return DEFAULT_CONFIG_STR;
  }
};

const getServerSnapshot = (): string => {
  return DEFAULT_CONFIG_STR;
};

export const useVlmConfig = () => {
  const configSnapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const config = useMemo<VLMProviderConfig>(() => {
    try {
      return sanitizeConfig(JSON.parse(configSnapshot));
    } catch {
      return { providerId: 'gemini' };
    }
  }, [configSnapshot]);

  const handleConfigChange = useCallback((newConfig: VLMProviderConfig) => {
    try {
      localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(newConfig));
      window.dispatchEvent(new Event('vlm-config-change'));
    } catch {
      // Ignore storage write errors
    }
  }, []);

  return { config, handleConfigChange };
};
