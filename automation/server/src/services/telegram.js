import { config } from '../config.js';

/** Thin Telegram Bot API client. */

export class TelegramError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code; // HTTP-ish error_code from Telegram (401, 409, 429…)
  }
}

export const tgApi = async (token, method, body = {}, { timeoutMs = 15000 } = {}) => {
  if (!token) throw new TelegramError('Telegram bot token missing', 401);
  const res = await fetch(`${config.telegramApiBase}/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) throw new TelegramError(`Telegram: ${json.description || res.status}`, json.error_code || res.status);
  return json.result;
};

/** Download a file the user sent (voice note, photo…). Telegram bots may download up to 20 MB. */
export const tgDownload = async (token, fileId) => {
  const file = await tgApi(token, 'getFile', { file_id: fileId });
  if (!file?.file_path) throw new TelegramError('Telegram file not available');
  const res = await fetch(`${config.telegramApiBase}/file/bot${token}/${file.file_path}`, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new TelegramError(`Telegram file download failed (${res.status})`);
  return { buffer: Buffer.from(await res.arrayBuffer()), path: file.file_path };
};

/** [[{ text, data }]] → Telegram inline keyboard */
export const inlineKeyboard = (rows) =>
  rows?.length
    ? { inline_keyboard: rows.map((row) => row.map((b) => (b.url ? { text: b.text, url: b.url } : { text: b.text, callback_data: String(b.data).slice(0, 64) }))) }
    : undefined;

/** Split long text into Telegram-sized chunks (limit 4096). */
export const chunkText = (text, size = 3900) => {
  const out = [];
  let rest = String(text || '');
  while (rest.length > size) {
    let cut = rest.lastIndexOf('\n', size);
    if (cut < size / 2) cut = size;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\n/, '');
  }
  if (rest) out.push(rest);
  return out.length ? out : [''];
};
