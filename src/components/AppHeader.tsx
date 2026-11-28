'use client';

import { Header } from '@/components/Header';
import { useGenerationStatus } from '@/hooks/useGenerationStatus';
import { useProviderStatus } from '@/hooks/useProviderStatus';
import { useVlmConfig } from '@/hooks/useVlmConfig';
import type { SessionSummary } from '@/types/auth';

interface AppHeaderProps {
  session: SessionSummary | null;
}

/**
 * Renders `Header` once for every page in the `(with-layout)` group (mounted
 * by that group's `layout.tsx`). Wires up the AI engine config/status hooks
 * itself, and reads `isProcessing`/`isAnyModeProcessing` from
 * `GenerationStatusContext` instead of taking them as props - the page that
 * actually runs the generator pipeline (`GeoGeneratorClient`) reports its
 * processing state into that context so it reaches `Header` without prop
 * drilling. Pages with no pipeline (e.g. admin users) leave it at the
 * context's default `false`.
 */
export function AppHeader({ session }: Readonly<AppHeaderProps>) {
  const { config, handleConfigChange } = useVlmConfig();
  const { availableProviders } = useProviderStatus(config, handleConfigChange);
  const { isProcessing, isAnyModeProcessing } = useGenerationStatus();

  return (
    <Header
      config={config}
      onConfigChange={handleConfigChange}
      isProcessing={isProcessing}
      isAnyModeProcessing={isAnyModeProcessing}
      availableProviders={availableProviders}
      session={session}
    />
  );
}
