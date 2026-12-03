import 'dotenv/config';
import express from 'express';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI, ThinkingLevel, Type} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

type SupportedLanguage = 'fr' | 'ja' | 'ko' | 'zh';
type SupportedLevel = 'iniciante' | 'basico' | 'intermediario';

const LANGUAGE_PERSONAS: Record<
  SupportedLanguage,
  {label: string; tutorName: string; city: string; readingSystem: string}
> = {
  fr: {
    label: 'Francês',
    tutorName: 'Camille',
    city: 'Paris',
    readingSystem: 'pronúncia simplificada em português (ex.: bôn-jur)',
  },
  ja: {
    label: 'Japonês',
    tutorName: 'Kenji',
    city: 'Kyoto',
    readingSystem: 'romaji (ex.: Konnichiwa, ocha o kudasai)',
  },
  ko: {
    label: 'Coreano',
    tutorName: 'Min-ji',
    city: 'Seul',
    readingSystem: 'romanização revisada do coreano (ex.: Annyeonghaseyo)',
  },
  zh: {
    label: 'Mandarim',
    tutorName: 'Mei',
    city: 'Xangai',
    readingSystem: 'pinyin com marcas de tom (ex.: Nǐ hǎo, xièxie)',
  },
};

const LEVEL_GUIDANCE: Record<SupportedLevel, string> = {
  iniciante: 'nível Iniciante (A1): use frases bem curtas (5 a 10 palavras), vocabulário cotidiano e ritmo gentil.',
  basico: 'nível Básico (A2): use frases naturais e curtas (8 a 14 palavras), introduzindo expressões úteis.',
  intermediario: 'nível Intermediário (B1): mantenha a conversa fluida e natural, corrigindo nuances de polidez e gramática.',
};

interface IncomingHistoryItem {
  role: 'user' | 'tutor';
  text: string;
}

interface TutorStructuredReply {
  replyTarget: string;
  reading: string;
  translationPt: string;
  correctionPt: string;
  suggestedReplyTarget: string;
  suggestedReplyReading: string;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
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

function buildSystemInstruction(
  language: SupportedLanguage,
  level: SupportedLevel,
  scenario: string
): string {
  const persona = LANGUAGE_PERSONAS[language];
  return [
    `Você é ${persona.tutorName}, tutor(a) nativo(a) de ${persona.label} em ${persona.city}, conversando com um estudante brasileiro em tempo real.`,
    `Cenário atual da conversa: ${scenario}.`,
    `Adequação ao aluno: ${LEVEL_GUIDANCE[level]}`,
    'Regras obrigatórias de resposta:',
    `1. Responda em ${persona.label} no campo "replyTarget" com 1 ou 2 frases curtas, naturais e acolhedoras, terminando com uma pergunta simples para manter o diálogo vivo.`,
    `2. No campo "reading", forneça a leitura fonética em ${persona.readingSystem} correspondente ao "replyTarget".`,
    '3. No campo "translationPt", traduza "replyTarget" para português natural do Brasil.',
    '4. No campo "correctionPt", se o aluno cometeu erro de gramática, escolha lexical, polidez ou pronúncia (transcrita), explique a correção em 1 frase curta em português do Brasil. Se a frase do aluno estiver ótima ou natural, retorne uma string vazia "" ou um breve elogio específico.',
    `5. Em "suggestedReplyTarget" e "suggestedReplyReading", sugira uma possível resposta curta em ${persona.label} (e sua leitura) que o aluno possa tentar falar no próximo turno.`,
  ].join('\n');
}

async function callGroqFallback(
  systemInstruction: string,
  history: IncomingHistoryItem[],
  message: string
): Promise<TutorStructuredReply | null> {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!groqKey) return null;

  const messages = [
    {
      role: 'system',
      content: `${systemInstruction}\nRetorne EXCLUSIVAMENTE um objeto JSON válido com as chaves: replyTarget, reading, translationPt, correctionPt, suggestedReplyTarget, suggestedReplyReading.`,
    },
    ...history.slice(-8).map((item) => ({
      role: item.role === 'tutor' ? 'assistant' : 'user',
      content: item.text,
    })),
    {role: 'user', content: message},
  ];

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${groqKey}`,
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      response_format: {type: 'json_object'},
      messages,
    }),
  });

  if (!response.ok) return null;
  const payload = (await response.json()) as {
    choices?: Array<{message?: {content?: string}}>;
  };
  const raw = payload.choices?.[0]?.message?.content;
  if (!raw) return null;
  return JSON.parse(raw) as TutorStructuredReply;
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '1mb'}));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      groqFallbackConfigured: Boolean(process.env.GROQ_API_KEY),
    });
  });

  app.post('/api/chat', async (req, res) => {
    const body = req.body as {
      language?: string;
      level?: string;
      scenario?: string;
      message?: string;
      history?: IncomingHistoryItem[];
    };

    const language: SupportedLanguage =
      body.language === 'fr' || body.language === 'ja' || body.language === 'ko' || body.language === 'zh'
        ? body.language
        : 'fr';

    const level: SupportedLevel =
      body.level === 'iniciante' || body.level === 'basico' || body.level === 'intermediario'
        ? body.level
        : 'iniciante';

    const scenario =
      typeof body.scenario === 'string' && body.scenario.trim()
        ? body.scenario.trim().slice(0, 120)
        : 'Conversa cotidiana em um café';

    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 600) : '';
    if (!message) {
      res.status(400).json({error: 'Envie uma mensagem para iniciar a conversa com o tutor.'});
      return;
    }

    const history: IncomingHistoryItem[] = Array.isArray(body.history)
      ? body.history
          .filter(
            (item): item is IncomingHistoryItem =>
              Boolean(item) &&
              (item.role === 'user' || item.role === 'tutor') &&
              typeof item.text === 'string'
          )
          .slice(-8)
      : [];

    const systemInstruction = buildSystemInstruction(language, level, scenario);
    const ai = getGeminiClient();

    if (!ai) {
      res.status(503).json({
        error:
          'Chave da API Gemini não configurada no ambiente do servidor. Configure GEMINI_API_KEY em Settings > Secrets para conversar com o tutor de IA.',
      });
      return;
    }

    const transcriptPrompt = [
      ...history.map((h) => `${h.role === 'tutor' ? 'Tutor' : 'Aluno'}: ${h.text}`),
      `Aluno: ${message}`,
    ].join('\n');

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: transcriptPrompt,
        config: {
          systemInstruction,
          thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              replyTarget: {
                type: Type.STRING,
                description: 'Resposta curta e natural do tutor no idioma-alvo.',
              },
              reading: {
                type: Type.STRING,
                description: 'Guia de leitura/pronúncia (romaji, pinyin, romanização ou fonética).',
              },
              translationPt: {
                type: Type.STRING,
                description: 'Tradução da resposta do tutor para português do Brasil.',
              },
              correctionPt: {
                type: Type.STRING,
                description: 'Correção breve e gentil em português sobre a frase do aluno, ou string vazia se estiver correta.',
              },
              suggestedReplyTarget: {
                type: Type.STRING,
                description: 'Sugestão curta de frase no idioma-alvo para o próximo turno do aluno.',
              },
              suggestedReplyReading: {
                type: Type.STRING,
                description: 'Guia de pronúncia da sugestão.',
              },
            },
            required: [
              'replyTarget',
              'reading',
              'translationPt',
              'correctionPt',
              'suggestedReplyTarget',
              'suggestedReplyReading',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText) as TutorStructuredReply;
      res.json({provider: 'gemini', ...parsed});
    } catch (err: unknown) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as {status?: number}).status)
          : 500;
      const errMsg = err instanceof Error ? err.message : 'Erro desconhecido ao chamar o tutor de IA.';

      if (status === 429) {
        try {
          const groqResult = await callGroqFallback(systemInstruction, history, message);
          if (groqResult) {
            res.json({provider: 'groq', ...groqResult});
            return;
          }
        } catch {
          // Fall through to rate limit error message
        }
        res.status(429).json({
          error:
            'Limite temporário da API Gemini atingido. Aguarde alguns segundos e tente novamente (ou configure GROQ_API_KEY como reserva).',
        });
        return;
      }

      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: `Não foi possível obter resposta do tutor agora: ${errMsg}`,
      });
    }
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Parle & Ori server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
