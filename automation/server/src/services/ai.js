import OpenAI, { toFile } from 'openai';
import { getSettings } from './settings.js';

let client = null;
let clientKey = '';

export class AiNotConfigured extends Error {
  constructor() {
    super('OpenAI API key is not configured — add it in Integrations → OpenAI');
    this.code = 'AI_NOT_CONFIGURED';
  }
}

const getClient = async () => {
  const s = await getSettings();
  if (!s.openai.apiKey) throw new AiNotConfigured();
  if (!client || clientKey !== s.openai.apiKey) {
    client = new OpenAI({ apiKey: s.openai.apiKey, timeout: 45000 });
    clientKey = s.openai.apiKey;
  }
  return { client, model: s.openai.model || 'gpt-4o-mini', settings: s };
};

/** Raw client for the agent loop. */
export const getAi = getClient;

export const aiAvailable = async () => Boolean((await getSettings()).openai.apiKey);

const BRAND_CONTEXT = (s) =>
  `You write for ${s.general.brandName}, an Indian D2C streetwear & custom t-shirt brand (oversized tees, acid-wash, AI-designed custom prints). ` +
  `Instagram: ${s.general.instagramHandle}. Audience: Indian Gen-Z and millennials. Prices are in INR (₹). Be warm, punchy and honest — never invent discounts, stock levels or facts you were not given.`;

/** Plain-text completion. */
export const complete = async ({ system = '', prompt, maxTokens = 600, temperature = 0.8 }) => {
  const { client, model, settings } = await getClient();
  const res = await client.chat.completions.create({
    model,
    temperature,
    max_tokens: maxTokens,
    messages: [
      { role: 'system', content: `${BRAND_CONTEXT(settings)}\n\n${system}`.trim() },
      { role: 'user', content: prompt },
    ],
  });
  return res.choices?.[0]?.message?.content?.trim() || '';
};

/** JSON completion — returns a parsed object. */
export const completeJson = async ({ system = '', prompt, maxTokens = 800, temperature = 0.7 }) => {
  const { client, model, settings } = await getClient();
  const res = await client.chat.completions.create({
    model,
    temperature,
    max_tokens: maxTokens,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: `${BRAND_CONTEXT(settings)}\n\n${system}\nRespond with a single JSON object only.`.trim() },
      { role: 'user', content: prompt },
    ],
  });
  try {
    return JSON.parse(res.choices?.[0]?.message?.content || '{}');
  } catch {
    throw new Error('AI returned invalid JSON — please try again');
  }
};

const LANG = {
  english: 'Write in English.',
  tamil: 'Write in Tamil script.',
  tanglish: 'Write in Tanglish (Tamil words in English letters, mixed naturally with English, the way young Chennai shoppers text).',
  hindi: 'Write in Hindi (Devanagari).',
  hinglish: 'Write in Hinglish (Hindi in English letters mixed with English).',
};
export const languageHint = (lang) => LANG[lang] || LANG.english;

// ── task helpers ────────────────────────────────────────────────────────────
export const generateCaption = async ({ product, tone = 'hype', language = 'english', extra = '' }) => {
  const out = await completeJson({
    system:
      'You are a senior social media copywriter. Create an Instagram caption for a product post. ' +
      'Return {"caption": string, "hashtags": string[]} — caption 60-120 words with line breaks, 2-4 emojis, a clear call to action pointing to the link in bio, and NO hashtags inside caption. 15-22 relevant hashtags (mix of broad Indian fashion tags and niche streetwear tags), each starting with #.',
    prompt:
      `Product: ${product.name}\nCategory: ${product.category || ''} / ${product.subCategory || ''}\nPrice: ₹${product.price}${product.beforePrice > product.price ? ` (was ₹${product.beforePrice})` : ''}\n` +
      `Description: ${String(product.description || '').slice(0, 600)}\nTone: ${tone}\n${languageHint(language)}\n${extra}`,
  });
  const tags = (out.hashtags || []).map((t) => (t.startsWith('#') ? t : `#${t}`)).join(' ');
  return `${(out.caption || '').trim()}\n\n${tags}`.trim();
};

export const generateCampaignCopy = async ({ goal, channel = 'email', tone = 'friendly', language = 'english', offer = '' }) =>
  completeJson({
    system:
      channel === 'email'
        ? 'Write a marketing email. Return {"subject": string (max 60 chars, no spammy caps), "preheader": string, "body": string (plain text, 80-160 words, short paragraphs separated by blank lines, start with "Hi {{name}},", end with a call to action line)}.'
        : 'Write a WhatsApp marketing message. Return {"subject": "", "body": string (max 600 characters, starts with "Hi {{name}}", 1-3 emojis, one clear call to action, no links — the template adds the button)}.',
    prompt: `Goal: ${goal}\nOffer/coupon: ${offer || 'none — do not invent one'}\nTone: ${tone}\n${languageHint(language)}`,
  });

export const generateReviewReply = async ({ rating, title, text, customer, language = 'english' }) =>
  complete({
    system:
      'You are the brand owner replying to a customer review. Reply in 2-4 sentences. For low ratings: apologise sincerely, take ownership, and invite them to WhatsApp/email support to fix it — no excuses. For high ratings: thank them warmly and invite them to tag us on Instagram.',
    prompt: `Customer: ${customer}\nRating: ${rating}/5\nTitle: ${title}\nReview: ${text}\n${languageHint(language)}`,
    maxTokens: 220,
  });

export const generateBulkQuote = async (lead, priceHint = '') =>
  complete({
    system:
      'You are a sales manager replying to a bulk / corporate custom t-shirt enquiry by email. Be professional and concise (120-200 words). ' +
      'Thank them, restate their requirement, give an indicative price range per piece ONLY if a price hint is provided (otherwise say the team will confirm pricing after seeing the design), mention typical production time of 7-10 days after design approval, list what you need from them (logo/design files, size split, colours, delivery date & city), and end with a call to action to reply or WhatsApp. Sign off as "Team Ink Dapper".',
    prompt:
      `Name: ${lead.name}\nOrganisation: ${lead.organization || '-'}\nQuantity: ${lead.quantity}\nProduct type: ${lead.productType || '-'}\nTheir message: ${lead.message || '-'}\n` +
      `Price hint from owner: ${priceHint || 'none'}`,
    maxTokens: 450,
    temperature: 0.6,
  });

// ── voice & web research ────────────────────────────────────────────────────

/** Speech → text (Telegram / WhatsApp voice notes). Whisper understands Tamil, Hindi, English and mixes. */
export const transcribeAudio = async (buffer, filename = 'voice.ogg') => {
  const { client } = await getClient();
  const res = await client.audio.transcriptions.create({ file: await toFile(buffer, filename), model: 'whisper-1' });
  return String(res.text || '').trim();
};

/**
 * Research with live web search (OpenAI Responses API). Falls back to the model's
 * own knowledge when web search is not available for the account/model.
 * Returns { text, sources: [{ title, url }], webSearch }
 */
export const webResearch = async (prompt, { system = '' } = {}) => {
  const { client, model, settings } = await getClient();
  const instructions = `${BRAND_CONTEXT(settings)}

${system}`.trim();
  for (const type of ['web_search', 'web_search_preview']) {
    try {
      const res = await client.responses.create({
        model,
        instructions,
        tools: [{ type, user_location: { type: 'approximate', country: 'IN' } }],
        input: prompt,
      });
      const sources = [];
      for (const item of res.output || []) {
        for (const part of item.content || []) {
          for (const a of part.annotations || []) {
            if (a.type === 'url_citation' && a.url && !sources.some((x) => x.url === a.url)) sources.push({ title: a.title || a.url, url: a.url });
          }
        }
      }
      const text = res.output_text || '';
      if (text) return { text, sources: sources.slice(0, 12), webSearch: true };
    } catch (err) {
      if (err?.code === 'AI_NOT_CONFIGURED' || err?.status === 401 || err?.status === 429) throw err;
      // tool or model not supported → try the next option
    }
  }
  const text = await complete({ system, prompt, maxTokens: 1400, temperature: 0.7 });
  return { text, sources: [], webSearch: false };
};
