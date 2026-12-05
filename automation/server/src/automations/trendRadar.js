import { ContentPost, Insight } from '../models/index.js';
import { store, firstImage, istDateKey } from '../store/index.js';
import { aiAvailable, completeJson, generateCaption, languageHint, webResearch } from '../services/ai.js';
import { notifyOwner } from '../services/channels.js';
import { escapeHtml } from '../services/emailTemplate.js';
import { ingestEvent } from '../engine.js';

const KEY = 'trend_radar';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((label, value) => ({ value, label }));

/** Pick an in-stock product with an image for a trend, avoiding products already used in this run. */
const matchProduct = async (keywords, used) => {
  const tries = [keywords.join(' '), ...keywords];
  for (const q of tries.filter(Boolean)) {
    const found = await store.searchProducts(q, 8);
    const p = found.find((x) => !x.soldout && firstImage(x) && !used.has(String(x._id)));
    if (p) return p;
  }
  return null;
};

export const runTrendRadar = async (config, settings) => {
  if (!(await aiAvailable())) return { note: 'OpenAI is not connected — add the key in Integrations' };

  const today = istDateKey(Date.now());
  const research = await webResearch(
    `Today is ${today}. Research what is trending RIGHT NOW in India (last 2-3 weeks) that a small streetwear / custom t-shirt brand can use for designs and Instagram content.\n` +
      `Focus: ${config.focus}.\n` +
      'Cover: (1) trending themes, slang, memes and pop culture moments, (2) Indian festivals, sports events, movie releases and college events in the next 4 weeks with dates, ' +
      '(3) Instagram Reel formats and fashion hashtags trending in India, (4) colours / fits / streetwear styles that are hot right now. Be concrete: names, dates, numbers.',
    { system: 'You are a trend researcher for a D2C fashion brand. Be factual and specific; say when something is uncertain.' }
  );

  const catalogue = (await store.listProducts({ limit: 40 })).map((p) => `${p.name} [${[p.category, p.subCategory].filter(Boolean).join('/')}]${p.soldout ? ' (sold out)' : ''}`);

  const plan = await completeJson({
    system:
      'Turn trend research into an action plan for the brand. Return {"summary": "2-3 sentences: what matters most this week", "trends": [{"title": string, "why": "one sentence with timing", ' +
      '"designIdea": "an ORIGINAL t-shirt print idea inspired by the trend (never copyrighted logos, characters, film titles or celebrity faces)", "postIdea": "Instagram post or Reel idea using our products", ' +
      '"hook": "first line of the caption", "hashtags": [6-10 hashtags], "productKeywords": [1-3 short words that appear in our product names/categories below], "urgency": "this week" | "this month"}]}. ' +
      `Exactly ${Math.min(8, Math.max(3, Number(config.ideas) || 5))} trends, most urgent first. ${languageHint('english')}`,
    prompt: `RESEARCH:\n${research.text.slice(0, 9000)}\n\nOUR CATALOGUE (sample):\n${catalogue.join('\n') || '(no products yet)'}`,
    maxTokens: 1800,
    temperature: 0.6,
  });

  const trends = Array.isArray(plan.trends) ? plan.trends.slice(0, 8) : [];
  const used = new Set();
  const postIds = [];
  const maxDrafts = config.createDrafts ? Math.min(5, Math.max(0, Number(config.maxDrafts) || 0)) : 0;

  for (const t of trends) {
    t.hashtags = (Array.isArray(t.hashtags) ? t.hashtags : []).map((h) => (String(h).startsWith('#') ? h : `#${h}`)).slice(0, 10);
    const product = await matchProduct((Array.isArray(t.productKeywords) ? t.productKeywords : []).map(String), used);
    if (!product) continue;
    used.add(String(product._id));
    t.product = { id: String(product._id), name: product.name };
    if (postIds.length >= maxDrafts) continue;

    const caption = await generateCaption({
      product,
      tone: 'hype',
      language: config.language,
      extra: `Tie this post to a current trend: "${t.title}" — ${t.postIdea}. Start the caption with this hook: "${t.hook}". Include some of these hashtags: ${t.hashtags.join(' ')}`,
    }).catch(() => `${t.hook || ''}\n\n${product.name} — link in bio 🛒\n\n${t.hashtags.join(' ')}`.trim());

    const post = await ContentPost.create({
      productId: String(product._id),
      productName: product.name,
      imageUrl: firstImage(product),
      caption,
      status: 'draft',
      source: 'trend',
    });
    t.postId = String(post._id);
    postIds.push(String(post._id));
  }

  const insight = await Insight.create({
    kind: 'trends',
    title: `Trend Radar — ${today}`,
    summary: String(plan.summary || '').slice(0, 1200),
    items: trends,
    sources: research.sources,
    webSearch: research.webSearch,
    postIds,
  });

  const lines = [
    `🔥 <b>Trend Radar — ${today}</b>${research.webSearch ? '' : ' <i>(no live web search on this OpenAI account — based on AI knowledge)</i>'}`,
    escapeHtml(insight.summary),
    '',
    ...trends.slice(0, 6).map((t, i) => `${i + 1}. <b>${escapeHtml(t.title)}</b> — ${escapeHtml(t.designIdea || t.postIdea || '')}`),
    postIds.length ? `\n📸 ${postIds.length} Instagram draft(s) ready — approve below or send /posts` : '',
  ];
  const buttons = trends
    .filter((t) => t.postId)
    .map((t) => [{ text: `✅ Post: ${String(t.product?.name || t.title).slice(0, 40)}`, data: `ig:ok:${t.postId}` }]);
  await notifyOwner(lines.join('\n'), { automation: KEY, dedupeKey: `${KEY}:${insight._id}`, buttons });

  ingestEvent({
    type: 'trends.report_ready',
    source: 'autopilot',
    payload: { insightId: String(insight._id), title: insight.title, summary: insight.summary, trends, sources: research.sources },
  }).catch(() => {});

  return { note: `${trends.length} trends, ${postIds.length} Instagram drafts${research.webSearch ? ', live web search' : ', no web search'}`, insightId: String(insight._id) };
};

export default {
  key: KEY,
  name: 'Trend Radar → Instagram Ideas',
  category: 'Marketing',
  impact: 'medium',
  icon: 'TrendingUp',
  description:
    'Every week AI searches the web for what is trending in India (pop culture, festivals, Reels formats, streetwear styles), turns it into original t-shirt design ideas and post ideas, matches them to your products and queues Instagram drafts you approve with one tap on Telegram.',
  channels: ['instagram', 'telegram'],
  events: [],
  schedule: (cfg) => ({ dailyHour: Number.isFinite(Number(cfg.runHour)) ? Number(cfg.runHour) : 10, weekday: Number(cfg.weekday) }),
  defaults: {
    weekday: 1,
    runHour: 10,
    focus: 'Indian Gen-Z streetwear, oversized & acid-wash tees, anime, cricket, Tamil & Indian cinema, memes, college culture, festivals',
    ideas: 5,
    createDrafts: true,
    maxDrafts: 3,
    language: 'english',
  },
  fields: [
    { key: 'weekday', label: 'Run every', type: 'select', options: WEEKDAYS },
    { key: 'runHour', label: 'At (hour, IST 0-23)', type: 'number', min: 0, max: 23 },
    { key: 'focus', label: 'What to watch', type: 'textarea', help: 'Topics, audience and styles the research should focus on.' },
    { key: 'ideas', label: 'Number of trend ideas', type: 'number', min: 3, max: 8 },
    { key: 'createDrafts', label: 'Create Instagram drafts from the best ideas', type: 'boolean', help: 'Drafts are never posted without your approval.' },
    { key: 'maxDrafts', label: 'Max drafts per run', type: 'number', min: 0, max: 5 },
    {
      key: 'language',
      label: 'Caption language',
      type: 'select',
      options: [
        { value: 'english', label: 'English' },
        { value: 'tanglish', label: 'Tanglish' },
        { value: 'tamil', label: 'Tamil' },
        { value: 'hinglish', label: 'Hinglish' },
      ],
    },
  ],

  async onSchedule({ config, settings }) {
    return runTrendRadar(config, settings);
  },
};
