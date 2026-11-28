'use client';

import { GenerationStatusContext } from '@/hooks/useGenerationStatus';
import { useMemo, useState } from 'react';

export function GenerationStatusProvider({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [isAnyModeProcessing, setIsAnyModeProcessing] = useState(false);

  const value = useMemo(
    () => ({
      isProcessing,
      isAnyModeProcessing,
      setIsProcessing,
      setIsAnyModeProcessing,
    }),
    [isProcessing, isAnyModeProcessing],
  );

  return (
    <GenerationStatusContext.Provider value={value}>
      {children}
    </GenerationStatusContext.Provider>
  );
}
