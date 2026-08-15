import 'dotenv/config';

import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

app.use(express.json({ limit: '10kb', type: 'application/json' }));

const checkoutRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Trop de tentatives. Réessayez dans quelques minutes.' },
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
      success_url: `${siteUrl}/?donation=return&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/?donation=cancelled`,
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