/**
 * analyzer.js — Business logic & AI integration.
 * Two engines:
 *  1. Rule-based keyword analyzer (zero-config, always works)
 *  2. Live AI via OpenAI / Gemini with strict JSON output
 * Both return the SAME normalized shape so the UI never needs to care.
 */

export const PROJECT_TYPES = {
  website: {
    label: 'Custom Website',
    prefix: 'WEB',
    phases: [
      { id: 'discovery', name: 'Discovery & Information Architecture', hours: 8, deliverables: ['Requirement workshop notes', 'Sitemap & wireframe brief'] },
      { id: 'design', name: 'UI/UX Design', hours: 14, deliverables: ['Design system', 'High-fidelity desktop & mobile screens'] },
      { id: 'frontend', name: 'Frontend Development', hours: 24, deliverables: ['Responsive pages', 'Interactive components'] },
      { id: 'backend', name: 'CMS & Integrations', hours: 12, deliverables: ['Editable content model', 'Third-party integrations'] },
      { id: 'qa', name: 'QA, Launch & Handover', hours: 8, deliverables: ['Cross-browser test report', 'Deployment & documentation'] },
    ],
  },
  ecommerce: {
    label: 'E-Commerce',
    prefix: 'ECOM',
    phases: [
      { id: 'discovery', name: 'Discovery & Store Strategy', hours: 10, deliverables: ['Product taxonomy', 'Customer journey map'] },
      { id: 'design', name: 'Storefront Design', hours: 18, deliverables: ['Brand-aligned UI kit', 'Product, cart & checkout screens'] },
      { id: 'catalog', name: 'Catalog & Payments Setup', hours: 16, deliverables: ['Product import & variants', 'Payment and shipping configuration'] },
      { id: 'build', name: 'Store Development', hours: 28, deliverables: ['Responsive storefront', 'Account, cart & checkout flows'] },
      { id: 'qa', name: 'Testing & Launch', hours: 10, deliverables: ['Transaction test report', 'Analytics & launch checklist'] },
    ],
  },
  ai: {
    label: 'AI Integration',
    prefix: 'AI',
    phases: [
      { id: 'discovery', name: 'Use-Case & Data Audit', hours: 10, deliverables: ['AI use-case map', 'Data availability report'] },
      { id: 'prep', name: 'Data Preparation & Prompt Design', hours: 14, deliverables: ['Cleaned datasets', 'Prompt / retrieval strategy'] },
      { id: 'prototype', name: 'Prototype & Model Selection', hours: 18, deliverables: ['Working proof of concept', 'Model evaluation notes'] },
      { id: 'integration', name: 'API Integration & UI', hours: 22, deliverables: ['Production API layer', 'User-facing interface'] },
      { id: 'guardrails', name: 'Testing, Guardrails & Rollout', hours: 12, deliverables: ['Fallback & safety rules', 'Monitoring dashboard & docs'] },
    ],
  },
  automation: {
    label: 'Data Automation',
    prefix: 'AUTO',
    phases: [
      { id: 'audit', name: 'Process & Data Audit', hours: 8, deliverables: ['Current-state workflow map', 'Data source inventory'] },
      { id: 'design', name: 'Workflow & Schema Design', hours: 12, deliverables: ['Automation blueprint', 'Data schema & validation rules'] },
      { id: 'build', name: 'Pipeline Development', hours: 24, deliverables: ['Connectors & transformations', 'Error handling & retries'] },
      { id: 'dashboard', name: 'Reporting & Alerts', hours: 12, deliverables: ['Dashboard / report output', 'Notification rules'] },
      { id: 'qa', name: 'UAT, Deployment & Docs', hours: 8, deliverables: ['Test scenarios & results', 'Runbook & handover'] },
    ],
  },
};

export const COMPLEXITY = {
  mvp: { label: 'MVP / Basic', factor: 0.7, note: 'Lean scope, fastest time-to-market' },
  standard: { label: 'Standard', factor: 1, note: 'Production-ready with polish' },
  enterprise: { label: 'Enterprise', factor: 1.6, note: 'Scale, security & compliance focus' },
};

export const CURRENCIES = {
  GBP: { symbol: '£', label: 'GBP — British Pound' },
  USD: { symbol: '$', label: 'USD — US Dollar' },
  PKR: { symbol: '₨', label: 'PKR — Pakistani Rupee' },
};

export const MAX_INPUT_CHARS = 60000;

/** Structured error carrying an actionable hint for the UI. */
export class AnalysisError extends Error {
  constructor(message, hint = '') {
    super(message);
    this.name = 'AnalysisError';
    this.hint = hint;
  }
}

/* ------------------------------------------------------------------ */
/* Input helpers                                                       */
/* ------------------------------------------------------------------ */

export function cleanInput(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim()
    .slice(0, MAX_INPUT_CHARS);
}

export function wordCount(text) {
  const words = String(text || '').trim().match(/\S+/g);
  return words ? words.length : 0;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Case-insensitive keyword hit. Safe for very large inputs. */
function has(text, ...terms) {
  return terms.some((term) => new RegExp(`\\b${escapeRegExp(term)}\\b`, 'i').test(text));
}

/* ------------------------------------------------------------------ */
/* Rule-based analyzer                                                 */
/* ------------------------------------------------------------------ */

const FEATURE_SIGNALS = [
  { label: 'User authentication & roles', terms: ['login', 'signup', 'authentication', 'auth', 'user roles', 'permissions'] },
  { label: 'Payment / checkout flow', terms: ['payment', 'checkout', 'stripe', 'paypal', 'subscription'] },
  { label: 'CMS / admin panel', terms: ['cms', 'admin panel', 'content management', 'wordpress', 'dashboard'] },
  { label: 'Third-party API integrations', terms: ['api', 'integration', 'webhook', 'crm', 'salesforce', 'zapier'] },
  { label: 'Search & filtering', terms: ['search', 'filter', 'faceted', 'sorting'] },
  { label: 'Multi-language support', terms: ['multilingual', 'localization', 'i18n', 'multiple languages', 'translation'] },
  { label: 'Analytics & reporting', terms: ['analytics', 'reporting', 'metrics', 'google analytics', 'dashboard'] },
  { label: 'Real-time updates', terms: ['real-time', 'realtime', 'websocket', 'live updates', 'chat'] },
  { label: 'Data migration / imports', terms: ['migrate', 'migration', 'import', 'csv', 'spreadsheet', 'legacy data'] },
  { label: 'AI / machine learning', terms: ['ai', 'llm', 'machine learning', 'chatgpt', 'openai', 'recommendation'] },
  { label: 'Mobile app / PWA', terms: ['mobile app', 'ios', 'android', 'pwa', 'native app'] },
  { label: 'Accessibility compliance', terms: ['accessibility', 'wcag', 'ada', 'screen reader'] },
];

const VAGUE_SIGNALS = ['tbd', 'to be decided', 'etc', 'and more', 'similar to', 'like amazon', 'something like', 'as needed', 'roughly', 'whatever', 'you decide'];

function detectFeatures(text) {
  return FEATURE_SIGNALS.filter((signal) => has(text, ...signal.terms)).map((signal) => signal.label);
}

function detectVague(text) {
  return VAGUE_SIGNALS.filter((term) => text.toLowerCase().includes(term));
}

function buildTitle(text, type) {
  const firstLine = text.split('\n').map((line) => line.trim()).find(Boolean) || '';
  const firstSentence = firstLine.split(/[.!?]\s+/)[0];
  const cleaned = firstSentence
    .replace(/^(?:project|brief|job description|requirements?|hello|hi|hey)\s*[:\-–]\s*/i, '')
    .replace(/^(?:we (?:need|want|require|are looking for)|i (?:need|want)|looking for|please (?:build|create))\s+/i, '')
    .replace(/^(?:a|an|the)\s+/i, '')
    .replace(/[*_#>`]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[.,;:!?\s]+$/, '');
  const title = cleaned.length >= 8 ? cleaned : PROJECT_TYPES[type]?.label || 'New Project';
  if (title.length <= 68) return title;
  return `${title.slice(0, 65).replace(/\s+\S*$/, '').trimEnd()}…`;
}

function ruleRisks(text, type, complexity, features, vague) {
  const risks = [];
  const lower = text.toLowerCase();

  if (wordCount(text) < 90 || text.length < 450) {
    risks.push({ severity: 'high', title: 'Brief is too thin to price confidently', detail: 'The description lacks the depth needed for a fixed estimate. Treat this quote as a range and re-scope after discovery.' });
  }
  if (vague.length) {
    risks.push({ severity: 'high', title: 'Ambiguous language detected', detail: `Phrases like “${vague.slice(0, 3).join('”, “')}” hide real scope. Convert them into a concrete acceptance criterion before signing.` });
  }
  if (!has(lower, 'budget', 'price', 'cost', 'quote') && !/[£$₨]|\bpkr\b|\brs\b/i.test(lower)) {
    risks.push({ severity: 'medium', title: 'No budget signal', detail: 'No budget range was shared. Anchor the conversation with your quote early to avoid late-stage price shocks.' });
  }
  if (!has(lower, 'deadline', 'launch', 'timeline', 'week', 'weeks', 'month', 'months', 'days', 'sprint')) {
    risks.push({ severity: 'medium', title: 'No deadline or launch window', detail: 'Without a target date, rush fees and resource conflicts can appear mid-project.' });
  }
  if (!has(lower, 'content', 'copy', 'images', 'assets', 'provided', 'product data')) {
    risks.push({ severity: 'medium', title: 'Client-supplied assets undefined', detail: 'Who writes the copy and supplies images/product data? Missing assets are the #1 cause of timeline slippage.' });
  }
  if (!has(lower, 'maintenance', 'support', 'hosting', 'owner', 'handover')) {
    risks.push({ severity: 'low', title: 'Post-launch ownership unclear', detail: 'Define hosting, maintenance and support ownership now — it is a common source of scope creep.' });
  }
  if (type === 'ecommerce' && !has(lower, 'payment', 'stripe', 'paypal', 'gateway')) {
    risks.push({ severity: 'high', title: 'Payment gateway not specified', detail: 'Gateway choice affects fees, checkout UX and compliance. Confirm it before estimating the build.' });
  }
  if (type === 'ai' && !has(lower, 'data', 'dataset', 'privacy', 'gdpr', 'security')) {
    risks.push({ severity: 'high', title: 'Data source & privacy policy missing', detail: 'AI work is blocked without accessible data. Confirm data quality, ownership and GDPR/PII handling.' });
  }
  if (type === 'automation' && !has(lower, 'source', 'system', 'excel', 'database', 'api', 'trigger')) {
    risks.push({ severity: 'medium', title: 'Source systems not identified', detail: 'Automation scope depends on the exact systems, field mappings and trigger rules involved.' });
  }
  if (complexity === 'enterprise' && !has(lower, 'security', 'compliance', 'sso', 'gdpr', 'audit', 'scale')) {
    risks.push({ severity: 'high', title: 'Enterprise requirements are generic', detail: 'Enterprise mode implies security, SSO, audit and scale needs. Ask for the specific standard or policy to meet.' });
  }
  if (features.length >= 6) {
    risks.push({ severity: 'medium', title: 'Wide feature surface', detail: `${features.length} distinct feature signals detected. Consider splitting delivery into two phases to protect the timeline.` });
  }
  if (!risks.length) {
    risks.push({ severity: 'low', title: 'No critical blockers detected', detail: 'Brief looks reasonably defined. Lock assumptions into the contract so later additions are change requests.' });
  }
  return risks.slice(0, 6);
}

function ruleQuestions(text, type, features) {
  const questions = [];
  const lower = text.toLowerCase();

  if (!has(lower, 'audience', 'user', 'customer', 'visitor')) questions.push('Who is the primary audience, and what is the single most important action you want them to take?');
  if (!has(lower, 'budget', 'price', 'cost')) questions.push('What budget range are you working with, and is there a hard ceiling?');
  if (!has(lower, 'deadline', 'launch', 'when', 'timeline')) questions.push('Is there a target launch date or event driving the timeline?');
  if (!has(lower, 'content', 'copy', 'images', 'assets')) questions.push('Will you provide final copy, imagery and brand assets, or is content creation part of our scope?');
  if (!has(lower, 'success', 'kpi', 'goal', 'convert', 'metric')) questions.push('How will we measure success — what does a successful launch look like 30 days in?');
  if (features.some((f) => f.includes('auth'))) questions.push('Which roles and permission levels do you need, and how should users be onboarded?');
  if (features.some((f) => f.includes('Payment'))) questions.push('Which payment gateway, currencies and refund workflow should we support?');
  if (type === 'ecommerce') questions.push('How many SKUs, variants and shipping zones need to be configured at launch?');
  if (type === 'ai') questions.push('What data will the AI use, where does it live, and are there PII or retention restrictions?');
  if (type === 'automation') questions.push('Which systems are the sources of truth, and how often must the data sync run?');
  if (!has(lower, 'hosting', 'domain', 'maintenance', 'support')) questions.push('Who currently owns hosting, domains and ongoing maintenance after handover?');

  const unique = [...new Set(questions)];
  if (unique.length < 4) {
    unique.push(
      'Which features are strictly must-have for v1, and which can move to phase two?',
      'Who signs off design and content at each review gate?',
      'What scale should we design for — users, products or records at launch?',
    );
  }
  return unique.slice(0, 6);
}

function roundHours(hours) {
  return Math.max(0.5, Math.round(hours * 2) / 2);
}

export function analyzeWithRules({ text, type = 'website', complexity = 'standard' }) {
  const clean = cleanInput(text);
  if (!clean) throw new AnalysisError('Paste a client brief first.', 'The input area is empty.');

  const projectType = PROJECT_TYPES[type] || PROJECT_TYPES.website;
  const level = COMPLEXITY[complexity] || COMPLEXITY.standard;
  const features = detectFeatures(clean);
  const vague = detectVague(clean);
  const detailBoost = Math.min(0.25, (wordCount(clean) / 1000) * 0.12);
  const featureBoost = Math.min(0.3, features.length * 0.025);
  const multiplier = level.factor * (1 + detailBoost + featureBoost);

  const milestones = projectType.phases.map((phase) => ({
    id: phase.id,
    name: phase.name,
    hours: roundHours(phase.hours * multiplier),
    deliverables: phase.deliverables.slice(),
  }));

  const risks = ruleRisks(clean, type, complexity, features, vague);
  const questions = ruleQuestions(clean, type, features);
  const highRiskCount = risks.filter((risk) => risk.severity === 'high').length;
  const confidence = Math.max(45, Math.min(94, 62 + Math.min(22, wordCount(clean) / 14) + features.length - highRiskCount * 6));

  return normalizeAnalysis({
    title: buildTitle(clean, type),
    summary: `${projectType.label} project estimated at ${level.label.toLowerCase()} complexity. The brief contains ${wordCount(clean).toLocaleString()} words with ${features.length} identifiable feature signal${features.length === 1 ? '' : 's'}. ${highRiskCount ? `${highRiskCount} high-priority risk${highRiskCount === 1 ? '' : 's'} should be clarified before kickoff.` : 'No critical blockers were detected in the brief.'}`,
    risks,
    questions,
    milestones,
    assumptions: [
      'Client provides timely feedback within 3 business days at each review gate.',
      'Final copy, imagery and source data are supplied by the client unless stated otherwise.',
      'Quote excludes third-party licence, hosting and advertising fees.',
      ...(complexity === 'enterprise' ? ['Enterprise security and compliance requirements are confirmed during discovery.'] : []),
    ],
    confidence: Math.round(confidence),
    source: 'rules',
  });
}

/* ------------------------------------------------------------------ */
/* AI integration                                                      */
/* ------------------------------------------------------------------ */

export const AI_PROVIDERS = {
  openai: {
    label: 'OpenAI',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1', 'o4-mini'],
    keyHelp: 'sk-…  ·  stored in sessionStorage only',
  },
  gemini: {
    label: 'Google Gemini',
    defaultModel: 'gemini-2.0-flash',
    models: ['gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-2.5-pro'],
    keyHelp: 'AIza…  ·  stored in sessionStorage only',
  },
};

const SYSTEM_PROMPT = `You are a senior freelance delivery lead and technical estimator. Analyse the client brief and return ONLY a valid JSON object — no markdown fences, no prose.

JSON schema (all fields required):
{
  "title": "short project title, max 70 chars",
  "summary": "2-3 sentences: what is being built, key complexity, confidence context",
  "risks": [{"severity": "high|medium|low", "title": "short label", "detail": "1-2 sentences, specific and actionable"}],
  "questions": ["clarifying question for the client", ...],
  "milestones": [{"id": "kebab-case", "name": "phase name", "hours": number, "deliverables": ["item", ...]}],
  "assumptions": ["assumption", ...],
  "confidence": integer 0-100
}

Rules:
- Return 4-6 milestones totalling a realistic effort for the stated complexity (mvp=lean, standard=production, enterprise=scale/security).
- Hours must be positive numbers. Deliverables must be concrete outputs, not activities.
- Risks must highlight genuinely missing requirements or ambiguity in THIS brief. 3-6 risks.
- Questions must be things a freelancer would actually ask before signing. 4-6 questions.
- Never invent facts that are not implied by the brief. Be commercially pragmatic.
- Keep every string under 300 characters.`;

function extractJSON(raw) {
  let text = String(raw || '').trim();
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();

  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end <= start) {
      throw new AnalysisError('AI returned an unreadable response.', 'Try again, or switch to Fallback mode.');
    }
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      throw new AnalysisError('AI returned invalid JSON.', 'Try a different model or use Fallback mode.');
    }
  }
}

function friendlyApiError(provider, status, body) {
  const snippet = String(body || '').slice(0, 300);
  if (status === 401 || status === 403) {
    return new AnalysisError('API key rejected (401/403).', `Check the ${provider === 'openai' ? 'OpenAI' : 'Gemini'} key, its permissions and billing status.`);
  }
  if (status === 429) return new AnalysisError('Rate limit or quota exceeded (429).', 'Wait a moment and retry, or use Fallback mode.');
  if (status >= 500) return new AnalysisError(`AI provider server error (${status}).`, 'Retry shortly or switch to Fallback mode.');
  return new AnalysisError(`AI request failed (${status || 'network'}).`, snippet || 'Check network access or browser CORS restrictions.');
}

async function fetchWithTimeout(url, options, ms = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (error.name === 'AbortError') throw new AnalysisError('AI request timed out.', 'Check your connection or use Fallback mode.');
    throw new AnalysisError('Network request failed.', 'Browsers can block direct AI calls via CORS. A local proxy or Fallback mode will work.');
  } finally {
    clearTimeout(timer);
  }
}

export async function analyzeWithAI({ text, type, complexity, provider, apiKey, model, currency }) {
  const clean = cleanInput(text);
  if (!clean) throw new AnalysisError('Paste a client brief first.', 'The input area is empty.');
  if (!apiKey) throw new AnalysisError('No API key provided.', 'Add a key in the AI panel, or use Fallback mode.');

  const brief = `Project type: ${PROJECT_TYPES[type]?.label || type}\nComplexity: ${COMPLEXITY[complexity]?.label || complexity}\nCurrency for context: ${currency}\n\nCLIENT BRIEF:\n${clean}`;
  let raw;
  let data;

  if (provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: brief }] }],
        generationConfig: { temperature: 0.35, maxOutputTokens: 4096, responseMimeType: 'application/json' },
      }),
    });
    const body = await response.text();
    if (!response.ok) throw friendlyApiError('gemini', response.status, body);
    let parsed;
    try { parsed = JSON.parse(body); } catch { throw new AnalysisError('Gemini returned an unreadable response.', 'Retry or use Fallback mode.'); }
    raw = parsed?.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
    if (!raw.trim()) {
      const reason = parsed?.promptFeedback?.blockReason;
      throw new AnalysisError('Gemini returned no content.', reason ? `Blocked: ${reason}. Try a different brief or model.` : 'Retry or use Fallback mode.');
    }
  } else {
    const response = await fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0.35,
        max_tokens: 4096,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: brief },
        ],
      }),
    });
    const body = await response.text();
    if (!response.ok) throw friendlyApiError('openai', response.status, body);
    let parsed;
    try { parsed = JSON.parse(body); } catch { throw new AnalysisError('OpenAI returned an unreadable response.', 'Retry or use Fallback mode.'); }
    raw = parsed?.choices?.[0]?.message?.content || '';
    if (!raw.trim()) throw new AnalysisError('OpenAI returned no content.', 'Retry or use Fallback mode.');
  }

  data = extractJSON(raw);
  const normalized = normalizeAnalysis(data);
  normalized.source = provider === 'gemini' ? 'gemini' : 'openai';
  return normalized;
}

/* ------------------------------------------------------------------ */
/* Shared validation / normalization                                   */
/* ------------------------------------------------------------------ */

function str(value, fallback = '', max = 400) {
  if (typeof value === 'string' && value.trim()) return value.trim().slice(0, max);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
}

function strArray(value, maxItems = 8) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => str(typeof item === 'object' ? item?.text || item?.title || item?.name : item, '', 300))
    .filter(Boolean)
    .slice(0, maxItems);
}

function normalizeAnalysis(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new AnalysisError('Analysis payload was not an object.', 'Use Fallback mode if the issue persists.');
  }

  const severities = { high: 'high', medium: 'medium', low: 'low' };
  const risks = (Array.isArray(data.risks) ? data.risks : []).slice(0, 8).map((risk) => ({
    severity: severities[str(risk?.severity).toLowerCase()] || 'medium',
    title: str(risk?.title, 'Unspecified risk', 120),
    detail: str(risk?.detail, 'Clarify this point before kickoff.', 400),
  }));

  const milestones = (Array.isArray(data.milestones) ? data.milestones : []).slice(0, 10).map((phase, index) => ({
    id: str(phase?.id, `phase-${index + 1}`, 40).toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
    name: str(phase?.name, `Phase ${index + 1}`, 120),
    hours: Math.max(0.5, Math.min(2000, Number(phase?.hours) || 1)),
    deliverables: strArray(phase?.deliverables, 6),
  }));

  const confidence = Math.max(0, Math.min(100, Number(data.confidence) || 65));

  return {
    title: str(data.title, 'Untitled Project', 80),
    summary: str(data.summary, 'No summary provided.', 900),
    risks,
    questions: strArray(data.questions, 8),
    milestones,
    assumptions: strArray(data.assumptions, 8),
    confidence: Math.round(confidence),
    source: str(data.source, 'rules', 16),
  };
}

/* ------------------------------------------------------------------ */
/* Proposal drafting                                                   */
/* ------------------------------------------------------------------ */

export function buildProposal(analysis, context = {}) {
  const { type = 'website', complexity = 'standard', currency = 'GBP', rate = 0 } = context;
  const { hours, cost, phaseCount } = calculateTotals(analysis, rate);
  const weeks = Math.max(1, Math.ceil(hours / 20));
  const typeLabel = PROJECT_TYPES[type]?.label || 'project';
  const levelLabel = COMPLEXITY[complexity]?.label || 'standard';
  const risks = Array.isArray(analysis?.risks) ? analysis.risks : [];
  const questions = Array.isArray(analysis?.questions) ? analysis.questions : [];
  const milestones = Array.isArray(analysis?.milestones) ? analysis.milestones : [];
  const topRisks = risks.filter((risk) => risk.severity === 'high').slice(0, 3);

  return [
    `# Proposal — ${analysis?.title || 'Project'}`,
    '',
    `**Prepared for:** [Client Name]  `,
    `**Prepared by:** [Your Name / Agency]  `,
    `**Date:** ${new Date().toLocaleDateString()}`,
    '',
    '## Understanding',
    '',
    analysis?.summary || 'Thank you for sharing your brief. We have reviewed your requirements and prepared the outline below.',
    '',
    `You are looking for a ${levelLabel.toLowerCase()} ${typeLabel.toLowerCase()} delivered through ${phaseCount} clearly defined phases. Our approach protects your budget by validating assumptions early and locking deliverables at every stage.`,
    '',
    '## Our Approach',
    '',
    ...milestones.map((phase, index) => `${index + 1}. **${phase.name}** (${formatHours(phase.hours)}) — ${(phase.deliverables || []).join(', ') || 'agreed deliverables'}.`),
    '',
    '## Investment',
    '',
    `The estimated effort is **${formatHours(hours)}** at **${formatMoney(rate, currency)}/hour**, giving a total of **${formatMoney(cost, currency)}**. At a focused 20 hours per week, the indicative timeline is **${weeks} week${weeks === 1 ? '' : 's'}**.`,
    '',
    '| Phase | Effort | Investment |',
    '| --- | ---: | ---: |',
    ...milestones.map((phase) => `| ${phase.name} | ${formatHours(phase.hours)} | ${formatMoney((Number(phase.hours) || 0) * (Number(rate) || 0), currency)} |`),
    '',
    `**Total: ${formatMoney(cost, currency)}**`,
    '',
    '## Points to Confirm',
    '',
    ...(topRisks.length ? topRisks.map((risk) => `- ${risk.title}: ${risk.detail}`) : ['- No critical risks identified in the brief.']),
    '',
    ...(questions.length ? ['### Questions for you', '', ...questions.map((q) => `- ${q}`), ''] : []),
    '## Why Work With Us',
    '',
    '- Fixed, transparent phase pricing — no surprise invoices.',
    '- Clear deliverables and review gates at every milestone.',
    '- Direct communication and a documented handover at launch.',
    '',
    '## Next Steps',
    '',
    '1. Confirm the questions above so we can lock the scope.',
    '2. Sign off the quote and pay the agreed deposit to reserve the delivery slot.',
    '3. Kick off with a short discovery call and shared project board.',
    '',
    `This proposal is valid for 14 days. Third-party licences, hosting and advertising costs are excluded unless explicitly included.`,
  ].join('\n');
}

/* ------------------------------------------------------------------ */
/* Derived values                                                      */
/* ------------------------------------------------------------------ */

export function calculateTotals(analysis, rate) {
  const milestones = Array.isArray(analysis?.milestones) ? analysis.milestones : [];
  const hours = milestones.reduce((sum, phase) => sum + (Number(phase?.hours) || 0), 0);
  const safeRate = Math.max(0, Number(rate) || 0);
  return { hours: Math.round(hours * 10) / 10, cost: hours * safeRate, phaseCount: milestones.length };
}

export function formatMoney(amount, currency) {
  const symbol = CURRENCIES[currency]?.symbol || currency;
  const maximumFractionDigits = currency === 'PKR' ? 0 : 2;
  return `${symbol}${Number(amount || 0).toLocaleString('en-US', { maximumFractionDigits, minimumFractionDigits: currency === 'PKR' ? 0 : 0 })}`;
}

export function formatHours(hours) {
  return `${Number(hours || 0).toLocaleString('en-US', { maximumFractionDigits: 1 })}h`;
}

export function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}
