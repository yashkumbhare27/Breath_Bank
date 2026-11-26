import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Strict server-side allow-list validator to guarantee no PII/profile/photo leaks
const FORBIDDEN_KEYS = new Set([
  'name',
  'membername',
  'conditions',
  'agegroup',
  'chathistory',
  'photo',
  'imagedata',
  'image',
  'ledger',
  'profile',
  'household',
]);

function hasForbiddenFields(obj: unknown): boolean {
  if (!obj || typeof obj !== 'object') return false;
  if (Array.isArray(obj)) return obj.some(hasForbiddenFields);
  for (const [k, v] of Object.entries(obj)) {
    if (FORBIDDEN_KEYS.has(k.toLowerCase())) return true;
    if (hasForbiddenFields(v)) return true;
  }
  return false;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', aiConfigured: Boolean(getAiClient()) });
  });

  // Anonymized 48h outlook endpoint (Section 10.3 POST /ai/outlook)
  app.post('/api/ai/outlook', async (req, res) => {
    if (hasForbiddenFields(req.body)) {
      return res.status(400).json({
        type: 'https://breathbank.app/problems/privacy-violation',
        title: 'Forbidden personal field in anonymized outlook request',
        status: 400,
      });
    }

    const { cell, hourlySummary, band } = req.body ?? {};
    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        type: 'https://breathbank.app/problems/ai-unavailable',
        title: 'Cloud AI unavailable; use deterministic outlook',
        status: 503,
      });
    }

    try {
      const prompt = `Summarize this anonymized 48-hour urban air quality series for H3 cell ${String(cell ?? 'unknown')} (current band: ${String(band ?? 'hazy')}).
Hourly summary: ${JSON.stringify(hourlySummary ?? []).slice(0, 1500)}
Respond in 2 concise plain-language sentences highlighting the morning inversion peak and the cleanest outdoor window. Do not invent any new numbers not present in the summary.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are BreathBank urban air analyst. Never invent numbers. Be calm, factual, and non-alarmist. Not medical advice.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({
        summary: response.text ?? '',
        route: 'cloud-anonymized',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI outlook generation failed';
      res.status(502).json({
        type: 'https://breathbank.app/problems/upstream-ai',
        title: 'Cloud AI request failed',
        status: 502,
        detail: message,
      });
    }
  });

  // Anonymized Teller conversational endpoint (strictly no personal names, health profiles, or images)
  app.post('/api/ai/teller', async (req, res) => {
    if (hasForbiddenFields(req.body)) {
      return res.status(400).json({
        type: 'https://breathbank.app/problems/privacy-violation',
        title: 'Forbidden personal field in Teller request',
        status: 400,
      });
    }

    const { question, language, explanationMode, anonymizedContext } = req.body ?? {};
    if (!question || typeof question !== 'string') {
      return res.status(400).json({
        type: 'https://breathbank.app/problems/invalid-input',
        title: 'Question is required',
        status: 400,
      });
    }

    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        type: 'https://breathbank.app/problems/ai-unavailable',
        title: 'Cloud Gemini key not configured; use on-device/rules engine',
        status: 503,
      });
    }

    const langInstruction =
      language === 'hi'
        ? 'Reply in natural, warm Hindi (Devanagari script).'
        : language === 'mr'
          ? 'Reply in natural, warm Marathi (Devanagari script).'
          : 'Reply in clear, plain English.';

    const modeInstruction =
      explanationMode === 'grandparent'
        ? 'Use short sentences, warm respectful tone, easy to read aloud.'
        : explanationMode === 'child_story'
          ? 'Explain gently like a short friendly story with a character called Breeze the Sparrow.'
          : explanationMode === 'formal_brief'
            ? 'Use formal, structured civic language suitable for a housing society or school notice.'
            : 'Use clear, supportive everyday language.';

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Anonymized Air & Budget Context (already computed by client engine):
${JSON.stringify(anonymizedContext ?? {}).slice(0, 2400)}

User question: ${question}`,
        config: {
          systemInstruction: `You are the BreathBank Teller, a calm, privacy-first urban air quality assistant.
Rules:
1. NEVER invent numbers. Only cite numbers present in the provided Anonymized Air & Budget Context (such as allowanceUg, usedUg, savedUg, balanceUg, pm25, usAqi, cleanestWindow, peakWindow).
2. NEVER give medical diagnoses or medication advice. If user mentions severe symptoms (wheezing, chest pain, trouble breathing), advise contacting a doctor or local emergency services immediately.
3. Keep replies concise (2-4 short paragraphs max).
4. ${langInstruction}
5. ${modeInstruction}`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({
        text: response.text ?? '',
        route: 'cloud-anonymized',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Teller AI request failed';
      res.status(502).json({
        type: 'https://breathbank.app/problems/upstream-ai',
        title: 'Cloud Teller request failed',
        status: 502,
        detail: message,
      });
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BreathBank server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
