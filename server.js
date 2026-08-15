const express = require('express');
const cors = require('cors');
const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');

const app = express();
const port = Number(process.env.PORT || 3001);
const frontendBaseUrl = process.env.FRONTEND_URL || 'http://localhost:8001';
const staticRoot = path.join(__dirname, 'public_html');
const manuscriptsStorePath = path.join(__dirname, 'manuscripts.json');
const manuscriptUploadsRoot = path.join(staticRoot, 'uploads', 'manuscripts');

const resetStore = new Map();

app.use(cors({
  origin: [
    'http://localhost:8001',
    'http://127.0.0.1:8001',
    'http://localhost:3001',
    'http://127.0.0.1:3001',
    'http://localhost:8002',
    'http://127.0.0.1:8002',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:8080',
    'http://127.0.0.1:8080',
  ],
  credentials: true,
  methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.static(staticRoot));

function normalizeEmail(email = '') {
  return String(email || '').trim().toLowerCase();
}

function readManuscripts() {
  try {
    const data = JSON.parse(fs.readFileSync(manuscriptsStorePath, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function writeManuscripts(manuscripts) {
  const tempPath = `${manuscriptsStorePath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(manuscripts, null, 2), 'utf8');
  fs.renameSync(tempPath, manuscriptsStorePath);
}

function createManuscriptId() {
  return `story-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getSafeManuscriptId(value = '') {
  const id = String(value || '').trim();
  return /^[a-zA-Z0-9_-]{1,96}$/.test(id) ? id : '';
}

function removeManuscriptUploads(manuscript = {}) {
  const manuscriptId = getSafeManuscriptId(manuscript.id);
  if (!manuscriptId) return;

  const uploadDirectory = path.join(manuscriptUploadsRoot, manuscriptId);
  if (!uploadDirectory.startsWith(`${manuscriptUploadsRoot}${path.sep}`)) return;
  fs.rmSync(uploadDirectory, { recursive: true, force: true });
}

function normalizeManuscript(input = {}) {
  const title = String(input.title || '').trim().slice(0, 160);
  const author = String(input.author || '').trim().slice(0, 80);
  const pages = Array.isArray(input.pages)
    ? input.pages.filter((page) => typeof page === 'string' && page).slice(0, 48)
    : [];

  if (!title || !pages.length) return null;

  return {
    id: String(input.id || createManuscriptId()).trim(),
    author: author || 'Invité',
    email: normalizeEmail(input.email || ''),
    title,
    summary: String(input.summary || '').trim().slice(0, 2000),
    fileCount: Number(input.fileCount || pages.length),
    files: Array.isArray(input.files) ? input.files.filter(Boolean).slice(0, 48) : pages.map((_, index) => `page-${index + 1}`),
    pages,
    front: String(input.front || pages[0] || ''),
    firstCover: String(input.firstCover || pages[0] || ''),
    lastCover: String(input.lastCover || pages[pages.length - 1] || ''),
    submittedAt: String(input.submittedAt || new Date().toISOString()),
    likes: Number(input.likes || 0),
    dislikes: Number(input.dislikes || 0),
    score: Number(input.score || 0),
    updatedAt: new Date().toISOString(),
  };
}

function generateCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function generateToken() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getTransporter() {
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }

  return nodemailer.createTransport({
    host: 'smtp.ethereal.email',
    port: 587,
    secure: false,
    auth: {
      user: 'noreply@bouddhaandco.fr',
      pass: 'bouddha-demo',
    },
  });
}

async function sendResetEmail(email, code, token) {
  const transporter = await getTransporter();
  const resetUrl = `${frontendBaseUrl}/reset-password.html?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;

  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM || 'Bouddha & Co <noreply@bouddhaandco.fr>',
    to: email,
    subject: 'Réinitialisation de votre mot de passe',
    html: `
      <div style="font-family: Arial, sans-serif; background:#f6f1ea; padding:32px; color:#1b1b1b;">
        <div style="max-width:640px; margin:0 auto; background:#fff; border-radius:18px; overflow:hidden; box-shadow:0 18px 48px rgba(28,24,20,.08);">
          <div style="padding:22px 28px; background:linear-gradient(135deg,#1d1b1a,#3c2b2a); color:#f8f2ea; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; font-size:12px;">
            Bouddha & Co
          </div>
          <div style="padding:32px 28px;">
            <p style="margin:0 0 14px; font-size:14px; color:#544b45;">Bonjour,</p>
            <h2 style="margin:0 0 16px; font-size:28px; color:#201d1b;">Réinitialisation de votre mot de passe</h2>
            <p style="margin:0 0 16px; color:#544b45; line-height:1.6;">
              Vous avez demandé une réinitialisation de votre mot de passe sur Bouddha & Co.
            </p>
            <div style="margin:24px 0; padding:18px 20px; border-radius:12px; background:#f4ebe3; border:1px solid #e9d7c5; text-align:center;">
              <div style="font-size:12px; text-transform:uppercase; letter-spacing:0.12em; color:#6d5a50; margin-bottom:8px;">Code de sécurité</div>
              <div style="font-size:34px; font-weight:700; letter-spacing:0.18em; color:#231f1d;">${code}</div>
            </div>
            <p style="margin:0 0 18px; color:#544b45; line-height:1.6;">
              Pour continuer, cliquez sur le bouton ci-dessous et utilisez ce code pour valider le nouveau mot de passe :
            </p>
            <div style="text-align:center; margin:28px 0;">
              <a href="${resetUrl}" style="display:inline-block; padding:14px 22px; border-radius:999px; background:#201d1b; color:#fff; text-decoration:none; font-weight:700;">Réinitialiser mon mot de passe</a>
            </div>
            <p style="margin:0; color:#544b45; line-height:1.6;">
              Si le bouton ne fonctionne pas, ouvrez ce lien :<br>
              <a href="${resetUrl}" style="color:#201d1b; word-break:break-all;">${resetUrl}</a>
            </p>
            <p style="margin-top:24px; color:#544b45; line-height:1.6;">
              Ce code et ce lien sont valables pendant 1 heure.
            </p>
          </div>
          <div style="padding:18px 28px 30px; color:#786d66; font-size:13px;">
            Merci pour votre confiance,<br>
            L’équipe Bouddha & Co
          </div>
        </div>
      </div>
    `,
    text: `Bonjour,

Vous avez demandé une réinitialisation de votre mot de passe sur Bouddha & Co.

Code de sécurité : ${code}

Cliquez sur ce lien pour créer un nouveau mot de passe : ${resetUrl}

Ce code et ce lien sont valables pendant 1 heure.

Merci pour votre confiance,
L’équipe Bouddha & Co`,
  });

  return {
    messageId: info.messageId,
    previewUrl: nodemailer.getTestMessageUrl(info) || null,
    resetUrl,
  };
}

app.post('/api/password-reset', async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email || '');

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Adresse e-mail invalide.' });
    }

    const code = generateCode();
    const token = generateToken();
    const expiresAt = Date.now() + 60 * 60 * 1000;

    resetStore.set(email, { email, code, token, expiresAt });

    const sent = await sendResetEmail(email, code, token);

    return res.json({
      success: true,
      message: 'Le message de récupération a été envoyé.',
      email,
      code,
      token,
      resetUrl: sent.resetUrl,
      previewUrl: sent.previewUrl,
    });
  } catch (error) {
    console.error('Password reset error:', error);
    return res.status(500).json({
      success: false,
      message: 'Impossible d’envoyer le message de récupération pour le moment.',
      details: error.message,
    });
  }
});

app.post('/api/validate-reset', (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email || '');
    const token = String(req.body?.token || '');
    const code = String(req.body?.code || '');

    if (!email || !token || !code) {
      return res.status(400).json({ success: false, message: 'Informations de récupération incomplètes.' });
    }

    const entry = resetStore.get(email);

    if (!entry) {
      return res.status(404).json({ success: false, message: 'Demande de récupération introuvable.' });
    }

    if (entry.token !== token || entry.code !== code) {
      return res.status(401).json({ success: false, message: 'Le code ou le token est invalide.' });
    }

    if (Date.now() > entry.expiresAt) {
      resetStore.delete(email);
      return res.status(410).json({ success: false, message: 'Le code a expiré. Demandez un nouveau message.' });
    }

    return res.json({ success: true, message: 'Code validé.' });
  } catch (error) {
    console.error('Reset validation error:', error);
    return res.status(500).json({ success: false, message: 'Erreur lors de la validation du code.' });
  }
});

app.post('/api/reset-password', (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email || '');
    const token = String(req.body?.token || '');
    const code = String(req.body?.code || '');
    const password = String(req.body?.password || '');

    if (!email || !token || !code) {
      return res.status(400).json({ success: false, message: 'Informations de récupération incomplètes.' });
    }

    if (!password || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Le mot de passe doit contenir au moins 6 caractères.' });
    }

    const entry = resetStore.get(email);

    if (!entry || entry.token !== token || entry.code !== code) {
      return res.status(401).json({ success: false, message: 'Le code ou le token est invalide.' });
    }

    if (Date.now() > entry.expiresAt) {
      resetStore.delete(email);
      return res.status(410).json({ success: false, message: 'Le code a expiré. Demandez un nouveau message.' });
    }

    resetStore.delete(email);
    return res.json({ success: true, message: 'Le mot de passe a bien été mis à jour.' });
  } catch (error) {
    console.error('Password update error:', error);
    return res.status(500).json({ success: false, message: 'Erreur lors de la mise à jour du mot de passe.' });
  }
});

app.get('/api/manuscripts', (_req, res) => {
  res.json({ success: true, manuscripts: readManuscripts() });
});

app.post('/api/manuscripts', (req, res) => {
  try {
    const manuscript = normalizeManuscript(req.body || {});
    if (!manuscript) {
      return res.status(400).json({ success: false, message: 'Une histoire doit avoir un titre et au moins une page.' });
    }

    const manuscripts = readManuscripts();
    const existingIndex = manuscripts.findIndex((entry) => String(entry.id || '') === manuscript.id);

    if (existingIndex === -1) {
      manuscripts.push(manuscript);
    } else {
      manuscripts[existingIndex] = { ...manuscripts[existingIndex], ...manuscript };
    }

    writeManuscripts(manuscripts);
    return res.status(existingIndex === -1 ? 201 : 200).json({ success: true, manuscript });
  } catch (error) {
    console.error('Manuscript save error:', error);
    return res.status(500).json({ success: false, message: 'Impossible d’enregistrer l’histoire pour le moment.' });
  }
});

app.delete('/api/manuscripts/:id', (req, res) => {
  try {
    const manuscriptId = getSafeManuscriptId(req.params.id);
    if (!manuscriptId) {
      return res.status(400).json({ success: false, message: 'Identifiant de création invalide.' });
    }

    const manuscripts = readManuscripts();
    const manuscriptIndex = manuscripts.findIndex((entry) => String(entry.id || '') === manuscriptId);
    if (manuscriptIndex === -1) {
      return res.status(404).json({ success: false, message: 'Création introuvable.' });
    }

    const [deletedManuscript] = manuscripts.splice(manuscriptIndex, 1);
    writeManuscripts(manuscripts);
    removeManuscriptUploads(deletedManuscript);
    return res.json({ success: true, manuscript: deletedManuscript });
  } catch (error) {
    console.error('Manuscript deletion error:', error);
    return res.status(500).json({ success: false, message: 'Impossible de supprimer la création pour le moment.' });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true, message: 'Bouddha backend is running.' });
});

app.use((req, res) => {
  res.sendFile(path.join(staticRoot, 'index.html'));
});

app.listen(port, () => {
  console.log(`Bouddha backend running on http://localhost:${port}`);
  console.log(`Static files served from ${staticRoot}`);
  console.log('Tip: set SMTP_* env vars in .env to send real emails; otherwise Ethereal will provide a test inbox preview.');
});
