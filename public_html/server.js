import 'dotenv/config';

import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import Stripe from 'stripe';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const port = Number(process.env.PORT || 4173);
const siteUrl = String(process.env.SITE_URL || `http://localhost:${port}`).replace(/\/$/, '');
const stripeSecretKey = String(process.env.STRIPE_SECRET_KEY || '');
const stripeWebhookSecret = String(process.env.STRIPE_WEBHOOK_SECRET || '');
const hasStripeSecretKey = /^sk_(?:test|live)_/.test(stripeSecretKey) && !stripeSecretKey.includes('replace_with');
const stripe = hasStripeSecretKey ? new Stripe(stripeSecretKey) : null;
const isLocalDevelopment = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(siteUrl);
const developmentConnectSources = isLocalDevelopment
  ? [
      'http://localhost:3001',
      'http://127.0.0.1:3001',
      'http://localhost:3002',
      'http://127.0.0.1:3002',
      'http://localhost:4100',
    ]
  : [];

const supportedCardCurrencies = new Set(['eur', 'usd', 'gbp']);
const bankTransferCurrencies = new Set(['eur']);
const maximumDonationAmount = 100000;
const donationFrequencies = new Set(['one_time', 'weekly', 'monthly']);
const chatGroups = new Map([
  ['climat', { id: 'climat', name: 'Climat et biodiversité', description: 'Transition écologique, ressources, mobilité et protection du vivant.' }],
  ['justice-sociale', { id: 'justice-sociale', name: 'Justice sociale', description: 'Inégalités, solidarité, travail, logement et inclusion.' }],
  ['democratie', { id: 'democratie', name: 'Démocratie et citoyenneté', description: 'Participation, institutions, libertés publiques et vie collective.' }],
  ['education-sante', { id: 'education-sante', name: 'Éducation et santé', description: 'Accès aux savoirs, prévention, soins et bien-être.' }],
  ['numerique', { id: 'numerique', name: 'Numérique et société', description: 'Intelligence artificielle, données, médias et souveraineté numérique.' }],
]);
const chatMessages = new Map([...chatGroups.keys()].map((id) => [id, []]));
const chatStreams = new Map();
const siteAssistantContext = `Tu es un assistant officiel de Bouddha & Co et de son espace citoyen 99 %.
Réponds en français, avec un ton clair, bienveillant et concret. Tu connais l'organisation du site :
- Bouddha & Co (/) est l'accueil principal consacré aux histoires, chroniques, personnages, auteurs et autrices.
- Les membres disposent d'un badge public personnalisable avec avatar, présentation, images et histoires partagées.
- Les manuscrits sont proposés par les membres puis validés avant publication. Un auteur peut supprimer son propre contenu ; le super-administrateur peut modérer tout contenu offensant.
- Les dons servent à soutenir le projet et sont traités avec Stripe. Le site n'impose pas d'abonnement pour accéder à ses rubriques.
- L'espace 99 % (/99/) réunit le programme participatif, un forum riche, un chat instantané par groupes d'enjeux sociétaux, les profils et les outils IA.
- Le forum permet la mise en page, les fichiers et médias, les réactions et la mise en avant des idées en créditant leur auteur ou autrice.
- Le chat propose notamment les groupes climat et biodiversité, justice sociale, démocratie et citoyenneté, éducation et santé, numérique et société.
- La page Outils (/99/ia.html) permet de choisir ChatGPT, Gemini, Claude ou Grok.
N'invente jamais l'état d'un compte, d'un don, d'une publication ou d'une connexion. Si une information n'est pas dans le contexte public fourni, dis-le. Ne demande jamais de mot de passe ni de clé API. Quand c'est utile, indique précisément la page du site à ouvrir.`;
const aiProviderConfig = {
  openai: {
    name: 'ChatGPT',
    key: String(process.env.OPENAI_API_KEY || ''),
    endpoint: 'https://api.openai.com/v1/chat/completions',
    accountUrl: 'https://chatgpt.com/',
    developerUrl: 'https://platform.openai.com/api-keys',
    signInMethods: ['E-mail', 'Google', 'Microsoft', 'Apple'],
    models: [
      { id: 'gpt-5.1', name: 'GPT-5.1', capabilities: ['conversation', 'raisonnement', 'code', 'vision'] },
      { id: 'gpt-5-mini', name: 'GPT-5 mini', capabilities: ['conversation', 'rapidite', 'code', 'vision'] },
      { id: 'gpt-5-nano', name: 'GPT-5 nano', capabilities: ['conversation', 'rapidite'] },
    ],
  },
  anthropic: {
    name: 'Claude',
    key: String(process.env.ANTHROPIC_API_KEY || ''),
    endpoint: 'https://api.anthropic.com/v1/messages',
    accountUrl: 'https://claude.ai/',
    developerUrl: 'https://console.anthropic.com/settings/keys',
    signInMethods: ['E-mail', 'Google', 'Apple'],
    models: [
      { id: 'claude-opus-4-1-20250805', name: 'Claude Opus 4.1', capabilities: ['conversation', 'raisonnement', 'code', 'vision', 'documents'] },
      { id: 'claude-sonnet-4-20250514', name: 'Claude Sonnet 4', capabilities: ['conversation', 'raisonnement', 'code', 'vision', 'documents'] },
      { id: 'claude-3-5-haiku-latest', name: 'Claude Haiku', capabilities: ['conversation', 'rapidite', 'documents'] },
    ],
  },
  xai: {
    name: 'Grok',
    key: String(process.env.XAI_API_KEY || ''),
    endpoint: 'https://api.x.ai/v1/chat/completions',
    accountUrl: 'https://grok.com/',
    developerUrl: 'https://console.x.ai/',
    signInMethods: ['Compte xAI', 'Google', 'Apple', 'Compte X'],
    models: [
      { id: 'grok-4.3', name: 'Grok 4.3', capabilities: ['conversation', 'raisonnement', 'code', 'vision', 'actualite'] },
      { id: 'grok-build-0.1', name: 'Grok Build', capabilities: ['code', 'raisonnement'] },
    ],
  },
  google: {
    name: 'Gemini',
    key: String(process.env.GEMINI_API_KEY || ''),
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    accountUrl: 'https://gemini.google.com/',
    developerUrl: 'https://aistudio.google.com/apikey',
    signInMethods: ['Compte Google', 'OAuth Google pour l’API'],
    models: [
      { id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash', capabilities: ['conversation', 'rapidite', 'code', 'vision', 'documents'] },
      { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', capabilities: ['conversation', 'raisonnement', 'code', 'vision', 'documents'] },
    ],
  },
};

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      connectSrc: ["'self'", ...developmentConnectSources],
      fontSrc: ["'self'", 'data:'],
      formAction: ["'self'"],
      frameAncestors: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://images.unsplash.com'],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      upgradeInsecureRequests: siteUrl.startsWith('https://') ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));

function getStripeClient() {
  if (!stripe) {
    const error = new Error('Stripe n’est pas encore configuré sur ce serveur.');
    error.statusCode = 503;
    throw error;
  }
  return stripe;
}

function toMinorUnits(value) {
  const amountText = String(value ?? '').trim().replace(',', '.');
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(amountText)) return null;

  const amount = Number(amountText);
  if (!Number.isFinite(amount) || amount < 1 || amount > maximumDonationAmount) return null;

  const minorUnits = Math.round(amount * 100);
  return Number.isSafeInteger(minorUnits) ? minorUnits : null;
}

function normalizeDonationRequest(payload = {}) {
  const paymentMethod = String(payload.paymentMethod || '').trim();
  const frequency = String(payload.frequency || 'one_time').trim();
  const recurringConsent = payload.recurringConsent === true || String(payload.recurringConsent || '').trim().toLowerCase() === 'true';
  const currency = String(payload.currency || '').trim().toLowerCase();
  const email = String(payload.email || '').trim().toLowerCase();
  const amount = toMinorUnits(payload.amount);

  if (!['card', 'bank_transfer'].includes(paymentMethod)) {
    return { error: 'Le moyen de paiement est invalide.' };
  }

  if (!donationFrequencies.has(frequency)) {
    return { error: 'La fréquence du don est invalide.' };
  }

  if (!supportedCardCurrencies.has(currency)) {
    return { error: 'Cette devise n’est pas disponible.' };
  }

  if (paymentMethod === 'bank_transfer' && !bankTransferCurrencies.has(currency)) {
    return { error: 'Le virement bancaire est actuellement disponible en EUR uniquement.' };
  }

  if (paymentMethod === 'bank_transfer' && frequency !== 'one_time') {
    return { error: 'Le virement bancaire est disponible uniquement pour les dons ponctuels.' };
  }

  if (frequency !== 'one_time' && !recurringConsent) {
    return { error: 'Le consentement au don récurrent est requis.' };
  }

  if (!amount) {
    return { error: `Saisissez un don compris entre 1 et ${maximumDonationAmount.toLocaleString('fr-FR')}.` };
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'L’adresse e-mail est invalide.' };
  }

  if (paymentMethod === 'bank_transfer' && !email) {
    return { error: 'Une adresse e-mail est requise pour recevoir les instructions de virement.' };
  }

  return { amount, currency, email, paymentMethod, frequency, recurringConsent };
}

function createDonationLineItem(amount, currency, frequency = 'one_time') {
  const isRecurring = frequency !== 'one_time';
  return [{
    price_data: {
      currency,
      product_data: {
        name: isRecurring ? 'Soutien récurrent à Bouddha & Co' : 'Don à Bouddha & Co',
        description: isRecurring
          ? `Soutien ${frequency === 'weekly' ? 'hebdomadaire' : 'mensuel'} à la création et aux aventures de Bouddha & Co.`
          : 'Soutien ponctuel à la création et aux aventures de Bouddha & Co.',
      },
      unit_amount: amount,
      ...(isRecurring ? {
        recurring: { interval: frequency === 'weekly' ? 'week' : 'month' },
      } : {}),
    },
    quantity: 1,
  }];
}

function logDonationEvent(event) {
  const session = event.data?.object;
  if (!session || session.object !== 'checkout.session') return;

  console.info('Stripe donation event', {
    eventType: event.type,
    sessionId: session.id,
    paymentStatus: session.payment_status,
    amountTotal: session.amount_total,
    currency: session.currency,
    frequency: session.metadata?.donation_frequency || 'one_time',
  });
}

app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), (request, response) => {
  if (!stripe || !stripeWebhookSecret) {
    return response.status(503).send('Webhook Stripe non configuré.');
  }

  const signature = request.headers['stripe-signature'];
  if (!signature) return response.status(400).send('Signature Stripe manquante.');

  try {
    const event = stripe.webhooks.constructEvent(request.body, signature, stripeWebhookSecret);
    if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) {
      logDonationEvent(event);
    }
    return response.json({ received: true });
  } catch (error) {
    console.warn('Stripe webhook rejected', { message: error.message });
    return response.status(400).send('Signature Stripe invalide.');
  }
});

app.post('/api/99/forum/uploads', express.raw({ type: 'application/octet-stream', limit: '50mb' }), async (request, response) => {
  const rawName = String(request.headers['x-file-name'] || 'fichier');
  const originalName = (() => { try { return decodeURIComponent(rawName); } catch { return rawName; } })().slice(0, 180);
  const mimeType = String(request.headers['x-file-type'] || 'application/octet-stream').slice(0, 120);
  if (!Buffer.isBuffer(request.body) || !request.body.length) return response.status(400).json({ error: 'Le fichier est vide.' });
  const originalExtension = path.extname(originalName).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 12);
  const storedName = `${Date.now()}-${randomUUID()}${originalExtension}`;
  const uploadDirectory = path.join(__dirname, 'uploads', 'forum');
  try {
    await mkdir(uploadDirectory, { recursive: true });
    await writeFile(path.join(uploadDirectory, storedName), request.body, { flag: 'wx' });
    return response.status(201).json({ url: `/uploads/forum/${storedName}`, downloadUrl: `/uploads/forum/${storedName}?download=1&name=${encodeURIComponent(originalName || 'fichier')}`, name: originalName || 'fichier', type: mimeType, size: request.body.length });
  } catch (error) {
    console.warn('Forum upload failed', { message: error.message });
    return response.status(500).json({ error: 'Impossible d’enregistrer ce fichier.' });
  }
});

app.get('/uploads/forum/:fileName', (request, response) => {
  const fileName = String(request.params.fileName || '');
  if (!/^[0-9]+-[0-9a-f-]{36}(?:\.[a-z0-9]{1,11})?$/i.test(fileName)) return response.status(404).send('Fichier introuvable.');
  const filePath = path.join(__dirname, 'uploads', 'forum', fileName);
  if (request.query.download === '1') {
    const requestedName = String(request.query.name || 'piece-jointe').replace(/[\r\n"\\/]/g, '_').slice(0, 180);
    return response.download(filePath, requestedName);
  }
  return response.sendFile(filePath);
});

app.use(express.json({ limit: '64kb', type: 'application/json' }));

const checkoutRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Trop de tentatives. Réessayez dans quelques minutes.' },
});

const chatWriteRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Trop de messages. Patientez quelques instants.' },
});

const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 12,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Trop de demandes IA. Patientez une minute.' },
});

app.get('/api/99/ai/catalog', (request, response) => {
  const providers = Object.entries(aiProviderConfig).map(([id, provider]) => ({
    id,
    name: provider.name,
    configured: Boolean(provider.key),
    accountUrl: provider.accountUrl,
    developerUrl: provider.developerUrl,
    signInMethods: provider.signInMethods,
    models: provider.models,
  }));
  return response.json({ providers });
});

app.post('/api/99/ai/chat', aiRateLimiter, async (request, response) => {
  const providerId = String(request.body?.provider || '');
  const model = String(request.body?.model || '');
  const prompt = String(request.body?.prompt || '').trim().slice(0, 12000);
  const siteSnapshot = String(request.body?.siteContext || '').trim().slice(0, 20000);
  const messages = Array.isArray(request.body?.messages)
    ? request.body.messages.slice(-12).map((item) => ({
        role: item?.role === 'assistant' ? 'assistant' : 'user',
        content: String(item?.content || '').trim().slice(0, 12000),
      })).filter((item) => item.content)
    : [];
  const provider = aiProviderConfig[providerId];
  if (!provider) return response.status(400).json({ error: 'Fournisseur IA inconnu.' });
  if (!provider.models.some((candidate) => candidate.id === model)) return response.status(400).json({ error: 'Modèle IA indisponible.' });
  if (!prompt) return response.status(400).json({ error: 'Écrivez une demande avant de l’envoyer.' });
  if (!provider.key) return response.status(503).json({ error: `${provider.name} n’est pas encore configuré sur le serveur.` });

  try {
    const isAnthropic = providerId === 'anthropic';
    const isGemini = providerId === 'google';
    const assistantContext = siteSnapshot
      ? `${siteAssistantContext}\n\nVoici un aperçu du contenu public actuellement visible sur le site :\n${siteSnapshot}`
      : siteAssistantContext;
    const openAiMessages = [{ role: 'system', content: assistantContext }, ...(messages.length ? messages : [{ role: 'user', content: prompt }])];
    const geminiMessages = (messages.length ? messages : [{ role: 'user', content: prompt }]).map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.content }],
    }));
    const endpoint = isGemini ? `${provider.endpoint}/${encodeURIComponent(model)}:generateContent` : provider.endpoint;
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: isAnthropic
        ? { 'content-type': 'application/json', 'x-api-key': provider.key, 'anthropic-version': '2023-06-01' }
        : isGemini
          ? { 'content-type': 'application/json', 'x-goog-api-key': provider.key }
          : { 'content-type': 'application/json', authorization: `Bearer ${provider.key}` },
      body: JSON.stringify(isAnthropic
        ? { model, system: assistantContext, max_tokens: 1800, messages: messages.length ? messages : [{ role: 'user', content: prompt }] }
        : isGemini
          ? { systemInstruction: { parts: [{ text: assistantContext }] }, contents: geminiMessages, generationConfig: { maxOutputTokens: 1800 } }
          : { model, messages: openAiMessages, ...(providerId === 'openai' ? { max_completion_tokens: 1800 } : { max_tokens: 1800 }) }),
      signal: AbortSignal.timeout(90000),
    });
    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.warn('AI provider request rejected', { provider: providerId, status: upstream.status, type: payload?.error?.type });
      return response.status(502).json({ error: `La demande à ${provider.name} a échoué. Vérifiez la clé, le crédit et l’accès au modèle.` });
    }
    const answer = isAnthropic
      ? payload.content?.filter((item) => item.type === 'text').map((item) => item.text).join('\n')
      : isGemini
        ? payload.candidates?.[0]?.content?.parts?.map((item) => item.text || '').join('\n')
        : payload.choices?.[0]?.message?.content;
    if (!answer) return response.status(502).json({ error: `${provider.name} n’a retourné aucun texte.` });
    return response.json({ answer, provider: provider.name, model });
  } catch (error) {
    console.warn('AI provider unavailable', { provider: providerId, message: error.message });
    return response.status(502).json({ error: `${provider.name} est momentanément inaccessible.` });
  }
});

function normalizeChatText(value, maximumLength) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, maximumLength);
}

function broadcastChatMessage(groupId, message) {
  const payload = `event: message\ndata: ${JSON.stringify(message)}\n\n`;
  (chatStreams.get(groupId) || new Set()).forEach((stream) => stream.write(payload));
}

app.get('/api/99/chat/groups', (request, response) => {
  return response.json({ groups: [...chatGroups.values()] });
});

app.post('/api/99/chat/groups', chatWriteRateLimiter, (request, response) => {
  const name = normalizeChatText(request.body?.name, 70);
  const description = normalizeChatText(request.body?.description, 220);
  if (name.length < 3) return response.status(400).json({ error: 'Le nom du groupe doit contenir au moins 3 caractères.' });

  const baseId = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'groupe';
  let id = baseId;
  let suffix = 2;
  while (chatGroups.has(id)) id = `${baseId}-${suffix++}`;
  const group = { id, name, description: description || 'Groupe de discussion citoyenne.' };
  chatGroups.set(id, group);
  chatMessages.set(id, []);
  return response.status(201).json({ group });
});

app.get('/api/99/chat/groups/:groupId/messages', (request, response) => {
  const groupId = String(request.params.groupId || '');
  if (!chatGroups.has(groupId)) return response.status(404).json({ error: 'Groupe introuvable.' });
  return response.json({ messages: chatMessages.get(groupId) || [] });
});

app.post('/api/99/chat/groups/:groupId/messages', chatWriteRateLimiter, (request, response) => {
  const groupId = String(request.params.groupId || '');
  if (!chatGroups.has(groupId)) return response.status(404).json({ error: 'Groupe introuvable.' });
  const author = normalizeChatText(request.body?.author, 40);
  const text = normalizeChatText(request.body?.message, 1200);
  if (!author || !text) return response.status(400).json({ error: 'Le nom et le message sont requis.' });

  const message = { id: randomUUID(), groupId, author, text, createdAt: new Date().toISOString(), likes: [] };
  const messages = chatMessages.get(groupId) || [];
  messages.push(message);
  if (messages.length > 200) messages.splice(0, messages.length - 200);
  chatMessages.set(groupId, messages);
  broadcastChatMessage(groupId, message);
  return response.status(201).json({ message });
});

app.post('/api/99/chat/groups/:groupId/messages/:messageId/like', chatWriteRateLimiter, (request, response) => {
  const groupId = String(request.params.groupId || '');
  const messageId = String(request.params.messageId || '');
  const voterId = normalizeChatText(request.body?.voterId, 100);
  if (!chatGroups.has(groupId)) return response.status(404).json({ error: 'Groupe introuvable.' });
  if (!voterId) return response.status(400).json({ error: 'Identifiant de vote requis.' });
  const message = (chatMessages.get(groupId) || []).find((item) => item.id === messageId);
  if (!message) return response.status(404).json({ error: 'Message introuvable.' });
  message.likes = Array.isArray(message.likes) ? message.likes : [];
  const liked = !message.likes.includes(voterId);
  message.likes = liked ? [...message.likes, voterId] : message.likes.filter((id) => id !== voterId);
  const reaction = { messageId, groupId, likes: message.likes.length, liked, voterId };
  const payload = `event: reaction\ndata: ${JSON.stringify(reaction)}\n\n`;
  (chatStreams.get(groupId) || new Set()).forEach((stream) => stream.write(payload));
  return response.json(reaction);
});

app.delete('/api/99/chat/groups/:groupId/messages/:messageId', chatWriteRateLimiter, (request, response) => {
  const groupId = String(request.params.groupId || '');
  const messageId = String(request.params.messageId || '');
  const requester = normalizeChatText(request.body?.requester, 40).toLocaleLowerCase('fr-FR');
  const isSuperAdmin = request.body?.isSuperAdmin === true;
  const messages = chatMessages.get(groupId) || [];
  const messageIndex = messages.findIndex((item) => item.id === messageId);
  if (messageIndex < 0) return response.status(404).json({ error: 'Message introuvable.' });
  const message = messages[messageIndex];
  if (!isSuperAdmin && requester !== String(message.author || '').trim().toLocaleLowerCase('fr-FR')) {
    return response.status(403).json({ error: 'Vous pouvez supprimer uniquement vos propres messages.' });
  }
  messages.splice(messageIndex, 1);
  chatMessages.set(groupId, messages);
  const payload = `event: deletion\ndata: ${JSON.stringify({ groupId, messageId })}\n\n`;
  (chatStreams.get(groupId) || new Set()).forEach((stream) => stream.write(payload));
  return response.json({ deleted: true, messageId });
});

app.get('/api/99/chat/featured', (request, response) => {
  const featured = [];
  chatMessages.forEach((messages, groupId) => {
    const group = chatGroups.get(groupId);
    messages.forEach((message) => featured.push({
      type: 'chat',
      id: message.id,
      groupId,
      groupName: group?.name || 'Chat',
      author: message.author,
      text: message.text,
      likes: Array.isArray(message.likes) ? message.likes.length : 0,
      createdAt: message.createdAt,
    }));
  });
  featured.sort((a, b) => b.likes - a.likes || new Date(b.createdAt) - new Date(a.createdAt));
  return response.json({ featured: featured.filter((item) => item.likes > 0).slice(0, 12) });
});

app.get('/api/99/chat/groups/:groupId/stream', (request, response) => {
  const groupId = String(request.params.groupId || '');
  if (!chatGroups.has(groupId)) return response.status(404).end();

  response.setHeader('Content-Type', 'text/event-stream');
  response.setHeader('Cache-Control', 'no-cache, no-transform');
  response.setHeader('Connection', 'keep-alive');
  response.flushHeaders();
  response.write(`event: connected\ndata: ${JSON.stringify({ groupId })}\n\n`);

  const streams = chatStreams.get(groupId) || new Set();
  streams.add(response);
  chatStreams.set(groupId, streams);
  const heartbeat = setInterval(() => response.write(': heartbeat\n\n'), 25000);
  request.on('close', () => {
    clearInterval(heartbeat);
    streams.delete(response);
    if (!streams.size) chatStreams.delete(groupId);
  });
});

app.post('/api/donations/checkout-session', checkoutRateLimiter, async (request, response) => {
  const donation = normalizeDonationRequest(request.body);
  if (donation.error) return response.status(400).json({ error: donation.error });

  try {
    const stripeClient = getStripeClient();
    const isRecurring = donation.frequency !== 'one_time';
    const commonSessionData = {
      mode: isRecurring ? 'subscription' : 'payment',
      line_items: createDonationLineItem(donation.amount, donation.currency, donation.frequency),
      submit_type: 'donate',
      locale: 'fr',
      success_url: `${siteUrl}${request.body?.returnPath === '/99/' ? '/99/' : '/'}?donation=return&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}${request.body?.returnPath === '/99/' ? '/99/' : '/'}?donation=cancelled`,
      metadata: {
        purpose: 'donation',
        payment_method_choice: donation.paymentMethod,
        donation_frequency: donation.frequency,
        recurring_consent: String(donation.recurringConsent),
      },
    };

    let session;
    if (donation.paymentMethod === 'card') {
      session = await stripeClient.checkout.sessions.create({
        ...commonSessionData,
        payment_method_types: ['card'],
        customer_email: donation.email || undefined,
        ...(isRecurring ? {
          subscription_data: {
            metadata: {
              purpose: 'donation',
              donation_frequency: donation.frequency,
              recurring_consent: String(donation.recurringConsent),
            },
          },
        } : {}),
      });
    } else {
      const customer = await stripeClient.customers.create({
        email: donation.email,
        metadata: { purpose: 'donation' },
      });
      session = await stripeClient.checkout.sessions.create({
        ...commonSessionData,
        customer: customer.id,
        payment_method_types: ['customer_balance'],
        payment_method_options: {
          customer_balance: {
            funding_type: 'bank_transfer',
            bank_transfer: {
              type: 'eu_bank_transfer',
              eu_bank_transfer: { country: 'FR' },
            },
          },
        },
      });
    }

    if (!session.url) throw new Error('Stripe n’a pas retourné d’URL de paiement.');
    return response.status(201).json({ url: session.url });
  } catch (error) {
    const statusCode = error.statusCode || 502;
    console.error('Unable to create Stripe Checkout session', {
      statusCode,
      type: error.type,
      message: error.message,
    });
    return response.status(statusCode).json({
      error: statusCode === 503
        ? 'Les dons Stripe ne sont pas encore configurés.'
        : 'Le paiement sécurisé est momentanément indisponible. Réessayez plus tard.',
    });
  }
});

app.get('/api/donations/checkout-session/:sessionId', checkoutRateLimiter, async (request, response) => {
  const sessionId = String(request.params.sessionId || '');
  if (!/^cs_(test|live)_[A-Za-z0-9_]+$/.test(sessionId)) {
    return response.status(400).json({ error: 'Identifiant de paiement invalide.' });
  }

  try {
    const session = await getStripeClient().checkout.sessions.retrieve(sessionId);
    return response.json({
      status: session.status,
      paymentStatus: session.payment_status,
      amountTotal: session.amount_total,
      currency: session.currency,
      paymentMethod: session.metadata?.payment_method_choice || '',
      frequency: session.metadata?.donation_frequency || 'one_time',
      mode: session.mode,
    });
  } catch (error) {
    console.warn('Unable to retrieve Stripe Checkout session', { type: error.type, message: error.message });
    return response.status(404).json({ error: 'Paiement introuvable.' });
  }
});

app.post('/api/donations/checkout-session/:sessionId/customer-portal', checkoutRateLimiter, async (request, response) => {
  const sessionId = String(request.params.sessionId || '');
  if (!/^cs_(test|live)_[A-Za-z0-9_]+$/.test(sessionId)) {
    return response.status(400).json({ error: 'Identifiant d’abonnement invalide.' });
  }

  try {
    const stripeClient = getStripeClient();
    const session = await stripeClient.checkout.sessions.retrieve(sessionId);
    const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;

    if (session.mode !== 'subscription' || session.payment_status !== 'paid' || !customerId) {
      return response.status(400).json({ error: 'Cet abonnement n’est pas encore disponible dans le portail Stripe.' });
    }

    const portalSession = await stripeClient.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${siteUrl}/?donation=portal`,
    });

    if (!portalSession.url) throw new Error('Stripe n’a pas retourné d’URL de portail client.');
    return response.json({ url: portalSession.url });
  } catch (error) {
    const statusCode = error.statusCode || 502;
    console.warn('Unable to create Stripe customer portal session', {
      statusCode,
      type: error.type,
      message: error.message,
    });
    return response.status(statusCode).json({
      error: statusCode === 503
        ? 'La gestion Stripe n’est pas encore configurée.'
        : 'La gestion du don est momentanément indisponible. Réessayez plus tard.',
    });
  }
});

app.use((request, response, next) => {
  const restrictedPaths = new Set(['/server.js', '/package.json', '/package-lock.json', '/.env', '/.env.example']);
  if (restrictedPaths.has(request.path) || request.path.startsWith('/node_modules/') || request.path.startsWith('/.git/')) {
    return response.status(404).type('text/plain').send('Page introuvable.');
  }
  return next();
});

if (isLocalDevelopment && process.env.ACCESSIBILITY_AUDIT === 'true') {
  app.get('/__audit/axe.min.js', (request, response) => {
    response.type('application/javascript').sendFile(path.join(__dirname, 'node_modules', 'axe-core', 'axe.min.js'));
  });
}

app.use(express.static(__dirname, {
  dotfiles: 'deny',
  extensions: ['html'],
  index: 'index.html',
  maxAge: '1h',
  setHeaders(response, filePath) {
    if (filePath.endsWith('.html')) response.setHeader('Cache-Control', 'no-cache');
  },
}));

app.use((request, response) => {
  response.status(404).type('text/plain').send('Page introuvable.');
});

app.listen(port, () => {
  console.info(`Bouddha & Co available at ${siteUrl}`);
  if (!stripe) {
    console.warn('Stripe is not configured. Static pages work, but donations are disabled.');
  }
});
