export interface OnDeviceAiCapabilities {
  available: boolean;
  multimodalAvailable: boolean;
  provider: 'chrome-prompt-api' | 'none';
  statusLabel: string;
}

interface ChromeLanguageModelSession {
  prompt: (input: unknown, opts?: { signal?: AbortSignal }) => Promise<string>;
  promptStreaming?: (input: string, opts?: { signal?: AbortSignal }) => AsyncIterable<string>;
  destroy?: () => void;
}

interface GlobalWithAi {
  LanguageModel?: {
    availability?: (opts?: unknown) => Promise<string>;
    create?: (opts?: {
      systemPrompt?: string;
      initialPrompts?: { role: string; content: string }[];
      expectedInputs?: { type: string }[];
    }) => Promise<ChromeLanguageModelSession>;
  };
  ai?: {
    languageModel?: {
      capabilities?: () => Promise<{ available: string }>;
      create?: (opts?: { systemPrompt?: string }) => Promise<ChromeLanguageModelSession>;
    };
  };
}

export async function detectOnDeviceAi(): Promise<OnDeviceAiCapabilities> {
  if (typeof window === 'undefined') {
    return { available: false, multimodalAvailable: false, provider: 'none', statusLabel: 'Unavailable (SSR)' };
  }
  const g = window as unknown as GlobalWithAi;

  try {
    if (g.LanguageModel?.availability) {
      const avail = await g.LanguageModel.availability();
      let multimodal = false;
      try {
        const imgAvail = await g.LanguageModel.availability({ expectedInputs: [{ type: 'image' }] });
        multimodal = imgAvail === 'available' || imgAvail === 'readily';
      } catch {
        multimodal = false;
      }
      if (avail === 'available' || avail === 'readily' || avail === 'after-download') {
        return {
          available: avail === 'available' || avail === 'readily',
          multimodalAvailable: multimodal,
          provider: 'chrome-prompt-api',
          statusLabel:
            avail === 'after-download'
              ? 'Chrome AI model ready to download'
              : 'Chrome built-in AI ready (on-device)',
        };
      }
    }
    if (g.ai?.languageModel?.capabilities) {
      const cap = await g.ai.languageModel.capabilities();
      if (cap.available === 'readily' || cap.available === 'after-download') {
        return {
          available: cap.available === 'readily',
          multimodalAvailable: false,
          provider: 'chrome-prompt-api',
          statusLabel: 'Chrome built-in AI ready (on-device)',
        };
      }
    }
  } catch {
    // ignore feature detection failure
  }

  return {
    available: false,
    multimodalAvailable: false,
    provider: 'none',
    statusLabel: 'Reduced mode (local rules engine)',
  };
}

export async function runOnDevicePrompt(
  systemPrompt: string,
  userPrompt: string,
  signal?: AbortSignal
): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const g = window as unknown as GlobalWithAi;
  try {
    if (g.LanguageModel?.create) {
      const session = await g.LanguageModel.create({ systemPrompt });
      try {
        return await session.prompt(userPrompt, signal ? { signal } : undefined);
      } finally {
        session.destroy?.();
      }
    }
    if (g.ai?.languageModel?.create) {
      const session = await g.ai.languageModel.create({ systemPrompt });
      try {
        return await session.prompt(userPrompt, signal ? { signal } : undefined);
      } finally {
        session.destroy?.();
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function runOnDeviceImagePrompt(
  imageBlob: Blob,
  promptText: string,
  signal?: AbortSignal
): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const g = window as unknown as GlobalWithAi;
  try {
    if (g.LanguageModel?.create && g.LanguageModel?.availability) {
      const avail = await g.LanguageModel.availability({ expectedInputs: [{ type: 'image' }] });
      if (avail !== 'available' && avail !== 'readily') return null;

      const session = await g.LanguageModel.create({
        expectedInputs: [{ type: 'image' }, { type: 'text' }],
      });
      try {
        return await session.prompt(
          [
            {
              role: 'user',
              content: [
                { type: 'text', value: promptText },
                { type: 'image', value: imageBlob },
              ],
            },
          ],
          signal ? { signal } : undefined
        );
      } finally {
        session.destroy?.();
      }
    }
  } catch {
    return null;
  }
  return null;
}
