import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const UPLOAD_DIR = path.resolve(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MIME_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4MB

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string; buffer: Buffer } | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  const mimeType = match[1];
  const base64 = match[2];
  if (!ALLOWED_IMAGE_MIME.has(mimeType)) return null;
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) return null;
  return { mimeType, base64, buffer };
}

function detectImageSignature(buffer: Buffer): string | null {
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'image/png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

const app = express();
app.use(express.json({ limit: '8mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Screenshot upload endpoint (stores binary outside Firestore so docs remain tiny)
app.post('/api/uploads', (req, res) => {
  try {
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
    const parsed = parseDataUrl(dataUrl);
    if (!parsed) {
      res.status(400).json({ error: 'Please upload a valid PNG, JPEG, or WebP screenshot under 4 MB.' });
      return;
    }
    const actualMime = detectImageSignature(parsed.buffer);
    if (!actualMime || !ALLOWED_IMAGE_MIME.has(actualMime)) {
      res.status(400).json({ error: 'Uploaded file contents do not match a valid PNG, JPEG, or WebP image.' });
      return;
    }
    const ext = MIME_TO_EXT[actualMime as keyof typeof MIME_TO_EXT];
    const id = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const targetPath = path.resolve(UPLOAD_DIR, id);
    if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }
    fs.writeFileSync(targetPath, parsed.buffer);
    res.json({ url: `/api/uploads/${id}`, mimeType: actualMime, sizeBytes: parsed.buffer.length });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Failed to save screenshot.' });
  }
});

// Serve uploaded screenshots safely
app.get('/api/uploads/:filename', (req, res) => {
  const filename = req.params.filename;
  if (!/^[0-9]+-[a-f0-9]+\.(png|jpg|webp)$/.test(filename)) {
    res.status(400).json({ error: 'Invalid file name.' });
    return;
  }
  const targetPath = path.resolve(UPLOAD_DIR, filename);
  if (!targetPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(targetPath)) {
    res.status(404).json({ error: 'Screenshot not found.' });
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(targetPath);
});

// Server-side AI-assisted message & screenshot analysis via Gemini Interactions API
app.post('/api/analyze', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI analysis is unavailable because GEMINI_API_KEY is not configured in Settings > Secrets.',
    });
    return;
  }

  const messageText = typeof req.body?.messageText === 'string' ? req.body.messageText.trim().slice(0, 6000) : '';
  const url = typeof req.body?.url === 'string' ? req.body.url.trim().slice(0, 1000) : '';
  const senderHandle = typeof req.body?.senderHandle === 'string' ? req.body.senderHandle.trim().slice(0, 300) : '';
  const category = typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 60) : '';
  const channel = typeof req.body?.channel === 'string' ? req.body.channel.trim().slice(0, 60) : '';
  const screenshotDataUrl =
    typeof req.body?.screenshotDataUrl === 'string' ? req.body.screenshotDataUrl : '';

  const parsedImage = screenshotDataUrl ? parseDataUrl(screenshotDataUrl) : null;

  if (!messageText && !url && !parsedImage) {
    res.status(400).json({ error: 'Provide message text, a suspicious link, or a screenshot to analyze.' });
    return;
  }

  const contextLines = [
    category ? `Reported category: ${category}` : '',
    channel ? `Channel: ${channel}` : '',
    senderHandle ? `Sender email/handle: ${senderHandle}` : '',
    url ? `Submitted URL: ${url}` : '',
    messageText ? `Message content:\n${messageText}` : 'No message text supplied; inspect attached screenshot carefully.',
  ].filter(Boolean);

  const promptText = `Analyze this campus-reported message/link/screenshot for phishing or student scam risk (fake internships, registration/tuition fees, fake scholarships, account takeovers, housing scams).\n\n${contextLines.join('\n')}`;

  const inputPayload = parsedImage
    ? [
        {
          type: 'image' as const,
          mime_type: parsedImage.mimeType,
          data: parsedImage.base64,
        },
        {
          type: 'text' as const,
          text: promptText,
        },
      ]
    : promptText;

  const schema = {
    type: 'object',
    properties: {
      riskLevel: {
        type: 'string',
        enum: ['low', 'medium', 'high', 'critical'],
        description: 'Overall assessed risk severity.',
      },
      suggestedVerdict: {
        type: 'string',
        enum: ['safe', 'suspicious', 'scam'],
        description: 'Recommended reviewer verdict.',
      },
      summary: {
        type: 'string',
        description: 'Clear 2-3 sentence plain-language assessment tailored to university students.',
      },
      tacticsDetected: {
        type: 'array',
        items: { type: 'string' },
        description: 'Up to 6 short specific manipulation tactics or red flags observed (plain language, each under 140 chars).',
      },
      extractedUrls: {
        type: 'array',
        items: { type: 'string' },
        description: 'Any URLs or domains seen in the message or screenshot (up to 6).',
      },
      recommendedActions: {
        type: 'array',
        items: { type: 'string' },
        description: 'Up to 4 concrete, actionable safety steps the student should take right now.',
      },
      extractedTextExcerpt: {
        type: 'string',
        description: 'If an image was provided, a short factual summary or key quoted text from the screenshot. Empty string if no screenshot.',
      },
    },
    required: [
      'riskLevel',
      'suggestedVerdict',
      'summary',
      'tacticsDetected',
      'extractedUrls',
      'recommendedActions',
      'extractedTextExcerpt',
    ],
  };

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputPayload,
      system_instruction:
        'You are a careful university cybersecurity reviewer helping students evaluate suspicious internship offers, fee notices, scholarship alerts, IT emails, and housing messages. Be precise, grounded strictly in the provided text, URL, and screenshot. Never invent unverified facts or claim to have visited live URLs. Flag uncertainty when legitimate messages lack enough context.',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'The analysis service returned an empty response. Please try again.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.json({
      riskLevel: ['low', 'medium', 'high', 'critical'].includes(parsed.riskLevel) ? parsed.riskLevel : 'medium',
      suggestedVerdict: ['safe', 'suspicious', 'scam'].includes(parsed.suggestedVerdict)
        ? parsed.suggestedVerdict
        : 'suspicious',
      summary: typeof parsed.summary === 'string' ? parsed.summary.slice(0, 1200) : '',
      tacticsDetected: Array.isArray(parsed.tacticsDetected)
        ? parsed.tacticsDetected.filter((x: unknown): x is string => typeof x === 'string').slice(0, 6)
        : [],
      extractedUrls: Array.isArray(parsed.extractedUrls)
        ? parsed.extractedUrls.filter((x: unknown): x is string => typeof x === 'string').slice(0, 6)
        : [],
      recommendedActions: Array.isArray(parsed.recommendedActions)
        ? parsed.recommendedActions.filter((x: unknown): x is string => typeof x === 'string').slice(0, 4)
        : [],
      extractedTextExcerpt:
        typeof parsed.extractedTextExcerpt === 'string' ? parsed.extractedTextExcerpt.slice(0, 500) : '',
    });
  } catch (err: unknown) {
    console.error('Gemini analysis error:', err);
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({
        error: 'AI analysis quota was exceeded. Please try again later or check your API key quota in Settings > Secrets.',
      });
      return;
    }
    if (message.includes('403') || message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
      res.status(403).json({
        error: 'The configured GEMINI_API_KEY was rejected. Please verify it in Settings > Secrets.',
      });
      return;
    }
    res.status(502).json({
      error: 'AI analysis request failed. Please try again in a moment.',
    });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PhishDesk server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
