const ADMIN_STORAGE_KEY = 'bouddha-admin-auth';
const ADMIN_ACCOUNTS_KEY = 'bouddha-admin-accounts';
const MANUSCRIPT_COMMENTS_STORAGE_KEY = 'bouddha-manuscript-comments';
const ADMIN_RIGHTS = {
  manageUsers: 'Gérer les utilisateurs',
  manageRoles: 'Gérer les rôles et droits',
  approveSubmissions: 'Valider les soumissions',
  manageContent: 'Gérer le contenu du site',
};
const ADMIN_ROLES = {
  super_admin: { label: 'Super administrateur', rights: Object.keys(ADMIN_RIGHTS) },
  admin: { label: 'Administrateur', rights: ['approveSubmissions', 'manageContent'] },
  author: { label: 'Auteur', rights: [] },
  member: { label: 'Membre', rights: [] },
  guest: { label: 'Invité', rights: [] },
};
const DEFAULT_ADMIN = {
  email: 'bouddha692026@icloud.com',
  username: 'Bouddha',
  password: 'bouddha2026',
};
let adminActionToastTimer = null;
let adminActionToastHideTimer = null;
let activeAdminCommentKey = '';
let adminPreviewState = {
  pages: [],
  currentIndex: 0,
  title: '',
};

function showAdminActionToast(message = 'Action effectuée', isError = false) {
  let toast = document.getElementById('admin-action-toast');
  if (!toast) {
    toast = document.createElement('p');
    toast.id = 'admin-action-toast';
    toast.className = 'profile-save-toast';
    toast.setAttribute('aria-live', 'polite');
    toast.hidden = true;
  }

  const openDialogs = [...document.querySelectorAll('dialog[open]')];
  const host = openDialogs[openDialogs.length - 1] || document.body;
  if (toast.parentElement !== host) host.append(toast);

  window.clearTimeout(adminActionToastTimer);
  window.clearTimeout(adminActionToastHideTimer);
  toast.textContent = message;
  toast.classList.toggle('is-error', isError);
  toast.setAttribute('role', isError ? 'alert' : 'status');
  toast.hidden = false;
  window.requestAnimationFrame(() => toast.classList.add('is-visible'));

  adminActionToastTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
    adminActionToastHideTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, 180);
  }, 2200);
}

function getAdminAccounts() {
  try {
    const data = JSON.parse(localStorage.getItem(ADMIN_ACCOUNTS_KEY) || '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function saveAdminAccounts(accounts) {
  localStorage.setItem(ADMIN_ACCOUNTS_KEY, JSON.stringify(accounts));
}

function normalizeAdminEmail(email = '') {
  return String(email || '').trim().toLowerCase();
}

function normalizeUsername(value = '') {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeRoleName(role = 'guest') {
  const normalized = String(role || 'guest').trim();
  if (ADMIN_ROLES[normalized]) return normalized;
  if (normalized === 'invité' || normalized === 'invite') return 'guest';
  return 'guest';
}

function getAccountRights(account = {}) {
  if (Array.isArray(account.rights) && account.rights.length) return [...new Set(account.rights)];
  const role = normalizeRoleName(account.role || 'guest');
  return [...(ADMIN_ROLES[role]?.rights || [])];
}

function getAccountRoleLabel(account = {}) {
  const role = normalizeRoleName(account.role || 'guest');
  if (role === 'author' && String(account.authorTitle || '').trim().toLocaleLowerCase('fr-FR') === 'autrice') {
    return 'Autrice';
  }
  return ADMIN_ROLES[role]?.label || ADMIN_ROLES.guest.label;
}

function isSuperAdminAccount(account = {}) {
  return normalizeAdminEmail(account.email || '') === DEFAULT_ADMIN.email.toLowerCase() || normalizeRoleName(account.role || 'member') === 'super_admin';
}

function ensureAdminAccountsSeed() {
  const existing = getAdminAccounts();
  const seededAdmin = {
    email: DEFAULT_ADMIN.email,
    password: DEFAULT_ADMIN.password,
    username: DEFAULT_ADMIN.username,
    role: 'super_admin',
    rights: Object.keys(ADMIN_RIGHTS),
    createdAt: new Date().toISOString(),
  };

  if (!existing.some((account) => normalizeAdminEmail(account.email || '') === seededAdmin.email)) {
    saveAdminAccounts([seededAdmin, ...existing]);
    return;
  }

  const nextAccounts = existing.map((account) => {
    if (normalizeAdminEmail(account.email || '') !== seededAdmin.email) return account;
    return {
      ...account,
      username: account.username || DEFAULT_ADMIN.username,
      role: 'super_admin',
      rights: Object.keys(ADMIN_RIGHTS),
      password: String(account.password || DEFAULT_ADMIN.password),
    };
  });
  saveAdminAccounts(nextAccounts);
}

function getStoredAdminSession() {
  try {
    return JSON.parse(localStorage.getItem(ADMIN_STORAGE_KEY) || 'null');
  } catch {
    return null;
  }
}

function setStoredAdminSession(user = null) {
  if (!user) {
    localStorage.removeItem(ADMIN_STORAGE_KEY);
    return;
  }

  const roleName = normalizeRoleName(user.role || 'member');
  localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify({
    loggedIn: true,
    username: user.username || DEFAULT_ADMIN.username,
    email: user.email || DEFAULT_ADMIN.email,
    role: roleName,
    rights: Array.isArray(user.rights) ? user.rights : getAccountRights(user),
    avatar: user.avatar || user.picture || user.photoURL || null,
    provider: user.provider || 'local',
    loggedAt: new Date().toISOString(),
  }));
}

function isValidAdminCredentials(email, password) {
  const normalizedEmail = normalizeAdminEmail(email);
  const normalizedPassword = String(password || '').trim();

  const accounts = getAdminAccounts();
  return accounts.some((account) => {
    const matchEmail = normalizeAdminEmail(account.email || '') === normalizedEmail || normalizeUsername(account.username || '') === normalizeUsername(normalizedEmail);
    return matchEmail && String(account.password || '') === normalizedPassword && isSuperAdminAccount(account);
  });
}

function requireAdminLogin() {
  const session = getStoredAdminSession();
  const allowedRoles = new Set(['super_admin', 'admin']);
  const isLoggedIn = Boolean(session?.loggedIn && allowedRoles.has(session?.role));

  if (!isLoggedIn) {
    window.location.href = 'admin-login.html';
    return false;
  }

  return true;
}

function getSubmittedManuscripts() {
  try {
    const data = JSON.parse(localStorage.getItem('bouddha-manuscripts') || '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function saveSubmittedManuscripts(manuscripts) {
  localStorage.setItem('bouddha-manuscripts', JSON.stringify(manuscripts));
}

function getManuscriptCommentKey(manuscript = {}) {
  const manuscriptId = String(manuscript.id || '').trim();
  if (manuscriptId) return `id:${manuscriptId}`;

  const fallbackIdentity = [
    manuscript.title,
    manuscript.author,
    manuscript.email,
    manuscript.submittedAt,
  ]
    .map((value) => String(value || '').trim().toLocaleLowerCase('fr-FR'))
    .join('|');

  return `creation:${fallbackIdentity}`;
}

function getManuscriptCommentStore() {
  try {
    const data = JSON.parse(localStorage.getItem(MANUSCRIPT_COMMENTS_STORAGE_KEY) || '{}');
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

function saveManuscriptCommentStore(store = {}) {
  localStorage.setItem(MANUSCRIPT_COMMENTS_STORAGE_KEY, JSON.stringify(store));
}

function getManuscriptComments(manuscript = {}) {
  const comments = getManuscriptCommentStore()[getManuscriptCommentKey(manuscript)];
  return Array.isArray(comments)
    ? comments.filter((comment) => comment && String(comment.message || '').trim())
    : [];
}

function removeManuscriptComments(manuscript = {}) {
  const commentKey = getManuscriptCommentKey(manuscript);
  const commentStore = getManuscriptCommentStore();
  if (!Object.hasOwn(commentStore, commentKey)) return;

  delete commentStore[commentKey];
  saveManuscriptCommentStore(commentStore);
}

function createAdminCommentId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `comment-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function escapeAdminHtml(value = '') {
  return String(value || '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  }[character]));
}

function formatAdminCommentDate(value = '') {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'À l’instant';

  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getSubmissionPreviewPages(submission = {}) {
  const submissionPages = Array.isArray(submission.pages) ? submission.pages : [];
  const rawPages = [
    submission.firstCover || submission.front,
    ...submissionPages,
    submission.lastCover,
  ];

  return [...new Set(rawPages
    .map((page) => typeof page === 'string' ? page : (page?.src || page?.url || page?.dataUrl || ''))
    .filter(Boolean))];
}

function renderAdminPreview() {
  const image = document.getElementById('admin-preview-image');
  const counter = document.getElementById('admin-preview-counter');
  const previousButton = document.getElementById('admin-preview-previous');
  const nextButton = document.getElementById('admin-preview-next');
  const pages = adminPreviewState.pages;
  const currentPage = pages[adminPreviewState.currentIndex];

  if (!image || !counter || !previousButton || !nextButton || !currentPage) return;

  image.src = currentPage;
  image.alt = `${adminPreviewState.title} - page ${adminPreviewState.currentIndex + 1}`;
  counter.textContent = `${adminPreviewState.currentIndex + 1} / ${pages.length}`;
  previousButton.disabled = adminPreviewState.currentIndex === 0;
  nextButton.disabled = adminPreviewState.currentIndex >= pages.length - 1;
}

function openAdminPreview(index) {
  const submission = getSubmittedManuscripts()[Number(index)];
  const modal = document.getElementById('admin-preview-dialog');
  const title = document.getElementById('admin-preview-title');
  const summary = document.getElementById('admin-preview-summary');

  if (!submission || !modal || !title || !summary) return;

  const pages = getSubmissionPreviewPages(submission);
  if (!pages.length) {
    showAdminActionToast('Aucune planche à afficher pour cette création.', true);
    return;
  }

  adminPreviewState = {
    pages,
    currentIndex: 0,
    title: String(submission.title || 'Création').trim() || 'Création',
  };
  title.textContent = adminPreviewState.title;
  summary.textContent = String(submission.summary || 'Aucun résumé fourni.').trim() || 'Aucun résumé fourni.';
  renderAdminPreview();

  if (typeof modal.showModal === 'function') {
    modal.showModal();
  } else {
    modal.setAttribute('open', 'open');
  }
}

function getActiveAdminCommentSubmission() {
  if (!activeAdminCommentKey) return null;
  return getSubmittedManuscripts().find((submission) => getManuscriptCommentKey(submission) === activeAdminCommentKey) || null;
}

function renderAdminCommentPanel(submission = getActiveAdminCommentSubmission()) {
  const panel = document.getElementById('admin-comment-panel');
  const title = document.getElementById('admin-comment-title');
  const target = document.getElementById('admin-comment-target');
  const history = document.getElementById('admin-comment-history');

  if (!panel || !title || !target || !history || !submission) return;

  const comments = getManuscriptComments(submission);
  const submissionTitle = String(submission.title || 'Création').trim() || 'Création';
  const submissionAuthor = getSubmissionAuthorCredit(submission);
  title.textContent = submissionTitle;
  target.textContent = `Pour ${submissionAuthor}`;
  panel.dataset.manuscriptCommentKey = getManuscriptCommentKey(submission);
  history.innerHTML = comments.length
    ? comments.map((comment) => `
        <article class="admin-comment-entry">
          <p>${escapeAdminHtml(comment.message)}</p>
          <small>${escapeAdminHtml(comment.author || 'Administration')} · ${formatAdminCommentDate(comment.createdAt)}</small>
        </article>
      `).join('')
    : '<p class="admin-comment-empty">Aucun commentaire envoyé.</p>';
}

function openAdminCommentPanel(index) {
  const submission = getSubmittedManuscripts()[Number(index)];
  const panel = document.getElementById('admin-comment-panel');
  const messageInput = document.getElementById('admin-comment-message');
  if (!submission || !panel || !messageInput) return;

  activeAdminCommentKey = getManuscriptCommentKey(submission);
  panel.hidden = false;
  renderAdminCommentPanel(submission);
  renderAdminSubmissions();
  messageInput.focus();
}

function closeAdminCommentPanel() {
  const panel = document.getElementById('admin-comment-panel');
  activeAdminCommentKey = '';
  if (panel) panel.hidden = true;
  renderAdminSubmissions();
}

function saveAdminComment(message = '') {
  const submission = getActiveAdminCommentSubmission();
  const cleanMessage = String(message || '').trim();
  if (!submission || !cleanMessage) return false;

  const commentStore = getManuscriptCommentStore();
  const commentKey = getManuscriptCommentKey(submission);
  const currentComments = Array.isArray(commentStore[commentKey]) ? commentStore[commentKey] : [];
  const session = getStoredAdminSession();

  commentStore[commentKey] = [...currentComments, {
    id: createAdminCommentId(),
    author: String(session?.username || 'Administration').trim() || 'Administration',
    message: cleanMessage,
    createdAt: new Date().toISOString(),
    readAt: null,
  }];
  saveManuscriptCommentStore(commentStore);
  return true;
}

function getManuscriptApiUrls() {
  const configuredPath = String(document.documentElement.dataset.manuscriptsApi || '').trim();
  if (!configuredPath) return [];

  try {
    const configuredUrl = new URL(configuredPath, window.location.origin);
    return configuredUrl.origin === window.location.origin ? [configuredUrl.toString()] : [];
  } catch {
    return [];
  }
}

async function hydrateAdminSubmissions() {
  for (const url of getManuscriptApiUrls()) {
    try {
      const response = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) continue;
      const payload = await response.json();
      if (!Array.isArray(payload?.manuscripts)) continue;
      saveSubmittedManuscripts(payload.manuscripts);
      renderAdminSubmissions();
      return true;
    } catch {}
  }

  return false;
}

async function deleteSubmissionFromBackend(manuscriptId) {
  const safeId = String(manuscriptId || '').trim();
  if (!safeId) throw new Error('Identifiant de création introuvable.');

  let lastError = null;
  let apiWasReached = false;
  for (const url of getManuscriptApiUrls()) {
    try {
      const response = await fetch(`${url}/${encodeURIComponent(safeId)}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
      });
      const payload = await response.json().catch(() => ({}));
      if (response.ok) return payload?.manuscript || { id: safeId };

      if ([404, 405, 501].includes(response.status)) continue;
      apiWasReached = true;
      lastError = new Error(payload?.message || `Réponse serveur ${response.status}`);
    } catch (error) {
      lastError = error;
    }
  }

  if (!apiWasReached) return null;
  throw lastError || new Error('Aucun serveur de créations disponible.');
}

function getSubmissionAuthorName(submission = {}) {
  return String(submission.author || '').trim().replace(/\s+/g, ' ') || 'Anonyme';
}

function getSubmissionAuthorCredit(submission = {}) {
  const authorRole = String(submission.authorRole || '').trim().toLocaleLowerCase('fr-FR');
  const roleLabel = authorRole === 'autrice' ? 'Autrice' : 'Auteur';
  return `${roleLabel} : ${getSubmissionAuthorName(submission)}`;
}

function renderAdminSubmissionItem(submission, index) {
  const title = submission.title || 'Sans titre';
  const authorCredit = getSubmissionAuthorCredit(submission);
  const summary = submission.summary || 'Aucun résumé fourni.';
  const cover = submission.front || submission.pages?.[0] || 'assets/images/portrait-placeholder.svg';
  const safeTitle = escapeAdminHtml(title);
  const safeAuthorCredit = escapeAdminHtml(authorCredit);
  const safeSummary = escapeAdminHtml(summary);
  const safeCover = escapeAdminHtml(cover);
  const commentCount = getManuscriptComments(submission).length;
  const isCommentTarget = getManuscriptCommentKey(submission) === activeAdminCommentKey;
  const session = getStoredAdminSession();
  const isSuperAdmin = Boolean(
    session?.role === 'super_admin' ||
    normalizeAdminEmail(session?.email || '') === DEFAULT_ADMIN.email.toLowerCase()
  );
  const status = submission.status === 'approved' ? 'Validée' : 'En attente';
  const statusClass = submission.status === 'approved' ? 'approved' : 'pending';
  const displayDate = submission.submittedAt ? new Date(submission.submittedAt).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }) : 'Date inconnue';

  return `
    <article class="admin-submission-item${isCommentTarget ? ' is-comment-target' : ''}" data-index="${index}">
      <img src="${safeCover}" alt="Première couverture de ${safeTitle}" />
      <div class="admin-submission-content">
        <div class="admin-submission-header">
          <div>
            <h4>${safeTitle}</h4>
            <p>${safeAuthorCredit}</p>
          </div>
          <span class="admin-status ${statusClass}">${status}</span>
        </div>
        <p class="admin-summary">${safeSummary}</p>
        <div class="admin-submission-actions">
          <span>${displayDate}</span>
          <div>
            <button type="button" class="button button-secondary admin-preview-btn" data-index="${index}">
              Aperçu
            </button>
            <button type="button" class="button button-secondary admin-comment-btn" data-index="${index}">
              Commenter${commentCount ? ` (${commentCount})` : ''}
            </button>
            ${isSuperAdmin ? `<button type="button" class="button button-secondary admin-approve-btn" data-index="${index}">
              ${submission.status === 'approved' ? 'Retirer la validation' : 'Valider'}
            </button>` : ''}
            ${isSuperAdmin ? `<button type="button" class="button button-primary admin-delete-btn" data-index="${index}">
              Supprimer · modération
            </button>` : ''}
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderAdminSubmissions() {
  const list = document.getElementById('admin-submissions-list');
  const totalNode = document.getElementById('admin-total-submissions');
  const approvedNode = document.getElementById('admin-approved-submissions');
  const pendingNode = document.getElementById('admin-pending-submissions');

  if (!list) return;

  const submissions = getSubmittedManuscripts();
  const approved = submissions.filter((item) => item.status === 'approved').length;
  const pending = submissions.filter((item) => item.status !== 'approved').length;

  if (totalNode) totalNode.textContent = String(submissions.length);
  if (approvedNode) approvedNode.textContent = String(approved);
  if (pendingNode) pendingNode.textContent = String(pending);

  if (!submissions.length) {
    list.innerHTML = '<div class="admin-empty-state"><p>Aucune soumission pour le moment.</p></div>';
    return;
  }

  const groupsByAuthor = new Map();
  submissions.forEach((submission, index) => {
    const author = getSubmissionAuthorName(submission);
    const authorKey = author.toLocaleLowerCase('fr-FR');
    const group = groupsByAuthor.get(authorKey) || { author, submissions: [] };
    group.submissions.push({ submission, index });
    groupsByAuthor.set(authorKey, group);
  });

  list.innerHTML = [...groupsByAuthor.values()]
    .sort((firstGroup, secondGroup) => firstGroup.author.localeCompare(secondGroup.author, 'fr-FR'))
    .map((group) => {
      const count = group.submissions.length;
      const creationLabel = count > 1 ? 'créations' : 'création';

      return `
        <section class="admin-author-group">
          <div class="admin-author-group-header">
            <h3>${escapeAdminHtml(group.author)}</h3>
            <span>${count} ${creationLabel}</span>
          </div>
          <div class="admin-author-creations">
            ${group.submissions.map(({ submission, index }) => renderAdminSubmissionItem(submission, index)).join('')}
          </div>
        </section>
      `;
    })
    .join('');
}

function toggleSubmissionStatus(index) {
  const session = getStoredAdminSession();
  const isSuperAdmin = Boolean(
    session?.role === 'super_admin' ||
    normalizeAdminEmail(session?.email || '') === DEFAULT_ADMIN.email.toLowerCase()
  );
  if (!isSuperAdmin) {
    showAdminActionToast('Seul le super administrateur peut publier une création.', true);
    return;
  }

  const submissions = getSubmittedManuscripts();
  const item = submissions[index];
  if (!item) return;

  try {
    item.status = item.status === 'approved' ? 'pending' : 'approved';
    saveSubmittedManuscripts(submissions);
    renderAdminSubmissions();
    showAdminActionToast(item.status === 'approved' ? 'Soumission validée' : 'Validation retirée');
  } catch (error) {
    console.error('Submission status update failed', error);
    showAdminActionToast('Échec de la validation', true);
  }
}

async function deleteSubmission(index) {
  const session = getStoredAdminSession();
  const isSuperAdmin = Boolean(
    session?.role === 'super_admin' ||
    normalizeAdminEmail(session?.email || '') === DEFAULT_ADMIN.email.toLowerCase()
  );
  if (!isSuperAdmin) {
    showAdminActionToast('Seul le super administrateur peut supprimer la publication d’un autre membre.', true);
    return;
  }
  const submissions = getSubmittedManuscripts();
  const target = submissions[Number(index)];
  if (!target) return;

  const title = String(target.title || 'cette création').trim() || 'cette création';
  if (!window.confirm(`Supprimer définitivement “${title}” ?`)) return;

  try {
    if (target.id) await deleteSubmissionFromBackend(target.id);
    if (getManuscriptCommentKey(target) === activeAdminCommentKey) {
      activeAdminCommentKey = '';
      const commentPanel = document.getElementById('admin-comment-panel');
      if (commentPanel) {
        commentPanel.hidden = true;
        delete commentPanel.dataset.manuscriptCommentKey;
      }
    }
    removeManuscriptComments(target);
    const next = submissions.filter((_, itemIndex) => itemIndex !== Number(index));
    saveSubmittedManuscripts(next);
    renderAdminSubmissions();
    showAdminActionToast('Soumission supprimée');
  } catch (error) {
    console.error('Submission deletion failed', error);
    showAdminActionToast(error.message || 'Échec de la suppression', true);
  }
}

function syncBrandAvatarFromSession() {
  const brandMark = document.querySelector('.brand-mark');
  if (!brandMark) return;
  if (brandMark.classList.contains('brand-mark-image')) return;

  try {
    const session = JSON.parse(localStorage.getItem(ADMIN_STORAGE_KEY) || 'null');
    const avatarUrl = session?.avatar || session?.picture || session?.photoURL;

    if (avatarUrl) {
      brandMark.classList.add('has-avatar');
      brandMark.innerHTML = `<img src="${escapeAdminHtml(avatarUrl)}" alt="Photo de profil ${escapeAdminHtml(session?.username || 'utilisateur')}" />`;
      return;
    }
  } catch {
    // Ignore invalid session data and keep the default brand mark.
  }

  brandMark.classList.remove('has-avatar');
  brandMark.textContent = 'B&Co';
}

function setupLoginForm() {
  const form = document.getElementById('admin-login-form');
  const errorNode = document.getElementById('admin-login-error');

  if (!form) return;

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    const formData = new FormData(form);
    const email = String(formData.get('email') || '').trim();
    const password = String(formData.get('password') || '').trim();

    if (!isValidAdminCredentials(email, password)) {
      if (errorNode) {
        errorNode.hidden = false;
        errorNode.textContent = 'Adresse e-mail ou mot de passe incorrect.';
      }
      showAdminActionToast('Échec de la connexion', true);
      return;
    }

    setStoredAdminSession({
      username: DEFAULT_ADMIN.username,
      email: DEFAULT_ADMIN.email,
      role: 'super_admin',
      rights: Object.keys(ADMIN_RIGHTS),
    });
    syncBrandAvatarFromSession();
    window.location.href = 'admin.html';
  });

  const appleButton = document.getElementById('apple-signin-button');
  if (appleButton) {
    appleButton.addEventListener('click', () => {
      const email = window.prompt('Adresse e-mail Apple', 'prenom@icloud.com');
      if (!email) return;

      const username = window.prompt('Comment voulez-vous apparaître ?', 'Mon profil Apple') || 'Mon profil Apple';
      const appleAvatar = 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80';
      const cleanedEmail = String(email || '').trim();
      const accounts = getAdminAccounts();
      const existing = accounts.find((account) => normalizeAdminEmail(account.email || '') === normalizeAdminEmail(cleanedEmail));

      if (!existing) {
        accounts.push({
          email: cleanedEmail,
          password: 'apple-oauth',
          username: String(username || 'Mon profil Apple').trim() || 'Mon profil Apple',
          role: 'member',
          rights: [],
          avatar: appleAvatar,
          provider: 'apple',
          createdAt: new Date().toISOString(),
        });
        saveAdminAccounts(accounts);
      }

      setStoredAdminSession({
        username: existing?.username || String(username || 'Mon profil Apple').trim() || 'Mon profil Apple',
        email: cleanedEmail,
        role: normalizeRoleName(existing?.role || 'member'),
        rights: getAccountRights(existing || { role: 'member' }),
        provider: 'apple',
        avatar: existing?.avatar || appleAvatar,
      });
      syncBrandAvatarFromSession();
      window.location.href = 'index.html';
    });
  }
}

function renderUserAccessPanel() {
  const panel = document.getElementById('admin-user-access-panel');
  if (!panel) return;

  const session = getStoredAdminSession();
  const isSuperAdmin = session?.role === 'super_admin' || normalizeAdminEmail(session?.email || '') === DEFAULT_ADMIN.email.toLowerCase();
  const accounts = getAdminAccounts();

  if (!isSuperAdmin) {
    panel.innerHTML = '<div class="admin-empty-state"><p>Vous êtes inscrit en tant que membre. Vous n’avez aucun droit d’administration.</p></div>';
    return;
  }

  const rows = accounts.map((account, index) => {
    const role = normalizeRoleName(account.role || 'member');
    const roleLabel = getAccountRoleLabel(account);
    const accountName = account.username || account.email?.split('@')[0] || 'Utilisateur';
    const accountEmail = String(account.email || '');
    const userRights = getAccountRights(account);
    const rightOptions = Object.entries(ADMIN_RIGHTS).map(([key, label]) => `
      <label class="admin-right-option">
        <input type="checkbox" data-user-index="${index}" data-right="${key}" ${userRights.includes(key) ? 'checked' : ''} />
        <span>${label}</span>
      </label>
    `).join('');

    return `
      <article class="admin-user-card">
        <div class="admin-user-header">
          <div>
            <h3>${escapeAdminHtml(accountName)}</h3>
            <p>${escapeAdminHtml(accountEmail)}</p>
          </div>
          <span class="admin-user-role">${roleLabel}</span>
        </div>
        <div class="admin-user-role-select">
          <label>
            <span>Rôle</span>
            <select data-user-index="${index}" data-role-select="true">
              <option value="guest" ${role === 'guest' ? 'selected' : ''}>Invité</option>
              <option value="member" ${role === 'member' ? 'selected' : ''}>Membre</option>
              <option value="author" ${role === 'author' ? 'selected' : ''}>Auteur</option>
              <option value="admin" ${role === 'admin' ? 'selected' : ''}>Administrateur</option>
              <option value="super_admin" ${role === 'super_admin' ? 'selected' : ''}>Super administrateur</option>
            </select>
          </label>
        </div>
        <div class="admin-right-list">
          ${rightOptions}
        </div>
      </article>
    `;
  }).join('');

  panel.innerHTML = rows;
}

function applyUserAccessChange(index, roleName, rights) {
  const accounts = getAdminAccounts();
  const target = accounts[Number(index)];
  if (!target) return;

  const safeRole = normalizeRoleName(roleName || 'member');
  const isSelf = normalizeAdminEmail(target.email || '') === DEFAULT_ADMIN.email.toLowerCase();
  if (isSelf && safeRole !== 'super_admin') {
    showAdminActionToast('Action non autorisée', true);
    return;
  }

  const nextUser = {
    ...target,
    role: safeRole,
    rights: Array.isArray(rights) ? rights : getAccountRights({ role: safeRole }),
  };

  try {
    accounts[Number(index)] = nextUser;
    saveAdminAccounts(accounts);
    renderUserAccessPanel();
    showAdminActionToast('Droits mis à jour');
  } catch (error) {
    console.error('User access update failed', error);
    showAdminActionToast('Échec de la mise à jour', true);
  }
}

function setupUserAccessControls() {
  const panel = document.getElementById('admin-user-access-panel');
  if (!panel) return;

  panel.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    const userIndex = target.dataset.userIndex;
    if (target.dataset.roleSelect === 'true') {
      const currentUser = getAdminAccounts()[Number(userIndex)];
      if (!currentUser) return;
      const nextRole = String(target.value || 'member');
      applyUserAccessChange(userIndex, nextRole, getAccountRights({ role: nextRole }));
      return;
    }

    if (target.matches('input[type="checkbox"]')) {
      const accounts = getAdminAccounts();
      const currentUser = accounts[Number(userIndex)];
      if (!currentUser) return;
      const currentRights = getAccountRights(currentUser);
      const right = target.dataset.right;
      const isChecked = target.checked;
      const nextRights = isChecked ? [...new Set([...currentRights, right])] : currentRights.filter((item) => item !== right);
      applyUserAccessChange(userIndex, currentUser.role || 'member', nextRights);
    }
  });
}

function setupAdminDashboard() {
  const logoutButton = document.getElementById('admin-logout');
  const refreshButton = document.getElementById('admin-refresh');
  const verifiedBadge = document.getElementById('admin-auth-verified-badge');
  const stripeSettings = document.getElementById('admin-stripe-settings');
  const commentForm = document.getElementById('admin-comment-form');
  const commentMessage = document.getElementById('admin-comment-message');
  const commentCloseButton = document.getElementById('admin-comment-close');
  const previewDialog = document.getElementById('admin-preview-dialog');
  const previewCloseButton = document.getElementById('admin-preview-close');
  const previewPreviousButton = document.getElementById('admin-preview-previous');
  const previewNextButton = document.getElementById('admin-preview-next');

  if (verifiedBadge) {
    const session = getStoredAdminSession();
    const isAdmin = Boolean(session?.loggedIn && (session?.role === 'super_admin' || session?.role === 'admin'));
    verifiedBadge.hidden = !isAdmin;
  }

  if (stripeSettings) {
    const session = getStoredAdminSession();
    const isSuperAdmin = Boolean(
      session?.loggedIn && (
        session?.role === 'super_admin' ||
        normalizeAdminEmail(session?.email || '') === DEFAULT_ADMIN.email.toLowerCase()
      )
    );
    stripeSettings.hidden = !isSuperAdmin;
  }

  if (logoutButton) {
    logoutButton.addEventListener('click', () => {
      setStoredAdminSession(null);
      window.location.href = 'admin-login.html';
    });
  }

  if (refreshButton) {
    refreshButton.addEventListener('click', async () => {
      const hydrated = await hydrateAdminSubmissions();
      if (!hydrated) renderAdminSubmissions();
      renderUserAccessPanel();
      showAdminActionToast(hydrated ? 'Tableau de bord actualisé' : 'Échec de l’actualisation', !hydrated);
    });
  }

  commentCloseButton?.addEventListener('click', closeAdminCommentPanel);
  commentForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!commentMessage || !saveAdminComment(commentMessage.value)) {
      showAdminActionToast('Écrivez un commentaire avant de l’envoyer.', true);
      return;
    }

    commentMessage.value = '';
    renderAdminCommentPanel();
    renderAdminSubmissions();
    showAdminActionToast('Commentaire envoyé');
  });

  const closePreviewDialog = () => {
    if (typeof previewDialog?.close === 'function') {
      previewDialog.close();
    } else {
      previewDialog?.removeAttribute('open');
    }
  };

  previewCloseButton?.addEventListener('click', closePreviewDialog);
  previewPreviousButton?.addEventListener('click', () => {
    if (adminPreviewState.currentIndex <= 0) return;
    adminPreviewState.currentIndex -= 1;
    renderAdminPreview();
  });
  previewNextButton?.addEventListener('click', () => {
    if (adminPreviewState.currentIndex >= adminPreviewState.pages.length - 1) return;
    adminPreviewState.currentIndex += 1;
    renderAdminPreview();
  });
  previewDialog?.addEventListener('click', (event) => {
    if (event.target === previewDialog) closePreviewDialog();
  });
  previewDialog?.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      previewPreviousButton?.click();
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      previewNextButton?.click();
    }
  });

  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;

    const previewButton = event.target.closest('.admin-preview-btn');
    if (previewButton) {
      openAdminPreview(Number(previewButton.dataset.index));
      return;
    }

    const commentButton = event.target.closest('.admin-comment-btn');
    if (commentButton) {
      openAdminCommentPanel(Number(commentButton.dataset.index));
      return;
    }

    const approveButton = event.target.closest('.admin-approve-btn');
    if (approveButton) {
      toggleSubmissionStatus(Number(approveButton.dataset.index));
      return;
    }

    const deleteButton = event.target.closest('.admin-delete-btn');
    if (deleteButton) {
      deleteSubmission(Number(deleteButton.dataset.index));
    }
  });

  setupUserAccessControls();
  renderAdminSubmissions();
  renderUserAccessPanel();
  void hydrateAdminSubmissions();
}

function generatePasswordResetCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function getPasswordResetStore() {
  try {
    const raw = JSON.parse(localStorage.getItem('bouddha-password-reset-store') || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function setPasswordResetStore(data = {}) {
  localStorage.setItem('bouddha-password-reset-store', JSON.stringify(data));
}

function createPasswordResetLink(email = '') {
  const cleanEmail = normalizeAdminEmail(email);
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const code = generatePasswordResetCode();
  const url = new URL('reset-password.html', window.location.href);
  url.searchParams.set('email', cleanEmail);
  url.searchParams.set('token', token);

  const store = getPasswordResetStore();
  store[cleanEmail] = {
    email: cleanEmail,
    code,
    token,
    expiresAt: Date.now() + 60 * 60 * 1000,
    createdAt: new Date().toISOString(),
  };
  setPasswordResetStore(store);

  return {
    token,
    code,
    url: url.toString(),
    mailtoUrl: `mailto:${encodeURIComponent(cleanEmail || 'contact@bouddhaandco.fr')}?subject=${encodeURIComponent('Réinitialisation de votre mot de passe')}&body=${encodeURIComponent([
      'Bonjour,',
      '',
      'Vous avez demandé une réinitialisation de votre mot de passe sur Bouddha & Co.',
      '',
      `Votre code de sécurité : ${code}`,
      '',
      'Cliquez sur le lien ci-dessous pour créer un nouveau mot de passe :',
      url.toString(),
      '',
      'Ce code et ce lien sont valables pendant 1 heure.',
      '',
      'Si vous n’êtes pas à l’origine de cette demande, vous pouvez ignorer cet e-mail.',
      '',
      'Merci pour votre confiance,',
      'L’équipe Bouddha & Co',
    ].join('\n'))}`,
  };
}

function setupPasswordResetFlow() {
  const modal = document.getElementById('password-reset-modal');
  const form = document.getElementById('password-reset-form');
  const message = document.getElementById('password-reset-message');
  const preview = document.getElementById('password-reset-email-preview');
  const recipient = document.getElementById('password-reset-recipient');
  const resetLinkButton = document.getElementById('password-reset-link-button');
  const resetUrl = document.getElementById('password-reset-url');
  const mailtoLink = document.getElementById('password-reset-mailto');
  const copyButton = document.getElementById('copy-password-reset-code');
  const closeButton = document.getElementById('close-password-reset');

  if (!modal || !form) return;

  const openModal = () => {
    if (typeof modal.showModal === 'function') {
      modal.showModal();
    }
  };

  const closeModal = () => {
    if (typeof modal.close === 'function') {
      modal.close();
    }
  };

  const setMessage = (text, tone = 'success') => {
    if (!message) return;
    message.hidden = false;
    message.textContent = text;
    message.classList.remove('admin-message-error', 'admin-message-success');
    message.classList.add(tone === 'error' ? 'admin-message-error' : 'admin-message-success');
    showAdminActionToast(tone === 'error' ? 'Échec de l’action' : 'Action effectuée', tone === 'error');
  };

  const renderPreview = (email) => {
    if (recipient) recipient.textContent = email || 'vous';
    if (preview) preview.hidden = false;

    const resetData = createPasswordResetLink(email);

    if (resetLinkButton) {
      resetLinkButton.href = resetData.url;
      resetLinkButton.textContent = 'Réinitialiser mon mot de passe';
    }

    if (resetUrl) {
      resetUrl.href = resetData.url;
      resetUrl.textContent = resetData.url;
    }

    if (mailtoLink) {
      mailtoLink.href = resetData.mailtoUrl;
    }

    if (copyButton) {
      copyButton.dataset.link = resetData.url;
      copyButton.dataset.code = resetData.code;
    }

    return resetData;
  };

  document.querySelectorAll('[data-open-reset="true"]').forEach((button) => {
    button.addEventListener('click', openModal);
  });

  closeButton?.addEventListener('click', closeModal);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) closeModal();
  });

  copyButton?.addEventListener('click', async () => {
    const link = copyButton.dataset.link || (resetUrl ? resetUrl.textContent : '');
    const code = copyButton.dataset.code || '';
    const payload = code ? `${code} — ${link}` : link;
    if (!payload) return;

    try {
      await navigator.clipboard.writeText(payload);
      setMessage('Le code et le lien de réinitialisation ont été copiés.');
    } catch {
      setMessage('Copie indisponible. Code + lien de réinitialisation : ' + payload, 'error');
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const email = String(formData.get('resetEmail') || '').trim();

    if (!email) {
      setMessage('Veuillez saisir une adresse e-mail.', 'error');
      return;
    }

    const accounts = getAdminAccounts();
    const accountExists = accounts.some((account) => normalizeAdminEmail(account.email || '') === normalizeAdminEmail(email));

    if (!accountExists) {
      setMessage('Aucun compte associé à cette adresse n’a été trouvé.', 'error');
      return;
    }

    try {
      const response = await fetch('http://localhost:4100/api/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();

      if (!response.ok) {
        setMessage(data.message || 'Erreur lors de l’envoi du message.', 'error');
        return;
      }

      const resetData = {
        url: data.resetUrl || '',
        code: data.code || '',
        token: data.token || '',
      };

      renderPreview(email);
      if (resetLinkButton) resetLinkButton.href = resetData.url;
      if (resetUrl) resetUrl.href = resetData.url;
      if (copyButton) {
        copyButton.dataset.link = resetData.url;
        copyButton.dataset.code = resetData.code;
      }

      setMessage(`Le message de récupération a bien été envoyé à ${email}. Vérifie ta boîte mail.`);

      const loginForm = document.getElementById('admin-login-form');
      const emailInput = loginForm?.querySelector('input[name="email"]');
      if (emailInput) {
        emailInput.value = email;
      }
    } catch (error) {
      setMessage('Le serveur de récupération est indisponible. Réessaie plus tard.', 'error');
    }
  });
}

function initializePasswordResetPage() {
  const form = document.getElementById('reset-password-form');
  const formShell = document.getElementById('reset-form-shell');
  const revealButton = document.getElementById('open-reset-form-button');
  if (!form) return;

  if (revealButton && formShell) {
    revealButton.addEventListener('click', () => {
      formShell.classList.remove('is-hidden');
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const firstField = form.querySelector('input[name="resetCode"]');
      if (firstField) {
        setTimeout(() => firstField.focus(), 180);
      }
    });
  }

  const params = new URLSearchParams(window.location.search);
  const email = params.get('email') || '';
  const token = params.get('token') || '';

  const emailField = form.querySelector('input[name="resetEmail"]');
  if (emailField) {
    emailField.value = email;
    emailField.readOnly = true;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const inputCode = String(formData.get('resetCode') || '').trim();
    const password = String(formData.get('newPassword') || '').trim();
    const confirmPassword = String(formData.get('confirmPassword') || '').trim();
    const message = document.getElementById('reset-password-message');

    if (!email || !token) {
      showAdminActionToast('Échec de la réinitialisation', true);
      if (message) {
        message.hidden = false;
        message.textContent = 'Lien de réinitialisation invalide.';
        message.classList.remove('admin-message-success');
        message.classList.add('admin-message-error');
      }
      return;
    }

    try {
      const validationResponse = await fetch('http://localhost:4100/api/validate-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, token, code: inputCode }),
      });
      const validationData = await validationResponse.json();

      if (!validationResponse.ok) {
        showAdminActionToast('Échec de la réinitialisation', true);
        if (message) {
          message.hidden = false;
          message.textContent = validationData.message || 'Le code reçu par e-mail est incorrect.';
          message.classList.remove('admin-message-success');
          message.classList.add('admin-message-error');
        }
        return;
      }

      if (!password || password.length < 6) {
        showAdminActionToast('Échec de la réinitialisation', true);
        if (message) {
          message.hidden = false;
          message.textContent = 'Le mot de passe doit contenir au moins 6 caractères.';
          message.classList.remove('admin-message-success');
          message.classList.add('admin-message-error');
        }
        return;
      }

      if (password !== confirmPassword) {
        showAdminActionToast('Échec de la réinitialisation', true);
        if (message) {
          message.hidden = false;
          message.textContent = 'Les deux mots de passe ne correspondent pas.';
          message.classList.remove('admin-message-success');
          message.classList.add('admin-message-error');
        }
        return;
      }

      const updateResponse = await fetch('http://localhost:4100/api/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, token, code: inputCode, password }),
      });
      const updateData = await updateResponse.json();

      if (!updateResponse.ok) {
        showAdminActionToast('Échec de la réinitialisation', true);
        if (message) {
          message.hidden = false;
          message.textContent = updateData.message || 'Impossible de mettre à jour le mot de passe.';
          message.classList.remove('admin-message-success');
          message.classList.add('admin-message-error');
        }
        return;
      }

      const accounts = getAdminAccounts();
      const index = accounts.findIndex((account) => normalizeAdminEmail(account.email || '') === normalizeAdminEmail(email));
      if (index >= 0) {
        accounts[index].password = password;
        saveAdminAccounts(accounts);
      }

      if (message) {
        message.hidden = false;
        message.textContent = 'Votre mot de passe a bien été mis à jour.';
        message.classList.remove('admin-message-error');
        message.classList.add('admin-message-success');
      }
      showAdminActionToast('Mot de passe mis à jour');

      form.reset();
      setTimeout(() => {
        window.location.href = 'admin-login.html';
      }, 1200);
    } catch (error) {
      showAdminActionToast('Échec de la réinitialisation', true);
      if (message) {
        message.hidden = false;
        message.textContent = 'Le serveur de récupération est indisponible.';
        message.classList.remove('admin-message-success');
        message.classList.add('admin-message-error');
      }
    }
  });
}

function initializeAdmin() {
  ensureAdminAccountsSeed();

  const path = window.location.pathname.split('/').pop() || '';

  if (path === 'admin.html') {
    if (!requireAdminLogin()) return;
    setupAdminDashboard();
    return;
  }

  if (path === 'admin-login.html') {
    const session = getStoredAdminSession();
    const allowedRoles = new Set(['super_admin', 'admin']);
    if (session?.loggedIn && allowedRoles.has(session?.role)) {
      window.location.href = 'admin.html';
      return;
    }
    setupLoginForm();
    setupPasswordResetFlow();
    return;
  }

  if (path === 'reset-password.html') {
    initializePasswordResetPage();
  }
}

initializeAdmin();
