'use client';

import { createContext, useContext } from 'react';
import type { Dispatch, SetStateAction } from 'react';

export interface GenerationStatusContextValue {
  isProcessing: boolean;
  isAnyModeProcessing: boolean;
  setIsProcessing: Dispatch<SetStateAction<boolean>>;
  setIsAnyModeProcessing: Dispatch<SetStateAction<boolean>>;
}

export const GenerationStatusContext =
  createContext<GenerationStatusContextValue | null>(null);

/**
 * Lets a page's own generation pipeline (e.g. `GeoGeneratorClient`) report its
 * processing state up to `Header`, which is now rendered once by the
 * `(with-layout)` group layout instead of by each page - avoids prop drilling
 * `isProcessing`/`isAnyModeProcessing` through the route tree.
 */
export const useGenerationStatus = (): GenerationStatusContextValue => {
  const ctx = useContext(GenerationStatusContext);
  if (!ctx) {
    throw new Error(
      'useGenerationStatus must be used within GenerationStatusProvider',
    );
  }
  return ctx;
};
