const menuToggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('.site-nav');
const body = document.body;
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const prefersReducedData = Boolean(navigator.connection?.saveData);
const hasCoarsePointer = !window.matchMedia('(pointer: fine)').matches;
const shouldEnableMotion = !prefersReducedMotion && !prefersReducedData && !hasCoarsePointer;
const glowOne = document.querySelector('.glow-one');
const glowTwo = document.querySelector('.glow-two');
const pageSections = document.querySelectorAll('main .section[id]');
const navLinks = document.querySelectorAll('.site-nav a[href^="#"]');
const characterImages = document.querySelectorAll('.family-cards-grid .card-image, .universe-cards-grid .card-image');
const chronicleTrack = document.getElementById('chronicle-track');
const ADMIN_ACCOUNTS_KEY = 'bouddha-admin-accounts';
const ADMIN_SESSION_KEY = 'bouddha-admin-auth';
const APP_DATABASE_KEY = 'bouddha-app-database-v1';
const CHRONICLE_COVER_BASE_PATH = 'assets/couvertures et histoires';
const CHRONICLE_COVER_FALLBACK = 'assets/images/portrait-placeholder.svg';
const CHRONICLE_PROMPT_COVER = 'assets/images/Image de moi.png';
const MANUSCRIPT_COMMENTS_STORAGE_KEY = 'bouddha-manuscript-comments';
const DISCORD_GUILD_ID = '1531156784897851402';
const DISCORD_PUBLIC_CHANNELS_PATH = 'assets/discord-public-channels.json';
const DEFAULT_DISCORD_CHANNELS = [
  { id: '1531156785417818134', label: 'Discussion principale', url: 'https://discord.com/channels/1531156784897851402/1531156785417818134' },
];
let discordPublicChannels = [...DEFAULT_DISCORD_CHANNELS];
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
const NEON_BADGE_COLORS = ['#39ff88', '#9dff5f', '#28e8ff', '#46f3ff', '#ff4fd8', '#ff7a5c', '#ffe45e', '#9d7cff'];
const PROFILE_STYLE_COLORS = ['#f3f8ff', '#061019', ...NEON_BADGE_COLORS];
const PROFILE_FONT_FAMILIES = {
  modern: '"Avenir Next", "Trebuchet MS", "Segoe UI", sans-serif',
  editorial: 'Georgia, "Times New Roman", serif',
  handwritten: '"Segoe Print", "Bradley Hand", cursive',
};
const DEFAULT_USER_BADGE = {
  profileColor: '#9dff5f',
  profileTextColor: '#f3f8ff',
  profileTextSize: 24,
  profileFont: 'modern',
  profileButtonBackground: '#39ff88',
  profileButtonBorder: '#9dff5f',
  profileButtonText: '#061019',
  profileButtonBorderWidth: 1,
  avatarColor: '#9dff5f',
  background: '#39ff88',
  border: '#9dff5f',
  glow: '#9dff5f',
  glowStrength: 55,
  borderWidth: 2,
  image: '',
  backgroundImage: '',
  shape: 'round',
  imageScale: 100,
  imagePositionX: 50,
  imagePosition: 50,
  pulse: false,
};
let currentStoryPages = [];
let currentStoryIndex = 0;
let currentStoryLabel = '';
let currentEditableStoryContext = {
  manuscriptTitle: '',
  manuscriptAuthor: '',
  manuscriptEmail: '',
};
let currentStoryCollectionIndex = 0;
let currentStoryCollection = [];
let storyReaderAutoPlayTimer = null;
let activeStoryUploadFiles = null;
const imageAvailabilityCache = new Map();
let manuscriptBackendHydrated = false;
let manuscriptBackendSyncPromise = null;
let userBadgeAutoSaveTimer = null;
let profileSaveToastTimer = null;
let profileSaveToastHideTimer = null;
let authorPromotionCelebrationTimer = null;

function getAppDatabase() {
  try {
    const payload = JSON.parse(localStorage.getItem(APP_DATABASE_KEY) || '{}');
    const accounts = Array.isArray(payload.accounts) ? payload.accounts : [];
    const manuscripts = (() => {
      try {
        const manuscriptPayload = JSON.parse(localStorage.getItem('bouddha-manuscripts') || '[]');
        return Array.isArray(manuscriptPayload) ? manuscriptPayload : [];
      } catch {
        return [];
      }
    })();
    const session = payload.session && typeof payload.session === 'object' ? payload.session : null;

    return {
      accounts,
      manuscripts,
      session,
    };
  } catch {
    return { accounts: [], manuscripts: [], session: null };
  }
}

function saveAppDatabase(database = { accounts: [], manuscripts: [], session: null }) {
  const payload = {
    accounts: Array.isArray(database.accounts) ? database.accounts : [],
    session: database.session && typeof database.session === 'object' ? database.session : null,
  };

  localStorage.setItem(APP_DATABASE_KEY, JSON.stringify(payload));
  localStorage.setItem(ADMIN_ACCOUNTS_KEY, JSON.stringify(payload.accounts));
  if (payload.session) {
    localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(payload.session));
  } else {
    localStorage.removeItem(ADMIN_SESSION_KEY);
  }
}

function getAdminAccounts() {
  const database = getAppDatabase();
  if (database.accounts.length) return database.accounts;

  try {
    const data = JSON.parse(localStorage.getItem(ADMIN_ACCOUNTS_KEY) || '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function saveAdminAccounts(accounts) {
  const database = getAppDatabase();
  database.accounts = Array.isArray(accounts) ? accounts : [];
  saveAppDatabase(database);
}

function normalizeAdminEmail(email = '') {
  return String(email || '').trim().toLowerCase();
}

function normalizeRoleName(role = 'guest') {
  const normalized = String(role || 'guest').trim();
  if (ADMIN_ROLES[normalized]) return normalized;
  if (normalized === 'invité' || normalized === 'invite') return 'guest';
  return 'guest';
}

function getRoleLabel(role = 'guest', authorTitle = 'auteur') {
  const normalizedRole = normalizeRoleName(role);
  if (normalizedRole === 'author') {
    return normalizeManuscriptAuthorRole(authorTitle) === 'autrice' ? 'Autrice' : 'Auteur';
  }
  return ADMIN_ROLES[normalizedRole]?.label || ADMIN_ROLES.guest.label;
}

function normalizeUsername(value = '') {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function hexToHsl(hexColor = '') {
  const normalizedColor = String(hexColor || '').trim().replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(normalizedColor)) return null;

  const red = Number.parseInt(normalizedColor.slice(0, 2), 16) / 255;
  const green = Number.parseInt(normalizedColor.slice(2, 4), 16) / 255;
  const blue = Number.parseInt(normalizedColor.slice(4, 6), 16) / 255;
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const difference = maximum - minimum;
  const lightness = (maximum + minimum) / 2;
  let hue = 0;

  if (difference > 0) {
    if (maximum === red) hue = ((green - blue) / difference) % 6;
    if (maximum === green) hue = (blue - red) / difference + 2;
    if (maximum === blue) hue = (red - green) / difference + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }

  const saturation = difference === 0 ? 0 : difference / (1 - Math.abs(2 * lightness - 1));
  return { hue, saturation, lightness };
}

function hslToHex(hue = 0, saturation = 1, lightness = 0.6) {
  const normalizedHue = ((Number(hue) % 360) + 360) % 360;
  const normalizedSaturation = Math.min(Math.max(Number(saturation), 0), 1);
  const normalizedLightness = Math.min(Math.max(Number(lightness), 0), 1);
  const chroma = (1 - Math.abs(2 * normalizedLightness - 1)) * normalizedSaturation;
  const hueSegment = normalizedHue / 60;
  const secondary = chroma * (1 - Math.abs((hueSegment % 2) - 1));
  const match = normalizedLightness - chroma / 2;
  let red = 0;
  let green = 0;
  let blue = 0;

  if (hueSegment < 1) [red, green] = [chroma, secondary];
  else if (hueSegment < 2) [red, green] = [secondary, chroma];
  else if (hueSegment < 3) [green, blue] = [chroma, secondary];
  else if (hueSegment < 4) [green, blue] = [secondary, chroma];
  else if (hueSegment < 5) [red, blue] = [secondary, chroma];
  else [red, blue] = [chroma, secondary];

  const toHex = (channel) => Math.round((channel + match) * 255).toString(16).padStart(2, '0');
  return `#${toHex(red)}${toHex(green)}${toHex(blue)}`;
}

function normalizeCustomNeonColor(value, fallback = NEON_BADGE_COLORS[0]) {
  const color = String(value || '').trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/i.test(color)) return fallback;
  if (NEON_BADGE_COLORS.includes(color)) return color;

  const source = hexToHsl(color);
  const fallbackHsl = hexToHsl(fallback) || { hue: 150, saturation: 1, lightness: 0.6 };
  if (!source) return fallback;

  const hue = source.saturation < 0.12 ? fallbackHsl.hue : source.hue;
  return hslToHex(hue, 1, 0.6);
}

function normalizeBadgeColor(value, fallback) {
  const color = String(value || '').trim();
  if (!/^#[0-9a-f]{6}$/i.test(color)) return fallback;

  const normalizedColor = color.toLowerCase();
  if (NEON_BADGE_COLORS.includes(normalizedColor)) return normalizedColor;
  return normalizeCustomNeonColor(normalizedColor, fallback);
}

function normalizeProfileStyleColor(value, fallback) {
  const color = String(value || '').trim().toLowerCase();
  const fallbackColor = String(fallback || '').trim().toLowerCase();
  const normalizedFallback = PROFILE_STYLE_COLORS.includes(fallbackColor)
    ? fallbackColor
    : PROFILE_STYLE_COLORS[0];
  if (!/^#[0-9a-f]{6}$/i.test(color)) return normalizedFallback;
  if (PROFILE_STYLE_COLORS.includes(color)) return color;
  return normalizeCustomNeonColor(color, normalizedFallback);
}

function normalizeProfileFont(value = DEFAULT_USER_BADGE.profileFont) {
  const font = String(value || '').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(PROFILE_FONT_FAMILIES, font)
    ? font
    : DEFAULT_USER_BADGE.profileFont;
}

function clampBadgeNumber(value, minimum, maximum, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(Math.max(number, minimum), maximum);
}

function normalizeUserBadge(badge = {}) {
  const image = typeof badge?.image === 'string' && badge.image.startsWith('data:image/') ? badge.image : '';
  const backgroundImage = typeof badge?.backgroundImage === 'string' && badge.backgroundImage.startsWith('data:image/')
    ? badge.backgroundImage
    : '';
  const requestedShape = String(badge?.shape || DEFAULT_USER_BADGE.shape).trim().toLowerCase();
  const shape = ['round', 'soft', 'square'].includes(requestedShape)
    ? requestedShape
    : DEFAULT_USER_BADGE.shape;

  return {
    profileColor: normalizeBadgeColor(badge?.profileColor, DEFAULT_USER_BADGE.profileColor),
    profileTextColor: normalizeProfileStyleColor(badge?.profileTextColor, DEFAULT_USER_BADGE.profileTextColor),
    profileTextSize: clampBadgeNumber(badge?.profileTextSize, 18, 34, DEFAULT_USER_BADGE.profileTextSize),
    profileFont: normalizeProfileFont(badge?.profileFont),
    profileButtonBackground: normalizeProfileStyleColor(badge?.profileButtonBackground, DEFAULT_USER_BADGE.profileButtonBackground),
    profileButtonBorder: normalizeProfileStyleColor(badge?.profileButtonBorder, DEFAULT_USER_BADGE.profileButtonBorder),
    profileButtonText: normalizeProfileStyleColor(badge?.profileButtonText, DEFAULT_USER_BADGE.profileButtonText),
    profileButtonBorderWidth: clampBadgeNumber(badge?.profileButtonBorderWidth, 0, 4, DEFAULT_USER_BADGE.profileButtonBorderWidth),
    avatarColor: normalizeBadgeColor(badge?.avatarColor, DEFAULT_USER_BADGE.avatarColor),
    background: normalizeBadgeColor(badge?.background, DEFAULT_USER_BADGE.background),
    border: normalizeBadgeColor(badge?.border, DEFAULT_USER_BADGE.border),
    glow: normalizeBadgeColor(badge?.glow || badge?.border, DEFAULT_USER_BADGE.glow),
    glowStrength: clampBadgeNumber(badge?.glowStrength, 0, 100, DEFAULT_USER_BADGE.glowStrength),
    borderWidth: clampBadgeNumber(badge?.borderWidth, 1, 6, DEFAULT_USER_BADGE.borderWidth),
    image,
    backgroundImage,
    shape,
    imageScale: clampBadgeNumber(badge?.imageScale, 75, 160, DEFAULT_USER_BADGE.imageScale),
    imagePositionX: clampBadgeNumber(badge?.imagePositionX, 0, 100, DEFAULT_USER_BADGE.imagePositionX),
    imagePosition: clampBadgeNumber(badge?.imagePosition, 0, 100, DEFAULT_USER_BADGE.imagePosition),
    pulse: Boolean(badge?.pulse),
  };
}

function getUserBadgeInitial(username = '', badge = {}) {
  const normalizedBadge = normalizeUserBadge(badge);
  if (normalizedBadge.image) return '';
  return String(username || '').trim().charAt(0).toUpperCase() || 'B';
}

function hexToRgba(hexColor, alpha) {
  const normalizedColor = normalizeBadgeColor(hexColor, DEFAULT_USER_BADGE.glow);
  const red = Number.parseInt(normalizedColor.slice(1, 3), 16);
  const green = Number.parseInt(normalizedColor.slice(3, 5), 16);
  const blue = Number.parseInt(normalizedColor.slice(5, 7), 16);
  const opacity = clampBadgeNumber(alpha, 0, 1, 0.5);
  return `rgba(${red}, ${green}, ${blue}, ${opacity})`;
}

function applyUserBadgeVisual(node, badge) {
  if (!node) return;
  const normalizedBadge = normalizeUserBadge(badge);
  const radiusByShape = { round: '50%', soft: '28%', square: '12%' };
  node.style.setProperty('--badge-avatar-color', normalizedBadge.avatarColor);
  node.style.setProperty('--badge-background', normalizedBadge.background);
  node.style.setProperty('--badge-border', normalizedBadge.border);
  node.style.setProperty('--badge-background-image', normalizedBadge.backgroundImage ? `url("${normalizedBadge.backgroundImage}")` : 'none');
  node.style.setProperty('--badge-glow', hexToRgba(normalizedBadge.glow, normalizedBadge.glowStrength / 100));
  node.style.setProperty('--badge-border-width', `${normalizedBadge.borderWidth}px`);
  node.style.setProperty('--badge-radius', radiusByShape[normalizedBadge.shape]);
  node.style.setProperty('--badge-image-size', normalizedBadge.shape === 'square' ? 'contain' : `${normalizedBadge.imageScale}%`);
  node.style.setProperty('--badge-image-position', `${normalizedBadge.imagePositionX}% ${normalizedBadge.imagePosition}%`);
  node.style.setProperty('--badge-glow-size', `${6 + Math.round(normalizedBadge.glowStrength * 0.42)}px`);
  node.classList.toggle('is-animated', normalizedBadge.pulse && normalizedBadge.glowStrength > 0);
  node.classList.toggle('has-badge-image', Boolean(normalizedBadge.image));
  node.classList.toggle('has-badge-background-image', Boolean(normalizedBadge.backgroundImage));
}

function applyUserProfileAppearance(session = getStoredAdminSession()) {
  const badge = normalizeUserBadge(session?.badge);
  const profileColor = badge.profileColor;

  document.querySelectorAll('.user-profile-panel').forEach((panel) => {
    panel.style.setProperty('--profile-name-color', profileColor);
    panel.style.setProperty('--profile-accent', hexToRgba(profileColor, 0.2));
    panel.style.setProperty('--profile-border', hexToRgba(profileColor, 0.28));
    panel.style.setProperty('--profile-text-color', badge.profileTextColor);
    panel.style.setProperty('--profile-title-size', `${badge.profileTextSize}px`);
    panel.style.setProperty('--profile-name-size', `${Math.max(18, Math.round(badge.profileTextSize * 0.9))}px`);
    panel.style.setProperty('--profile-font-family', PROFILE_FONT_FAMILIES[badge.profileFont]);
    panel.style.setProperty('--profile-button-background', badge.profileButtonBackground);
    panel.style.setProperty('--profile-button-border', badge.profileButtonBorder);
    panel.style.setProperty('--profile-button-text', badge.profileButtonText);
    panel.style.setProperty('--profile-button-border-width', `${badge.profileButtonBorderWidth}px`);
  });
}

function applyUserBadgeMark(mark, badge, username = '') {
  if (!mark) return;
  const normalizedBadge = normalizeUserBadge(badge);
  mark.textContent = normalizedBadge.image ? '' : getUserBadgeInitial(username, normalizedBadge);
  mark.classList.toggle('has-image', Boolean(normalizedBadge.image));
  mark.classList.toggle('is-empty', !normalizedBadge.image);
  mark.style.backgroundImage = normalizedBadge.image ? `url("${normalizedBadge.image}")` : '';
}

function updateUserBadgePreview(badge, username = '') {
  const preview = document.querySelector('[data-user-badge-preview]');
  if (!preview) return;

  const normalizedBadge = normalizeUserBadge(badge);
  applyUserBadgeVisual(preview, normalizedBadge);
  applyUserBadgeMark(preview.querySelector('[data-user-badge-preview-mark]'), normalizedBadge, username);

  const name = preview.querySelector('[data-user-badge-preview-name]');
  if (name) name.textContent = username || 'Utilisateur';
}

function renderUserBadgeElements(badge, username = '', isVisible = true) {
  const normalizedBadge = normalizeUserBadge(badge);

  document.querySelectorAll('[data-user-badge]').forEach((badgeNode) => {
    badgeNode.hidden = !isVisible;
    if (!isVisible) return;
    applyUserBadgeVisual(badgeNode, normalizedBadge);
    badgeNode.setAttribute('aria-label', badgeNode.id === 'open-user-badge-settings'
      ? 'Ouvrir les réglages du profil'
      : 'Badge utilisateur personnalisé');
  });

  document.querySelectorAll('[data-user-badge-mark]').forEach((mark) => {
    applyUserBadgeMark(mark, normalizedBadge, username);
  });
}

function syncUserBadgeAppearance(session = getStoredAdminSession()) {
  const isLoggedIn = Boolean(session?.loggedIn);
  const normalizedBadge = normalizeUserBadge(session?.badge);
  const username = String(session?.username || '').trim();

  renderUserBadgeElements(normalizedBadge, username, isLoggedIn);
  applyUserProfileAppearance(session);
  syncHeaderLogoFromSession(session, normalizedBadge);
  updateUserBadgePreview(normalizedBadge, username);
}

function renderUserBadgeDraft(badge, username = '') {
  const normalizedBadge = normalizeUserBadge(badge);
  renderUserBadgeElements(normalizedBadge, username, true);
  applyUserProfileAppearance({ loggedIn: true, username, badge: normalizedBadge });
  syncHeaderLogoFromSession({ loggedIn: true, username }, normalizedBadge);
  updateUserBadgePreview(normalizedBadge, username);
}

function updateUserBadgeRangeOutputs(form) {
  const glowInput = form?.querySelector('input[name="badgeGlowStrength"]');
  const borderInput = form?.querySelector('input[name="badgeBorderWidth"]');
  const imageScaleInput = form?.querySelector('input[name="badgeImageScale"]');
  const imagePositionXInput = form?.querySelector('input[name="badgeImagePositionX"]');
  const imagePositionInput = form?.querySelector('input[name="badgeImagePosition"]');
  const profileTextSizeInput = form?.querySelector('input[name="badgeProfileTextSize"]');
  const profileButtonBorderWidthInput = form?.querySelector('input[name="badgeProfileButtonBorderWidth"]');
  const glowOutput = document.getElementById('user-badge-glow-output');
  const borderOutput = document.getElementById('user-badge-border-output');
  const imageScaleOutput = document.getElementById('user-badge-image-scale-output');
  const imagePositionXOutput = document.getElementById('user-badge-image-position-x-output');
  const imagePositionOutput = document.getElementById('user-badge-image-position-output');
  const profileTextSizeOutput = document.getElementById('profile-text-size-output');
  const profileButtonBorderWidthOutput = document.getElementById('profile-button-border-width-output');

  if (glowInput && glowOutput) glowOutput.textContent = `${glowInput.value}%`;
  if (borderInput && borderOutput) borderOutput.textContent = `${borderInput.value} px`;
  if (imageScaleInput && imageScaleOutput) imageScaleOutput.textContent = `${imageScaleInput.value}%`;
  if (imagePositionXInput && imagePositionXOutput) imagePositionXOutput.textContent = `${imagePositionXInput.value}%`;
  if (imagePositionInput && imagePositionOutput) imagePositionOutput.textContent = `${imagePositionInput.value}%`;
  if (profileTextSizeInput && profileTextSizeOutput) profileTextSizeOutput.textContent = `${profileTextSizeInput.value} px`;
  if (profileButtonBorderWidthInput && profileButtonBorderWidthOutput) profileButtonBorderWidthOutput.textContent = `${profileButtonBorderWidthInput.value} px`;
}

function updateAvatarCropControls(form) {
  const cropControls = document.getElementById('avatar-round-crop-controls');
  if (!cropControls || !form) return;

  const selectedShape = form.querySelector('input[name="badgeShape"]:checked')?.value || DEFAULT_USER_BADGE.shape;
  cropControls.hidden = !form.dataset.badgeImage || selectedShape !== 'round';
}

function populateUserBadgeForm(session = getStoredAdminSession()) {
  const form = document.getElementById('user-badge-form');
  if (!form) return;

  const badge = normalizeUserBadge(session?.badge);
  const backgroundImageInput = form.querySelector('input[name="badgeBackgroundImage"]');
  const glowStrengthInput = form.querySelector('input[name="badgeGlowStrength"]');
  const borderWidthInput = form.querySelector('input[name="badgeBorderWidth"]');
  const imageScaleInput = form.querySelector('input[name="badgeImageScale"]');
  const imagePositionXInput = form.querySelector('input[name="badgeImagePositionX"]');
  const imagePositionInput = form.querySelector('input[name="badgeImagePosition"]');
  const profileTextSizeInput = form.querySelector('input[name="badgeProfileTextSize"]');
  const profileButtonBorderWidthInput = form.querySelector('input[name="badgeProfileButtonBorderWidth"]');
  const pulseInput = form.querySelector('input[name="badgePulse"]');
  const removeImageButton = document.getElementById('remove-user-badge-image');

  form.querySelectorAll('input[name="badgeBackground"]').forEach((input) => {
    input.checked = input.value === badge.background;
  });
  form.querySelectorAll('input[name="badgeBorder"]').forEach((input) => {
    input.checked = input.value === badge.border;
  });
  form.querySelectorAll('input[name="badgeProfileColor"]').forEach((input) => {
    input.checked = input.value === badge.profileColor;
  });
  form.querySelectorAll('input[name="badgeProfileTextColor"]').forEach((input) => {
    input.checked = input.value === badge.profileTextColor;
  });
  form.querySelectorAll('input[name="badgeProfileFont"]').forEach((input) => {
    input.checked = input.value === badge.profileFont;
  });
  form.querySelectorAll('input[name="badgeProfileButtonBackground"]').forEach((input) => {
    input.checked = input.value === badge.profileButtonBackground;
  });
  form.querySelectorAll('input[name="badgeProfileButtonBorder"]').forEach((input) => {
    input.checked = input.value === badge.profileButtonBorder;
  });
  form.querySelectorAll('input[name="badgeProfileButtonText"]').forEach((input) => {
    input.checked = input.value === badge.profileButtonText;
  });
  form.querySelectorAll('input[name="badgeAvatarColor"]').forEach((input) => {
    input.checked = input.value === badge.avatarColor;
  });
  form.querySelectorAll('input[name="badgeGlow"]').forEach((input) => {
    input.checked = input.value === badge.glow;
  });
  syncNeonColorPickerSelection(form, {
    badgeProfileColor: badge.profileColor,
    badgeProfileTextColor: badge.profileTextColor,
    badgeProfileButtonBackground: badge.profileButtonBackground,
    badgeProfileButtonText: badge.profileButtonText,
    badgeProfileButtonBorder: badge.profileButtonBorder,
    badgeAvatarColor: badge.avatarColor,
    badgeBackground: badge.background,
    badgeBorder: badge.border,
    badgeGlow: badge.glow,
  });
  if (glowStrengthInput) glowStrengthInput.value = String(badge.glowStrength);
  if (borderWidthInput) borderWidthInput.value = String(badge.borderWidth);
  if (imageScaleInput) imageScaleInput.value = String(badge.imageScale);
  if (imagePositionXInput) imagePositionXInput.value = String(badge.imagePositionX);
  if (imagePositionInput) imagePositionInput.value = String(badge.imagePosition);
  if (profileTextSizeInput) profileTextSizeInput.value = String(badge.profileTextSize);
  if (profileButtonBorderWidthInput) profileButtonBorderWidthInput.value = String(badge.profileButtonBorderWidth);
  if (pulseInput) pulseInput.checked = badge.pulse;
  form.querySelectorAll('input[name="badgeShape"]').forEach((input) => {
    input.checked = input.value === badge.shape;
  });
  form.dataset.badgeImage = badge.image;
  form.dataset.badgeBackgroundImage = badge.backgroundImage;
  form.dataset.badgeDirty = 'false';
  if (backgroundImageInput) backgroundImageInput.value = '';
  const imageInput = document.getElementById('user-badge-image-input');
  if (imageInput) imageInput.value = '';
  if (removeImageButton) removeImageButton.hidden = !badge.image;
  const removeBackgroundImageButton = document.getElementById('remove-user-badge-background-image');
  if (removeBackgroundImageButton) removeBackgroundImageButton.hidden = !badge.backgroundImage;

  updateUserBadgeRangeOutputs(form);
  updateAvatarCropControls(form);
  updateUserBadgePreview(badge, session?.username || '');
}

function populateProfileSettingsForm(session = getStoredAdminSession()) {
  const fields = [
    ['profile-settings-name-input', 'user-profile-name-input', session?.username || ''],
    ['profile-settings-email-input', 'user-profile-email-input', session?.email || ''],
  ];

  fields.forEach(([settingsId, profileId, fallback]) => {
    const settingsField = document.getElementById(settingsId);
    const profileField = document.getElementById(profileId);
    if (settingsField) settingsField.value = String(profileField?.value ?? fallback);
  });
}

function getUserBadgeFormValue(form, image = form?.dataset.badgeImage || '', backgroundImage = form?.dataset.badgeBackgroundImage || '') {
  const formData = new FormData(form);
  return normalizeUserBadge({
    profileColor: formData.get('badgeProfileColor'),
    profileTextColor: formData.get('badgeProfileTextColor'),
    profileTextSize: formData.get('badgeProfileTextSize'),
    profileFont: formData.get('badgeProfileFont'),
    profileButtonBackground: formData.get('badgeProfileButtonBackground'),
    profileButtonBorder: formData.get('badgeProfileButtonBorder'),
    profileButtonText: formData.get('badgeProfileButtonText'),
    profileButtonBorderWidth: formData.get('badgeProfileButtonBorderWidth'),
    avatarColor: formData.get('badgeAvatarColor'),
    background: formData.get('badgeBackground'),
    border: formData.get('badgeBorder'),
    glow: formData.get('badgeGlow'),
    glowStrength: formData.get('badgeGlowStrength'),
    borderWidth: formData.get('badgeBorderWidth'),
    image,
    backgroundImage,
    shape: formData.get('badgeShape'),
    imageScale: formData.get('badgeImageScale'),
    imagePositionX: formData.get('badgeImagePositionX'),
    imagePosition: formData.get('badgeImagePosition'),
    pulse: formData.get('badgePulse') === 'on',
  });
}

function setNeonColorPickerValue(form, fieldName, color) {
  const picker = form?.querySelector(`[data-neon-color-picker][data-color-target="${fieldName}"]`);
  if (!(picker instanceof HTMLInputElement)) return;

  const value = String(color || '').trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/i.test(value)) return;
  picker.value = value;
  picker.closest('.user-badge-custom-color-picker')?.style.setProperty('--custom-neon-color', value);
}

function syncNeonColorPickerSelection(form, values = {}) {
  Object.entries(values).forEach(([fieldName, color]) => {
    const normalizedColor = String(color || '').trim().toLowerCase();
    const preset = form.querySelector(`input[type="radio"][name="${fieldName}"][value="${normalizedColor}"]:not([data-custom-neon-color])`);
    const custom = form.querySelector(`input[type="radio"][name="${fieldName}"][data-custom-neon-color]`);

    if (preset instanceof HTMLInputElement) {
      preset.checked = true;
    } else if (custom instanceof HTMLInputElement) {
      custom.value = normalizedColor;
      custom.checked = true;
    }

    setNeonColorPickerValue(form, fieldName, normalizedColor);
  });
}

function setupNeonColorPickers(form) {
  if (!form || form.dataset.neonColorPickersBound === 'true') return;
  form.dataset.neonColorPickersBound = 'true';

  form.querySelectorAll('.user-badge-neon-palette').forEach((palette) => {
    const firstRadio = palette.querySelector('input[type="radio"][name]');
    if (!(firstRadio instanceof HTMLInputElement) || palette.querySelector('[data-neon-color-picker]')) return;

    const fieldName = firstRadio.name;
    const pickerLabel = document.createElement('label');
    const pickerInput = document.createElement('input');
    const pickerMark = document.createElement('span');
    const customRadio = document.createElement('input');

    pickerLabel.className = 'user-badge-custom-color-picker';
    pickerLabel.title = 'Choisir une couleur néon personnalisée';
    pickerLabel.style.setProperty('--custom-neon-color', firstRadio.value);
    pickerInput.type = 'color';
    pickerInput.value = firstRadio.value;
    pickerInput.dataset.neonColorPicker = 'true';
    pickerInput.dataset.colorTarget = fieldName;
    pickerInput.setAttribute('aria-label', 'Choisir une couleur néon personnalisée');
    pickerMark.setAttribute('aria-hidden', 'true');
    pickerMark.textContent = '+';
    customRadio.type = 'radio';
    customRadio.name = fieldName;
    customRadio.value = firstRadio.value;
    customRadio.hidden = true;
    customRadio.dataset.customNeonColor = 'true';

    const selectCustomColor = () => {
      const normalizedColor = normalizeCustomNeonColor(pickerInput.value, firstRadio.value);
      pickerInput.value = normalizedColor;
      pickerLabel.style.setProperty('--custom-neon-color', normalizedColor);
      customRadio.value = normalizedColor;
      customRadio.checked = true;
    };

    pickerInput.addEventListener('input', selectCustomColor);
    pickerInput.addEventListener('change', selectCustomColor);
    pickerLabel.append(pickerInput, pickerMark, customRadio);
    palette.append(pickerLabel);
  });
}

function readUserBadgeImage(file) {
  if (!file?.type?.startsWith('image/')) {
    return Promise.reject(new Error('Choisissez une image pour le badge.'));
  }

  if (file.size > 15 * 1024 * 1024) {
    return Promise.reject(new Error('L’image du badge ne doit pas dépasser 15 Mo.'));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire cette image.'));
    reader.onload = () => {
      const source = String(reader.result || '');
      const image = new Image();
      image.onerror = () => reject(new Error('Cette image ne peut pas être utilisée comme badge.'));
      image.onload = () => {
        const maximumSize = 384;
        const ratio = Math.min(maximumSize / image.naturalWidth, maximumSize / image.naturalHeight, 1);
        const width = Math.max(1, Math.round(image.naturalWidth * ratio));
        const height = Math.max(1, Math.round(image.naturalHeight * ratio));
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');

        if (!context) {
          resolve(source);
          return;
        }

        canvas.width = width;
        canvas.height = height;
        context.drawImage(image, 0, 0, width, height);

        try {
          resolve(canvas.toDataURL('image/webp', 0.78));
        } catch {
          resolve(source);
        }
      };
      image.src = source;
    };
    reader.readAsDataURL(file);
  });
}

function closeUserBadgeSettings() {
  const profileModal = document.getElementById('user-profile-modal');
  const panel = document.getElementById('user-badge-settings');
  const trigger = document.getElementById('open-user-badge-settings');
  const badgeForm = document.getElementById('user-badge-form');
  if (!panel) return;

  if (badgeForm?.dataset.badgeDirty === 'true') {
    if (userBadgeAutoSaveTimer) {
      window.clearTimeout(userBadgeAutoSaveTimer);
      userBadgeAutoSaveTimer = null;
    }
    persistUserBadge(badgeForm);
  }

  panel.classList.remove('is-open');
  panel.hidden = true;
  profileModal?.classList.remove('is-badge-settings-open');
  trigger?.setAttribute('aria-expanded', 'false');
  syncUserBadgeAppearance(getStoredAdminSession());
}

function setUserBadgeCategory(category = 'avatar', { focus = false } = {}) {
  const tabs = [...document.querySelectorAll('[data-badge-category-tab]')];
  const panels = [...document.querySelectorAll('[data-badge-category-panel]')];
  const availableCategories = new Set(panels.map((panel) => panel.dataset.badgeCategoryPanel));
  const nextCategory = availableCategories.has(category) ? category : 'avatar';

  tabs.forEach((tab) => {
    const isActive = tab.dataset.badgeCategoryTab === nextCategory;
    tab.classList.toggle('is-active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
    tab.setAttribute('tabindex', isActive ? '0' : '-1');
    if (isActive && focus) tab.focus();
  });

  panels.forEach((panel) => {
    panel.hidden = panel.dataset.badgeCategoryPanel !== nextCategory;
  });
}

function openUserBadgeSettings() {
  const profileModal = document.getElementById('user-profile-modal');
  const panel = document.getElementById('user-badge-settings');
  const trigger = document.getElementById('open-user-badge-settings');
  if (!profileModal?.hasAttribute('open') || !panel) return;

  populateUserBadgeForm();
  populateProfileSettingsForm();
  panel.hidden = false;
  profileModal.classList.add('is-badge-settings-open');
  trigger?.setAttribute('aria-expanded', 'true');
  window.requestAnimationFrame(() => panel.classList.add('is-open'));
  setUserBadgeCategory('profile');
}

function showUserBadgeSaveStatus(message, isError = false) {
  showProfileSaveToast(isError);
}

function showProfileSaveToast(isError = false) {
  showActionToast(isError ? 'Échec de l’enregistrement' : 'Enregistré', isError);
}

function showActionToast(message = 'Action effectuée', isError = false) {
  const toast = document.getElementById('profile-save-toast');
  if (!toast) return;

  const openDialogs = [...document.querySelectorAll('dialog[open]')];
  const host = openDialogs[openDialogs.length - 1] || document.body;
  if (toast.parentElement !== host) host.append(toast);

  window.clearTimeout(profileSaveToastTimer);
  window.clearTimeout(profileSaveToastHideTimer);
  toast.textContent = message;
  toast.classList.toggle('is-error', isError);
  toast.setAttribute('role', isError ? 'alert' : 'status');
  toast.hidden = false;
  window.requestAnimationFrame(() => toast.classList.add('is-visible'));

  profileSaveToastTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
    profileSaveToastHideTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, 180);
  }, 2200);
}

function persistUserBadge(form, { showStatus = false, statusMessage = 'Enregistré automatiquement' } = {}) {
  const currentSession = getStoredAdminSession();
  if (!currentSession?.loggedIn) {
    if (showStatus) openAdminAuthDialog('login');
    return false;
  }

  const badge = getUserBadgeFormValue(form);
  const accounts = getAdminAccounts();
  const accountIndex = accounts.findIndex((account) => {
    const sameEmail = normalizeAdminEmail(account.email || '') === normalizeAdminEmail(currentSession.email || '');
    const sameUsername = normalizeUsername(account.username || '') === normalizeUsername(currentSession.username || '');
    return sameEmail || sameUsername;
  });

  const nextAccount = accountIndex >= 0
    ? { ...accounts[accountIndex], badge }
    : {
        email: currentSession.email || '',
        username: currentSession.username || 'Utilisateur',
        role: currentSession.role || 'member',
        rights: currentSession.rights || [],
        badge,
      };

  if (accountIndex >= 0) {
    accounts[accountIndex] = nextAccount;
  } else {
    accounts.push(nextAccount);
  }

  try {
    saveAdminAccounts(accounts);
    const nextSession = { ...currentSession, badge, loggedIn: true };
    setStoredAdminSession(nextSession);
    syncUserBadgeAppearance(nextSession);
    updateUserBadgePreview(badge, nextSession.username || '');
    form.dataset.badgeDirty = 'false';
    if (showStatus) showUserBadgeSaveStatus(statusMessage);
    return true;
  } catch (error) {
    console.error('Badge persistence failed', error);
    if (showStatus) showUserBadgeSaveStatus('Impossible d’enregistrer le badge', true);
    return false;
  }
}

function saveUserBadgeFromForm(event) {
  event.preventDefault();
  persistUserBadge(event.currentTarget, { showStatus: true, statusMessage: 'Badge enregistré' });
}

function setupUserBadgeSettings() {
  const trigger = document.getElementById('open-user-badge-settings');
  const closeButton = document.getElementById('close-user-badge-settings');
  const badgeForm = document.getElementById('user-badge-form');
  const imageInput = document.getElementById('user-badge-image-input');
  const removeImageButton = document.getElementById('remove-user-badge-image');
  const backgroundImageInput = document.getElementById('user-badge-background-image-input');
  const removeBackgroundImageButton = document.getElementById('remove-user-badge-background-image');
  const resetButton = document.getElementById('reset-user-badge');
  const profileSettingsInputs = [...document.querySelectorAll('[data-profile-setting]')];
  const saveProfileSettingsButton = document.getElementById('save-profile-settings');
  const profileModal = document.getElementById('user-profile-modal');
  if (!trigger || !badgeForm || badgeForm.dataset.badgeSettingsBound === 'true') return;

  badgeForm.dataset.badgeSettingsBound = 'true';
  trigger.addEventListener('click', openUserBadgeSettings);
  closeButton?.addEventListener('click', closeUserBadgeSettings);
  profileModal?.addEventListener('close', closeUserBadgeSettings);

  const categoryTabs = [...document.querySelectorAll('[data-badge-category-tab]')];
  categoryTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      setUserBadgeCategory(tab.dataset.badgeCategoryTab || 'profile');
    });

    tab.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      let nextIndex = index;
      if (event.key === 'ArrowLeft') nextIndex = (index - 1 + categoryTabs.length) % categoryTabs.length;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % categoryTabs.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = categoryTabs.length - 1;
      const nextTab = categoryTabs[nextIndex];
      setUserBadgeCategory(nextTab.dataset.badgeCategoryTab || 'profile', { focus: true });
    });
  });

  const updatePreview = () => {
    const session = getStoredAdminSession();
    updateUserBadgeRangeOutputs(badgeForm);
    updateAvatarCropControls(badgeForm);
    renderUserBadgeDraft(getUserBadgeFormValue(badgeForm), session?.username || '');
  };

  const scheduleAutoSave = (delay = 380, { showStatus = false } = {}) => {
    updatePreview();
    badgeForm.dataset.badgeDirty = 'true';
    if (userBadgeAutoSaveTimer) {
      window.clearTimeout(userBadgeAutoSaveTimer);
    }
    userBadgeAutoSaveTimer = window.setTimeout(() => {
      userBadgeAutoSaveTimer = null;
      persistUserBadge(badgeForm, { showStatus });
    }, delay);
  };

  const handleBadgeControlChange = (event) => {
    if (event.target instanceof HTMLElement && event.target.matches('[data-profile-setting]')) return;
    if (event.target instanceof HTMLInputElement && event.target.type === 'file') return;
    if (event.target instanceof HTMLInputElement && event.target.type === 'radio' && !event.target.dataset.customNeonColor) {
      setNeonColorPickerValue(badgeForm, event.target.name, event.target.value);
    }
    scheduleAutoSave();
  };

  setupNeonColorPickers(badgeForm);
  badgeForm.addEventListener('input', handleBadgeControlChange);
  badgeForm.addEventListener('change', handleBadgeControlChange);
  badgeForm.addEventListener('submit', saveUserBadgeFromForm);
  badgeForm.querySelectorAll('input[name="badgeShape"]').forEach((input) => {
    input.addEventListener('click', () => {
      window.requestAnimationFrame(() => updateAvatarCropControls(badgeForm));
    });
    input.addEventListener('change', () => updateAvatarCropControls(badgeForm));
  });

  const syncProfileSettingsDraft = () => {
    const mappings = [
      ['profile-settings-name-input', 'user-profile-name-input'],
      ['profile-settings-email-input', 'user-profile-email-input'],
    ];

    mappings.forEach(([settingsId, profileId]) => {
      const settingsField = document.getElementById(settingsId);
      const profileField = document.getElementById(profileId);
      if (settingsField && profileField) profileField.value = settingsField.value;
    });

    const username = String(document.getElementById('profile-settings-name-input')?.value || '').trim() || 'Utilisateur';
    const email = String(document.getElementById('profile-settings-email-input')?.value || '').trim() || 'Aucun e-mail renseigné';
    const title = document.getElementById('user-profile-title');
    const namePreview = document.getElementById('user-profile-name-preview');
    const emailPreview = document.getElementById('user-profile-email-preview');

    if (title) title.textContent = `Badge de ${username}`;
    if (namePreview) namePreview.textContent = username;
    if (emailPreview) emailPreview.textContent = email;
  };

  profileSettingsInputs.forEach((input) => input.addEventListener('input', syncProfileSettingsDraft));
  saveProfileSettingsButton?.addEventListener('click', () => {
    syncProfileSettingsDraft();
    const profileForm = document.getElementById('user-profile-form');
    if (typeof profileForm?.requestSubmit === 'function') {
      profileForm.requestSubmit();
      return;
    }
    profileForm?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });

  imageInput?.addEventListener('change', async () => {
    const imageFile = imageInput.files?.[0];
    if (!imageFile) return;

    try {
      badgeForm.dataset.badgeImage = await readUserBadgeImage(imageFile);
      if (removeImageButton) removeImageButton.hidden = false;
      updateAvatarCropControls(badgeForm);
      scheduleAutoSave(0, { showStatus: true });
    } catch (error) {
      imageInput.value = '';
      showActionToast('Échec de l’ajout de la photo', true);
      window.alert(error.message || 'Impossible de charger cette image.');
    }
  });

  removeImageButton?.addEventListener('click', () => {
    badgeForm.dataset.badgeImage = '';
    if (imageInput) imageInput.value = '';
    removeImageButton.hidden = true;
    updateAvatarCropControls(badgeForm);
    scheduleAutoSave(0, { showStatus: true });
  });

  backgroundImageInput?.addEventListener('change', async () => {
    const imageFile = backgroundImageInput.files?.[0];
    if (!imageFile) return;

    try {
      badgeForm.dataset.badgeBackgroundImage = await readUserBadgeImage(imageFile);
      if (removeBackgroundImageButton) removeBackgroundImageButton.hidden = false;
      scheduleAutoSave(0, { showStatus: true });
    } catch (error) {
      backgroundImageInput.value = '';
      showActionToast('Échec de l’ajout de l’image', true);
      window.alert(error.message || 'Impossible de charger cette image.');
    }
  });

  removeBackgroundImageButton?.addEventListener('click', () => {
    badgeForm.dataset.badgeBackgroundImage = '';
    if (backgroundImageInput) backgroundImageInput.value = '';
    removeBackgroundImageButton.hidden = true;
    scheduleAutoSave(0, { showStatus: true });
  });

  resetButton?.addEventListener('click', () => {
    badgeForm.reset();
    badgeForm.dataset.badgeImage = '';
    badgeForm.dataset.badgeBackgroundImage = '';
    if (imageInput) imageInput.value = '';
    if (backgroundImageInput) backgroundImageInput.value = '';
    if (removeImageButton) removeImageButton.hidden = true;
    if (removeBackgroundImageButton) removeBackgroundImageButton.hidden = true;
    updateAvatarCropControls(badgeForm);
    scheduleAutoSave(0, { showStatus: true });
  });
}

function isAdminRole(role = '') {
  return role === 'admin' || role === 'super_admin';
}

function getAccountRights(account = {}) {
  const role = normalizeRoleName(account.role || 'member');
  if (Array.isArray(account.rights) && account.rights.length) return [...new Set(account.rights)];
  return [...(ADMIN_ROLES[role]?.rights || [])];
}

function isSuperAdminAccount(account = {}) {
  const role = normalizeRoleName(account.role || 'member');
  return role === 'super_admin' || role === 'admin' || normalizeAdminEmail(account.email || '') === 'bouddha692026@icloud.com' || normalizeAdminEmail(account.email || '') === 'admin@bouddhaandco.fr';
}

function ensureDefaultAdminAccount() {
  const existing = getAdminAccounts();
  const defaultAdmin = {
    email: 'bouddha692026@icloud.com',
    username: 'Bouddha',
    password: 'bouddha2026',
    role: 'super_admin',
    rights: Object.keys(ADMIN_RIGHTS),
    createdAt: new Date().toISOString(),
  };

  const hasDefaultAdmin = existing.some((account) => {
    return normalizeAdminEmail(account.email || '') === normalizeAdminEmail(defaultAdmin.email) ||
      normalizeUsername(account.username || '') === normalizeUsername(defaultAdmin.username);
  });

  if (!hasDefaultAdmin) {
    saveAdminAccounts([defaultAdmin, ...existing]);
    return;
  }

  const nextAccounts = existing.map((account) => {
    const isTarget = normalizeAdminEmail(account.email || '') === normalizeAdminEmail(defaultAdmin.email) ||
      normalizeUsername(account.username || '') === normalizeUsername(defaultAdmin.username);

    if (!isTarget) return account;

    return {
      ...account,
      email: account.email || defaultAdmin.email,
      username: account.username || defaultAdmin.username,
      password: String(account.password || defaultAdmin.password),
      role: 'super_admin',
      rights: Object.keys(ADMIN_RIGHTS),
    };
  });

  saveAdminAccounts(nextAccounts);
}

function getStoredAdminSession() {
  try {
    const directSession = JSON.parse(localStorage.getItem(ADMIN_SESSION_KEY) || 'null');
    if (directSession && typeof directSession === 'object') {
      const database = getAppDatabase();
      database.session = directSession;
      saveAppDatabase(database);
      return directSession;
    }
  } catch {
    // Ignore invalid JSON and fall back to the app database.
  }

  const database = getAppDatabase();
  if (database.session) {
    try {
      localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(database.session));
    } catch {
      // Ignore storage failures.
    }
    return database.session;
  }

  return null;
}

function setStoredAdminSession(user = null) {
  const database = getAppDatabase();

  if (!user) {
    database.session = null;
    saveAppDatabase(database);
    return;
  }

  const nextSession = {
    loggedIn: true,
    username: user.username || 'Bouddha',
    email: user.email || '',
    role: normalizeRoleName(user.role || 'member'),
    authorTitle: normalizeManuscriptAuthorRole(user.authorTitle || 'auteur'),
    rights: Array.isArray(user.rights) ? user.rights : getAccountRights(user),
    provider: user.provider || 'local',
    avatar: user.avatar || user.picture || user.photoURL || null,
    bio: user.bio || '',
    soulmateName: user.soulmateName || '',
    badge: normalizeUserBadge(user.badge),
    loggedAt: new Date().toISOString(),
  };

  database.session = nextSession;
  saveAppDatabase(database);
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

function getCommentAudienceRole(comment = {}) {
  const authorRole = String(comment.authorRole || 'admin').trim().toLowerCase();
  if (authorRole === 'admin' || authorRole === 'super_admin') return 'admin';
  return 'member';
}

function getCommentParticipantKey(session = getStoredAdminSession()) {
  return normalizeAdminEmail(session?.email || '') || normalizeUsername(session?.username || '') || '';
}

function isCommentUnreadForSession(comment = {}, session = getStoredAdminSession()) {
  const participantKey = getCommentParticipantKey(session);
  if (!participantKey) return false;

  const authorKey = String(comment.authorId || '').trim();
  if (authorKey && authorKey === participantKey) return false;
  if (Array.isArray(comment.readBy) && comment.readBy.includes(participantKey)) return false;
  return !comment.readAt;
}

function getPendingManuscripts() {
  return getStoredSubmittedManuscripts().filter((manuscript) => manuscript.status !== 'approved');
}

function getUnreadAuthorModerationMessageCount(session = getStoredAdminSession()) {
  return getPendingManuscripts().reduce((count, manuscript) => {
    return count + getManuscriptComments(manuscript)
      .filter((comment) => isCommentUnreadForSession(comment, session))
      .length;
  }, 0);
}

function markAuthorModerationMessagesRead(manuscripts = [], session = getStoredAdminSession()) {
  const participantKey = getCommentParticipantKey(session);
  if (!participantKey) return;

  const commentStore = getManuscriptCommentStore();
  let hasChanges = false;

  manuscripts.forEach((manuscript) => {
    const commentKey = getManuscriptCommentKey(manuscript);
    const comments = commentStore[commentKey];
    if (!Array.isArray(comments)) return;

    commentStore[commentKey] = comments.map((comment) => {
      if (!isCommentUnreadForSession(comment, session)) return comment;
      hasChanges = true;
      const readBy = Array.isArray(comment.readBy) ? comment.readBy : [];
      return { ...comment, readBy: [...new Set([...readBy, participantKey])] };
    });
  });

  if (hasChanges) saveManuscriptCommentStore(commentStore);
}

function createAuthorModerationMessageId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `author-message-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isSafeDiscordChannelUrl(value, channelId) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:'
      && url.hostname === 'discord.com'
      && url.pathname === `/channels/${DISCORD_GUILD_ID}/${channelId}`;
  } catch {
    return false;
  }
}

function normalizeDiscordPublicChannel(channel = {}) {
  const id = String(channel.id || '').trim();
  const label = String(channel.label || '').trim();
  const url = String(channel.url || '').trim();
  const position = Number(channel.position);

  if (!/^\d{17,20}$/.test(id) || !label || label.length > 100 || !isSafeDiscordChannelUrl(url, id)) {
    return null;
  }

  return {
    id,
    label,
    url,
    position: Number.isFinite(position) ? position : Number.MAX_SAFE_INTEGER,
  };
}

function getConfiguredDiscordPublicChannels(payload = {}) {
  const rawChannels = Array.isArray(payload) ? payload : payload.channels;
  if (!Array.isArray(rawChannels)) return [];

  const channelIds = new Set();
  return rawChannels
    .map(normalizeDiscordPublicChannel)
    .filter((channel) => channel && !channelIds.has(channel.id) && channelIds.add(channel.id))
    .sort((first, second) => first.position - second.position || first.label.localeCompare(second.label, 'fr'))
    .map(({ id, label, url }) => ({ id, label, url }));
}

function getDiscordPublicChannels() {
  return discordPublicChannels.length ? discordPublicChannels : DEFAULT_DISCORD_CHANNELS;
}

async function loadDiscordPublicChannels() {
  try {
    const response = await fetch(DISCORD_PUBLIC_CHANNELS_PATH, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`Configuration Discord indisponible (${response.status}).`);

    const channels = getConfiguredDiscordPublicChannels(await response.json());
    if (!channels.length) throw new Error('Aucun canal public Discord valide dans la configuration.');

    discordPublicChannels = channels;
  } catch (error) {
    console.warn('Unable to load Discord public channels; using the primary channel.', error);
    discordPublicChannels = [...DEFAULT_DISCORD_CHANNELS];
  }

  const bubble = document.getElementById('author-message-bubble');
  if (bubble && !bubble.hidden) renderAuthorModerationMessages(getStoredAdminSession());
}

function renderAuthorModerationMessages(session = getStoredAdminSession()) {
  const list = document.getElementById('author-message-list');
  const selector = document.getElementById('author-message-channel');
  const channelLink = document.getElementById('open-author-message-channel');
  if (!list) return;

  const channels = getDiscordPublicChannels();
  const selectedChannelId = channels.some((item) => item.id === selector?.value)
    ? selector.value
    : channels[0].id;
  if (selector) {
    selector.innerHTML = channels.map((channel) => {
      return `<option value="${escapeHtml(channel.id)}" ${channel.id === selectedChannelId ? 'selected' : ''}># ${escapeHtml(channel.label)}</option>`;
    }).join('');
  }

  const channel = channels.find((item) => item.id === (selector?.value || selectedChannelId)) || channels[0];
  if (selector) selector.value = channel.id;
  if (channelLink) channelLink.href = channel.url;
  list.innerHTML = `
    <section class="author-message-thread">
      <h3># ${escapeHtml(channel.label)}</h3>
      <p class="author-message-thread-status">Discussion externe sur Discord</p>
      <p class="author-message-empty">Ouvrez Discord pour consulter les messages du canal et participer à la discussion avec les autres membres connectés.</p>
    </section>
  `;
}

function syncAuthorModerationBubble(session = getStoredAdminSession()) {
  const trigger = document.getElementById('open-author-message-bubble');
  const bubble = document.getElementById('author-message-bubble');
  const unreadCount = document.getElementById('author-message-unread-count');
  if (!trigger || !bubble || !unreadCount) return;

  const isVisible = Boolean(session?.loggedIn);
  const unread = 0;

  trigger.hidden = !isVisible || !bubble.hidden;
  if (!isVisible) {
    bubble.hidden = true;
    bubble.classList.remove('is-minimized');
    trigger.setAttribute('aria-expanded', 'false');
    unreadCount.hidden = true;
    return;
  }

  unreadCount.hidden = true;
  trigger.setAttribute('aria-label', 'Ouvrir les canaux Discord');
}

function openAuthorModerationBubble() {
  const session = getStoredAdminSession();
  const bubble = document.getElementById('author-message-bubble');
  const trigger = document.getElementById('open-author-message-bubble');
  const input = document.getElementById('author-message-input');
  const selector = document.getElementById('author-message-channel');
  if (!session?.loggedIn || !bubble || !trigger || !input) return;

  renderAuthorModerationMessages(session);
  bubble.hidden = false;
  bubble.classList.remove('is-minimized');
  trigger.hidden = true;
  trigger.setAttribute('aria-expanded', 'true');
  const minimizeButton = document.getElementById('minimize-author-message-bubble');
  if (minimizeButton) {
    minimizeButton.textContent = '−';
    minimizeButton.setAttribute('aria-label', 'Réduire la discussion');
    minimizeButton.setAttribute('aria-expanded', 'true');
  }
  selector?.focus();
}

function closeAuthorModerationBubble() {
  const bubble = document.getElementById('author-message-bubble');
  const trigger = document.getElementById('open-author-message-bubble');
  if (bubble) {
    bubble.hidden = true;
    bubble.classList.remove('is-minimized');
  }
  syncAuthorModerationBubble(getStoredAdminSession());
  trigger?.setAttribute('aria-expanded', 'false');
  trigger?.focus();
}

function toggleAuthorModerationBubble() {
  const bubble = document.getElementById('author-message-bubble');
  const minimizeButton = document.getElementById('minimize-author-message-bubble');
  if (!bubble || !minimizeButton) return;

  const isMinimized = bubble.classList.toggle('is-minimized');
  minimizeButton.textContent = isMinimized ? '+' : '−';
  minimizeButton.setAttribute('aria-label', isMinimized ? 'Agrandir la discussion' : 'Réduire la discussion');
  minimizeButton.setAttribute('aria-expanded', String(!isMinimized));
  if (!isMinimized) document.getElementById('author-message-input')?.focus();
}

function saveAuthorModerationReply(message = '') {
  const session = getStoredAdminSession();
  const cleanMessage = String(message || '').trim();
  const channelId = String(document.getElementById('author-message-channel')?.value || '');
  const channels = getDiscordPublicChannels();
  const channel = channels.find((item) => item.id === channelId) || channels[0];
  if (!session?.loggedIn || !cleanMessage || !channel) return false;

  const preparedMessage = `[Bouddha & Co · #${channel.label}] ${String(session.username || 'Membre').trim() || 'Membre'} : ${cleanMessage}`;
  return navigator.clipboard.writeText(preparedMessage)
    .then(() => ({ copied: true, channel }))
    .catch(() => ({ copied: false, channel, preparedMessage }));
}

function setupDiscordChannelBubble() {
  const trigger = document.getElementById('open-author-message-bubble');
  const closeButton = document.getElementById('close-author-message-bubble');
  const minimizeButton = document.getElementById('minimize-author-message-bubble');
  const selector = document.getElementById('author-message-channel');
  const channelLink = document.getElementById('open-author-message-channel');
  const form = document.getElementById('author-message-form');
  const input = document.getElementById('author-message-input');
  const bubble = document.getElementById('author-message-bubble');

  if (!trigger || !closeButton || !minimizeButton || !selector || !channelLink || !form || !input || !bubble) return;

  trigger.addEventListener('click', openAuthorModerationBubble);
  closeButton.addEventListener('click', closeAuthorModerationBubble);
  minimizeButton.addEventListener('click', toggleAuthorModerationBubble);
  selector.addEventListener('change', () => renderAuthorModerationMessages(getStoredAdminSession()));
  bubble.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeAuthorModerationBubble();
    }
  });
  void loadDiscordPublicChannels();
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const result = await saveAuthorModerationReply(input.value);
    if (!result) {
      showActionToast('Écrivez un message avant de continuer.', true);
      input.focus();
      return;
    }

    channelLink.href = result.channel.url;
    if (result.copied) {
      input.value = '';
      showActionToast('Message copié. Ouvrez Discord puis collez-le dans le canal.');
      return;
    }

    input.value = result.preparedMessage;
    input.select();
    showActionToast('Copie indisponible. Le message est prêt à être copié.', true);
  });
}

function isManuscriptOwnedBySession(manuscript = {}, session = getStoredAdminSession()) {
  if (!session?.loggedIn) return false;

  const sessionEmail = normalizeAdminEmail(session.email || '');
  const sessionUsername = normalizeUsername(session.username || '');
  const manuscriptEmail = normalizeAdminEmail(manuscript.email || '');
  const manuscriptAuthor = normalizeUsername(manuscript.author || '');

  return Boolean(
    (sessionEmail && manuscriptEmail && sessionEmail === manuscriptEmail) ||
    (sessionUsername && manuscriptAuthor && sessionUsername === manuscriptAuthor)
  );
}

function getUnreadManuscriptCommentCount(session = getStoredAdminSession()) {
  if (!session?.loggedIn) return 0;

  return getStoredSubmittedManuscripts()
    .filter((manuscript) => isManuscriptOwnedBySession(manuscript, session))
    .reduce((count, manuscript) => {
      const unreadCount = getManuscriptComments(manuscript)
        .filter((comment) => !comment.readAt)
        .length;
      return count + unreadCount;
    }, 0);
}

function markManuscriptCommentsRead(manuscripts = []) {
  const commentStore = getManuscriptCommentStore();
  let hasChanges = false;

  manuscripts.forEach((manuscript) => {
    const commentKey = getManuscriptCommentKey(manuscript);
    const comments = commentStore[commentKey];
    if (!Array.isArray(comments)) return;

    const nextComments = comments.map((comment) => {
      if (!comment || comment.readAt) return comment;
      hasChanges = true;
      return { ...comment, readAt: new Date().toISOString() };
    });
    commentStore[commentKey] = nextComments;
  });

  if (hasChanges) saveManuscriptCommentStore(commentStore);
}

function escapeHtml(value = '') {
  return String(value || '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  }[character]));
}

function formatProfileCommentDate(value = '') {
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

function syncUserCommentNotification(session = getStoredAdminSession()) {
  const notice = document.getElementById('header-comment-notice');
  const profileTrigger = document.getElementById('header-profile-trigger');
  if (!notice) return;

  const unreadCount = getUnreadManuscriptCommentCount(session);
  const hasUnreadComments = unreadCount > 0;
  notice.hidden = !hasUnreadComments;
  notice.textContent = unreadCount > 9 ? '9+' : String(unreadCount);
  notice.setAttribute('aria-label', hasUnreadComments
    ? `${unreadCount} nouveau${unreadCount > 1 ? 'x' : ''} commentaire${unreadCount > 1 ? 's' : ''}`
    : 'Aucun nouveau commentaire');

  if (profileTrigger?.dataset.openAdminAuth !== 'true') {
    profileTrigger?.setAttribute('aria-label', hasUnreadComments
      ? `Accéder à mon badge, ${unreadCount} nouveau${unreadCount > 1 ? 'x' : ''} commentaire${unreadCount > 1 ? 's' : ''}`
      : 'Accéder à mon badge');
  }

  syncAuthorModerationBubble(session);
}

function getAdminAuthModeTarget() {
  const session = getStoredAdminSession();
  return session?.loggedIn ? 'admin.html' : 'admin-login.html';
}

function openAdminAuthDialog(mode = 'login') {
  const modal = document.getElementById('admin-auth-modal');
  if (!modal || typeof modal.showModal !== 'function') return;

  const loginForm = document.getElementById('admin-login-dialog-form');
  const signupForm = document.getElementById('admin-signup-dialog-form');
  const tabs = document.querySelectorAll('.admin-auth-tab');

  tabs.forEach((tab) => {
    const isActive = tab.dataset.authMode === mode;
    tab.classList.toggle('is-active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
    tab.setAttribute('tabindex', isActive ? '0' : '-1');
  });

  const isLogin = mode === 'login';
  if (loginForm) {
    loginForm.hidden = !isLogin;
    loginForm.setAttribute('aria-hidden', String(!isLogin));
  }
  if (signupForm) {
    signupForm.hidden = isLogin;
    signupForm.setAttribute('aria-hidden', String(isLogin));
  }

  modal.showModal();
}

function closeAdminAuthDialog() {
  const modal = document.getElementById('admin-auth-modal');
  if (modal && typeof modal.close === 'function') {
    modal.close();
  }
}

function authenticateAdmin(email, password) {
  const cleanedEmail = normalizeAdminEmail(email);
  const cleanedPassword = String(password || '').trim();
  const accounts = getAdminAccounts();

  const match = accounts.find((account) => {
    const accountEmail = normalizeAdminEmail(account.email || '');
    const accountUsername = normalizeUsername(account.username || '');
    const inputUsername = normalizeUsername(cleanedEmail);
    const sameEmail = accountEmail === cleanedEmail;
    const sameUsername = accountUsername === inputUsername || accountUsername === normalizeUsername(String(email || '').trim());
    const storedPassword = String(account.password || '').trim();
    const passwordMatches = storedPassword === cleanedPassword || storedPassword.toLowerCase() === cleanedPassword.toLowerCase();
    const isValidUser = (sameEmail || sameUsername) && passwordMatches;
    return isValidUser;
  });

  return match || null;
}

function createAdminAccount(email, password, username = '') {
  const cleanedEmail = normalizeAdminEmail(email);
  const cleanedPassword = String(password || '').trim();
  const cleanedUsername = String(username || '').trim();

  if (!cleanedEmail || !cleanedPassword) return { error: 'Adresse e-mail et mot de passe requis.' };
  if (!cleanedUsername) return { error: 'Le nom est requis.' };
  if (!/^[A-Za-zÀ-ÖØ-öø-ÿ]+$/.test(cleanedUsername)) return { error: 'Le nom ne doit contenir que des lettres, sans espaces ni chiffres.' };
  if (cleanedPassword.length < 6) return { error: 'Le mot de passe doit contenir au moins 6 caractères.' };

  const accounts = getAdminAccounts();
  const normalizedUsername = normalizeUsername(cleanedUsername);
  const emailExists = accounts.some((account) => normalizeAdminEmail(account.email || '') === cleanedEmail);
  const usernameExists = accounts.some((account) => normalizeUsername(account.username || '') === normalizedUsername);

  if (emailExists) return { error: 'Ce compte existe déjà.' };
  if (usernameExists) return { error: 'Ce nom est déjà utilisé. Choisissez un autre nom.' };

  const account = {
    email: cleanedEmail,
    password: cleanedPassword,
    username: cleanedUsername,
    role: 'member',
    rights: [],
    createdAt: new Date().toISOString(),
  };

  accounts.push(account);
  saveAdminAccounts(accounts);
  return { success: true, account };
}

function createAppleProfileSession() {
  const inputEmail = window.prompt('Adresse e-mail Apple', 'prenom@icloud.com');
  if (!inputEmail) return null;

  const cleanedEmail = normalizeAdminEmail(inputEmail);
  const displayName = window.prompt('Comment voulez-vous apparaître ?', 'Mon profil Apple') || 'Mon profil Apple';
  const avatarUrl = `https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=240&q=80`;

  const accounts = getAdminAccounts();
  let existing = accounts.find((account) => normalizeAdminEmail(account.email || '') === cleanedEmail);

  if (!existing) {
    existing = {
      email: cleanedEmail,
      password: 'apple-oauth',
      username: String(displayName || 'Mon profil Apple').trim() || 'Mon profil Apple',
      role: 'member',
      rights: [],
      avatar: avatarUrl,
      provider: 'apple',
      createdAt: new Date().toISOString(),
    };
    accounts.push(existing);
    saveAdminAccounts(accounts);
  } else if (!existing.avatar) {
    existing.avatar = avatarUrl;
    existing.provider = 'apple';
    saveAdminAccounts(accounts);
  }

  return {
    username: existing.username || displayName || 'Mon profil Apple',
    email: cleanedEmail,
    role: normalizeRoleName(existing.role || 'member'),
    rights: getAccountRights(existing),
    avatar: existing.avatar || avatarUrl,
    provider: 'apple',
  };
}

function setupAdminAuthDialog() {
  const modal = document.getElementById('admin-auth-modal');
  const closeButton = document.getElementById('close-admin-auth');
  const loginForm = document.getElementById('admin-login-dialog-form');
  const signupForm = document.getElementById('admin-signup-dialog-form');
  const loginError = document.getElementById('admin-login-dialog-error');
  const signupError = document.getElementById('admin-signup-dialog-error');
  const brandLink = document.querySelector('[data-open-admin-auth="true"]');
  const headerLogoutButton = document.getElementById('header-logout-button');
  const tabs = document.querySelectorAll('.admin-auth-tab');
  const resetModal = document.getElementById('password-reset-modal');
  const resetForm = document.getElementById('password-reset-form');
  const resetMessage = document.getElementById('password-reset-message');
  const resetEmailPreview = document.getElementById('password-reset-email-preview');
  const resetEmailRecipient = document.getElementById('password-reset-recipient');
  const resetLinkButton = document.getElementById('password-reset-link-button');
  const resetUrl = document.getElementById('password-reset-url');
  const resetMailto = document.getElementById('password-reset-mailto');
  const copyResetCodeButton = document.getElementById('copy-password-reset-code');
  const closeResetButton = document.getElementById('close-password-reset');

  const openPasswordReset = () => {
    if (!resetModal) return;
    if (typeof resetModal.showModal === 'function') {
      resetModal.showModal();
    }
  };

  const closePasswordReset = () => {
    if (resetModal && typeof resetModal.close === 'function') {
      resetModal.close();
    }
  };

  const createPasswordResetLink = (email = '') => {
    const cleanEmail = normalizeAdminEmail(email);
    const token = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const url = new URL('reset-password.html', window.location.href);
    url.searchParams.set('email', cleanEmail);
    url.searchParams.set('token', token);

    return {
      token,
      url: url.toString(),
      mailtoUrl: `mailto:${encodeURIComponent(cleanEmail || 'contact@bouddhaandco.fr')}?subject=${encodeURIComponent('Réinitialisation de votre mot de passe')}&body=${encodeURIComponent([
        'Bonjour,',
        '',
        'Vous avez demandé une réinitialisation de votre mot de passe sur Bouddha & Co.',
        '',
        'Cliquez sur le lien ci-dessous pour créer un nouveau mot de passe :',
        url.toString(),
        '',
        'Si vous n’êtes pas à l’origine de cette demande, vous pouvez ignorer cet e-mail.',
        '',
        'Merci pour votre confiance,',
        'L’équipe Bouddha & Co',
      ].join('\n'))}`,
    };
  };

  const triggerPasswordReset = (email = '') => {
    const normalizedEmail = String(email || '').trim();
    const resetData = createPasswordResetLink(normalizedEmail);

    if (resetEmailRecipient) {
      resetEmailRecipient.textContent = normalizedEmail || 'vous';
    }

    if (resetEmailPreview) {
      resetEmailPreview.hidden = false;
    }

    if (resetLinkButton) {
      resetLinkButton.href = resetData.url;
      resetLinkButton.textContent = 'Réinitialiser mon mot de passe';
    }

    if (resetUrl) {
      resetUrl.href = resetData.url;
      resetUrl.textContent = resetData.url;
    }

    if (resetMailto) {
      resetMailto.href = resetData.mailtoUrl;
    }

    if (copyResetCodeButton) {
      copyResetCodeButton.dataset.link = resetData.url;
    }

    return resetData;
  };

  document.querySelectorAll('[data-open-reset="true"]').forEach((button) => {
    button.addEventListener('click', () => {
      openPasswordReset();
      closeAdminAuthDialog();
    });
  });

  closeResetButton?.addEventListener('click', closePasswordReset);
  resetModal?.addEventListener('click', (event) => {
    if (event.target === resetModal) closePasswordReset();
  });

  copyResetCodeButton?.addEventListener('click', async () => {
    const link = copyResetCodeButton.dataset.link || (resetUrl ? resetUrl.textContent : '');
    if (!link) return;

    try {
      await navigator.clipboard.writeText(link);
      showActionToast('Lien copié');
      if (resetMessage) {
        resetMessage.hidden = false;
        resetMessage.textContent = 'Le lien de réinitialisation a été copié.';
      }
    } catch {
      showActionToast('Échec de la copie', true);
      if (resetMessage) {
        resetMessage.hidden = false;
        resetMessage.textContent = 'Lien de réinitialisation : ' + link;
      }
    }
  });

  resetForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(resetForm);
    const targetEmail = String(formData.get('resetEmail') || '').trim();
    const accountExists = getAdminAccounts().some((account) => normalizeAdminEmail(account.email || '') === normalizeAdminEmail(targetEmail));

    if (!targetEmail || !accountExists) {
      showActionToast('Échec de l’envoi', true);
      if (resetMessage) {
        resetMessage.hidden = false;
        resetMessage.textContent = 'Aucun compte associé à cette adresse n’a été trouvé.';
        resetMessage.classList.remove('admin-message-success');
        resetMessage.classList.add('admin-message-error');
      }
      return;
    }

    try {
      const response = await fetch('http://localhost:4100/api/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail }),
      });
      const data = await response.json();

      if (!response.ok) {
        showActionToast('Échec de l’envoi', true);
        if (resetMessage) {
          resetMessage.hidden = false;
          resetMessage.textContent = data.message || 'Erreur lors de l’envoi du message.';
          resetMessage.classList.remove('admin-message-success');
          resetMessage.classList.add('admin-message-error');
        }
        return;
      }

      const resetData = triggerPasswordReset(targetEmail);
      if (resetData.url) {
        const form = document.getElementById('admin-login-form');
        if (form) {
          const emailInput = form.querySelector('input[name="email"]');
          if (emailInput) emailInput.value = targetEmail;
        }
      }

      if (resetMessage) {
        resetMessage.hidden = false;
        resetMessage.textContent = `Le message de récupération a bien été envoyé à ${targetEmail}. Vérifie ta boîte mail.`;
        resetMessage.classList.remove('admin-message-error');
        resetMessage.classList.add('admin-message-success');
      }
      showActionToast('Message de récupération envoyé');
    } catch (error) {
      showActionToast('Échec de l’envoi', true);
      if (resetMessage) {
        resetMessage.hidden = false;
        resetMessage.textContent = 'Le serveur de récupération est indisponible.';
        resetMessage.classList.remove('admin-message-success');
        resetMessage.classList.add('admin-message-error');
      }
    }
  });

  const resetAuthMessages = () => {
    if (loginError) {
      loginError.hidden = true;
      loginError.textContent = '';
      loginError.classList.remove('admin-message-success');
    }

    if (signupError) {
      signupError.hidden = true;
      signupError.textContent = '';
      signupError.classList.remove('admin-message-success');
    }
  };

  const openLogin = () => {
    resetAuthMessages();
    openAdminAuthDialog('login');
  };

  brandLink?.addEventListener('click', (event) => {
    event.preventDefault();
    const session = getStoredAdminSession();

    if (session?.loggedIn) {
      const sessionRole = normalizeRoleName(session?.role || 'guest');

      if (sessionRole === 'guest') {
        setStoredAdminSession(null);
        syncBrandAvatarFromSession();
        window.location.href = 'index.html';
        return;
      }

      openUserProfileModal();
      return;
    }

    openLogin();
  });

  headerLogoutButton?.addEventListener('click', () => {
    const session = getStoredAdminSession();

    if (session?.loggedIn) {
      setStoredAdminSession(null);
      syncBrandAvatarFromSession();
      window.location.href = 'index.html';
      return;
    }

    openLogin();
  });

  closeButton?.addEventListener('click', closeAdminAuthDialog);
  modal?.addEventListener('click', (event) => {
    if (event.target === modal) closeAdminAuthDialog();
  });

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const mode = tab.dataset.authMode || 'login';
      if (mode === 'login') {
        openLogin();
        return;
      }
      resetAuthMessages();
      openAdminAuthDialog('signup');
    });
  });

  loginForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const formData = new FormData(loginForm);
    const email = String(formData.get('email') || '').trim();
    const password = String(formData.get('password') || '').trim();

    const account = authenticateAdmin(email, password) || (
      (normalizeAdminEmail(email) === 'bouddha692026@icloud.com' || normalizeAdminEmail(email) === 'admin@bouddhaandco.fr') && 
      (password === 'bouddha2026' || password === 'Bouddha2026')
        ? { email: normalizeAdminEmail(email), username: 'Bouddha', role: 'admin' }
        : null
    );

    if (!account) {
      resetAuthMessages();
      showActionToast('Échec de la connexion', true);
      if (loginError) {
        loginError.hidden = false;
        loginError.textContent = 'Identifiants invalides. Vérifiez votre adresse e-mail et votre mot de passe.';
      }
      return;
    }

    const nextRole = normalizeRoleName(account.role || (isSuperAdminAccount(account) ? 'super_admin' : 'guest'));
    setStoredAdminSession({
      username: account.username || account.email?.split('@')[0] || 'Bouddha',
      email: account.email || email,
      role: nextRole,
      rights: getAccountRights(account),
      provider: account.provider || 'local',
      avatar: account.avatar || account.picture || account.photoURL || null,
    });
    closeAdminAuthDialog();
    window.location.href = isAdminRole(nextRole) ? 'admin.html' : 'index.html';
  });

  const appleLoginButton = document.getElementById('apple-signin-button');
  const appleSignupButton = document.getElementById('apple-signup-button');

  const handleAppleAuth = () => {
    const appleSession = createAppleProfileSession();
    if (!appleSession) return;

    setStoredAdminSession({
      username: appleSession.username,
      email: appleSession.email,
      role: appleSession.role,
      rights: appleSession.rights,
      provider: 'apple',
      avatar: appleSession.avatar,
    });

    closeAdminAuthDialog();
    window.location.href = 'index.html';
  };

  appleLoginButton?.addEventListener('click', handleAppleAuth);
  appleSignupButton?.addEventListener('click', handleAppleAuth);

  signupForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const formData = new FormData(signupForm);
    const username = String(formData.get('username') || '').trim();
    const email = String(formData.get('email') || '').trim();
    const password = String(formData.get('password') || '').trim();
    const confirmPassword = String(formData.get('confirmPassword') || '').trim();

    if (password !== confirmPassword) {
      showActionToast('Échec de la création du compte', true);
      if (signupError) {
        signupError.hidden = false;
        signupError.textContent = 'Les deux mots de passe ne correspondent pas.';
      }
      return;
    }

    const result = createAdminAccount(email, password, username);
    if (result.error) {
      resetAuthMessages();
      showActionToast('Échec de la création du compte', true);
      if (signupError) {
        signupError.hidden = false;
        signupError.textContent = result.error;
      }
      return;
    }

    resetAuthMessages();
    if (signupError) {
      signupError.hidden = false;
      signupError.textContent = 'Compte créé avec succès. Vous pouvez maintenant vous connecter avec votre adresse e-mail et votre mot de passe.';
      signupError.classList.add('admin-message-success');
    }
    showActionToast('Compte créé');

    signupForm.reset();
    openAdminAuthDialog('login');
  });

  ensureDefaultAdminAccount();
}

function parseStoryPagesData(value = '') {
  if (!value) return [];

  try {
    const decoded = decodeURIComponent(value);
    const parsed = JSON.parse(decoded);
    return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
  } catch {
    return [];
  }
}

function getStoryAuthorNameFromSession() {
  const session = getStoredAdminSession();
  const username = String(session?.username || '').trim();
  return username || 'Invité';
}

function promoteCurrentUserToAuthor(authorTitle = 'auteur') {
  const currentSession = getStoredAdminSession();
  if (!currentSession?.loggedIn) return { promoted: false, session: currentSession };

  const currentRole = normalizeRoleName(currentSession.role || 'member');
  if (isAdminRole(currentRole)) {
    return { promoted: false, session: currentSession };
  }

  const normalizedAuthorTitle = normalizeManuscriptAuthorRole(authorTitle);
  const wasAlreadyAuthor = currentRole === 'author';

  const accounts = getAdminAccounts();
  const accountIndex = accounts.findIndex((account) => {
    return normalizeAdminEmail(account.email || '') === normalizeAdminEmail(currentSession.email || '') ||
      normalizeUsername(account.username || '') === normalizeUsername(currentSession.username || '');
  });
  const authorAccount = {
    ...(accountIndex >= 0 ? accounts[accountIndex] : {
      email: currentSession.email || '',
      username: currentSession.username || 'Utilisateur',
      createdAt: new Date().toISOString(),
    }),
    role: 'author',
    authorTitle: normalizedAuthorTitle,
    rights: [],
  };

  if (accountIndex >= 0) {
    accounts[accountIndex] = authorAccount;
  } else {
    accounts.push(authorAccount);
  }
  saveAdminAccounts(accounts);

  const nextSession = {
    ...currentSession,
    loggedIn: true,
    role: 'author',
    authorTitle: normalizedAuthorTitle,
    rights: [],
  };
  setStoredAdminSession(nextSession);
  syncConnectedUserName();

  return { promoted: !wasAlreadyAuthor, session: nextSession };
}

function getAuthorPromotionCelebrationKey(session = {}) {
  const identity = normalizeAdminEmail(session.email || '') || normalizeUsername(session.username || '') || 'utilisateur';
  return `bouddha-author-promotion-celebrated:${identity}`;
}

function showAuthorPromotionCelebration(authorTitle = 'auteur', session = getStoredAdminSession()) {
  if (!session?.loggedIn || document.getElementById('author-promotion-celebration')) return;

  const celebrationKey = getAuthorPromotionCelebrationKey(session);
  try {
    if (localStorage.getItem(celebrationKey)) return;
    localStorage.setItem(celebrationKey, 'true');
  } catch {
    // Continue with a one-time DOM celebration if storage is unavailable.
  }

  const rankTitle = normalizeManuscriptAuthorRole(authorTitle) === 'autrice' ? 'Autrice' : 'Auteur';
  const celebration = document.createElement('section');
  const card = document.createElement('div');
  const streaks = document.createElement('div');
  const seal = document.createElement('div');
  const eyebrow = document.createElement('p');
  const title = document.createElement('h2');
  const message = document.createElement('p');

  celebration.id = 'author-promotion-celebration';
  celebration.className = 'author-promotion-celebration';
  celebration.setAttribute('role', 'status');
  celebration.setAttribute('aria-live', 'assertive');
  celebration.setAttribute('aria-label', `Bravo, tu es maintenant ${rankTitle}`);
  card.className = 'author-promotion-card';
  streaks.className = 'author-promotion-streaks';
  streaks.setAttribute('aria-hidden', 'true');
  seal.className = 'author-promotion-seal';
  seal.setAttribute('aria-hidden', 'true');
  seal.textContent = 'A';
  eyebrow.className = 'author-promotion-eyebrow';
  eyebrow.textContent = 'RANG DÉBLOQUÉ';
  title.textContent = `Bravo, tu es maintenant ${rankTitle} !`;
  message.textContent = 'Ta BD vient de rejoindre la chronique Bouddha & Co.';

  for (let index = 0; index < 6; index += 1) {
    streaks.append(document.createElement('span'));
  }

  card.append(streaks, seal, eyebrow, title, message);
  celebration.append(card);
  document.body.append(celebration);

  window.requestAnimationFrame(() => celebration.classList.add('is-visible'));
  window.clearTimeout(authorPromotionCelebrationTimer);
  authorPromotionCelebrationTimer = window.setTimeout(() => celebration.remove(), 4700);
}

function normalizeAuthorMatchValue(value = '') {
  return String(value || '').trim().toLowerCase();
}

function normalizeManuscriptAuthorRole(value = '') {
  return String(value || '').trim().toLocaleLowerCase('fr-FR') === 'autrice'
    ? 'autrice'
    : 'auteur';
}

function getManuscriptAuthorCredit(manuscript = {}, fallbackAuthor = 'Invité') {
  const role = normalizeManuscriptAuthorRole(manuscript.authorRole);
  const label = role === 'autrice' ? 'Autrice' : 'Auteur';
  const author = String(manuscript.author || fallbackAuthor).trim() || fallbackAuthor;
  return `${label} : ${author}`;
}

function isCurrentUserAllowedToEditStory(manuscriptAuthor = '', manuscriptEmail = '') {
  const session = getStoredAdminSession();
  if (!session?.loggedIn) return false;

  const sessionUsername = normalizeAuthorMatchValue(session.username || '');
  const sessionEmail = normalizeAuthorMatchValue(session.email || '');
  const targetAuthor = normalizeAuthorMatchValue(manuscriptAuthor);
  const targetEmail = normalizeAuthorMatchValue(manuscriptEmail);

  return Boolean(
    (sessionUsername && targetAuthor && sessionUsername === targetAuthor) ||
    (sessionEmail && targetEmail && sessionEmail === targetEmail)
  );
}

function persistStoryPageEdits() {
  if (!currentStoryPages.length) return;

  const session = getStoredAdminSession();
  if (!session?.loggedIn) return;

  const manuscriptTitle = String(currentEditableStoryContext.manuscriptTitle || currentStoryLabel || '').trim();
  const manuscriptAuthor = String(currentEditableStoryContext.manuscriptAuthor || '').trim();
  const manuscriptEmail = String(currentEditableStoryContext.manuscriptEmail || '').trim();
  const manuscripts = getStoredSubmittedManuscripts();
  const nextPages = currentStoryPages.filter(Boolean);

  const manuscriptIndex = manuscripts.findIndex((manuscript) => {
    const titleMatches = !manuscriptTitle || String(manuscript.title || '').trim() === manuscriptTitle;
    const authorMatches = !manuscriptAuthor || String(manuscript.author || '').trim() === manuscriptAuthor;
    const emailMatches = Boolean(manuscriptEmail) && String(manuscript.email || '').trim().toLowerCase() === manuscriptEmail.toLowerCase();
    const sessionEmailMatches = Boolean(session.email) && String(manuscript.email || '').trim().toLowerCase() === String(session.email || '').trim().toLowerCase();
    return titleMatches && (authorMatches || emailMatches || sessionEmailMatches);
  });

  if (manuscriptIndex === -1) return;

  const targetManuscript = manuscripts[manuscriptIndex];
  const cleanedPages = [...new Set(nextPages)];

  targetManuscript.pages = cleanedPages;
  targetManuscript.files = cleanedPages.map((page, index) => `page-${index + 1}`);
  targetManuscript.front = getPreferredStoryCover(cleanedPages) || cleanedPages[0] || targetManuscript.front || 'assets/images/portrait-placeholder.svg';
  targetManuscript.firstCover = targetManuscript.firstCover || cleanedPages[0] || '';
  targetManuscript.lastCover = targetManuscript.lastCover || cleanedPages[cleanedPages.length - 1] || '';

  try {
    saveSubmittedManuscripts(manuscripts);
    if (typeof setupChronicleExperience === 'function') {
      setupChronicleExperience();
    }
    showActionToast('Histoire mise à jour');
  } catch (error) {
    console.error('Story page persistence failed', error);
    showActionToast('Échec de la mise à jour', true);
  }
}

function sortStoryReaderPages(pages = []) {
  const entries = Array.isArray(pages) ? pages.filter(Boolean) : [];

  if (!entries.length) return entries;

  return [...entries]
    .map((page, index) => {
      const pageValue = typeof page === 'string' ? page : (page?.src || page?.url || page?.dataUrl || '');
      const isGeneratedUrl = /^(?:data:|blob:)/i.test(String(pageValue || ''));
      const pageName = isGeneratedUrl
        ? `page-${index + 1}`
        : (String(pageValue || '').split('/').pop() || `page-${index + 1}`);
      const pageInfo = getStoryPageSortInfo(pageName);

      return {
        page,
        originalIndex: index,
        pageName,
        pageInfo,
      };
    })
    .sort((a, b) => {
      if (a.pageInfo.isCover !== b.pageInfo.isCover) {
        return a.pageInfo.isCover ? -1 : 1;
      }

      if (a.pageInfo.number !== b.pageInfo.number) {
        return a.pageInfo.number - b.pageInfo.number;
      }

      const aHasNumber = a.pageInfo.number !== Number.MAX_SAFE_INTEGER;
      const bHasNumber = b.pageInfo.number !== Number.MAX_SAFE_INTEGER;
      if (!aHasNumber || !bHasNumber) return a.originalIndex - b.originalIndex;
      return a.pageName.localeCompare(b.pageName, 'fr', { numeric: true, sensitivity: 'base' });
    })
    .map(({ page }) => page);
}

function openStoryReader({
  pages = [],
  label = 'Histoire',
  startIndex = 0,
  canEdit = false,
  manuscriptTitle = '',
  manuscriptAuthor = '',
  manuscriptEmail = '',
  nextStoryLoader = null,
} = {}) {
  const modal = document.getElementById('story-reader-modal');
  const image = document.getElementById('story-reader-image');
  const title = document.getElementById('story-reader-title');
  const counter = document.getElementById('story-reader-counter');
  const prevButton = document.getElementById('story-reader-prev');
  const nextButton = document.getElementById('story-reader-next');
  const autoplayButton = document.getElementById('story-reader-autoplay');
  const fullscreenButton = document.getElementById('story-reader-fullscreen');
  const readerStage = modal?.querySelector('.story-reader-stage');
  const moveLeftButton = document.getElementById('story-reader-move-left');
  const moveRightButton = document.getElementById('story-reader-move-right');
  const deletePageButton = document.getElementById('story-reader-delete-page');

  if (!modal || !image || !title || !counter) return;

  const storyPages = sortStoryReaderPages(pages);
  if (!storyPages.length) return;

  if (storyReaderAutoPlayTimer) {
    window.clearInterval(storyReaderAutoPlayTimer);
    storyReaderAutoPlayTimer = null;
  }

  currentStoryPages = storyPages;
  currentStoryLabel = String(label || 'Histoire').trim() || 'Histoire';
  currentEditableStoryContext = {
    manuscriptTitle: String(manuscriptTitle || currentStoryLabel || '').trim(),
    manuscriptAuthor: String(manuscriptAuthor || '').trim(),
    manuscriptEmail: String(manuscriptEmail || '').trim(),
  };
  modal.classList.toggle('can-edit-pages', Boolean(canEdit));
  currentStoryIndex = clamp(startIndex, 0, storyPages.length - 1);
  let readerWheelLocked = false;
  let readerTouchStartY = 0;

  const syncReader = () => {
    const currentPage = currentStoryPages[currentStoryIndex] || storyPages[0];
    image.src = currentPage || '';
    image.alt = `${currentStoryLabel} - page ${currentStoryIndex + 1}`;
    image.title = currentStoryPages.length > 1 || nextStoryLoader ? 'Cliquer pour avancer' : 'Ouvrir la page';
    image.style.cursor = currentStoryPages.length > 1 || nextStoryLoader ? 'pointer' : 'default';
    title.textContent = currentStoryLabel;
    counter.textContent = `${currentStoryIndex + 1} / ${currentStoryPages.length}`;
    prevButton.disabled = currentStoryIndex <= 0;
    prevButton.textContent = currentStoryIndex <= 0 ? 'Début' : 'Précédent';
    const isLastPage = currentStoryIndex >= currentStoryPages.length - 1;
    nextButton.textContent = isLastPage ? (nextStoryLoader ? 'Histoire suivante' : 'Fermer') : 'Suivant';
    nextButton.setAttribute('aria-label', isLastPage ? (nextStoryLoader ? 'Commencer l’histoire suivante' : 'Fermer le lecteur') : 'Afficher la page suivante');

    if (moveLeftButton) {
      moveLeftButton.hidden = !canEdit;
      moveLeftButton.disabled = !canEdit || currentStoryIndex <= 0;
    }
    if (moveRightButton) {
      moveRightButton.hidden = !canEdit;
      moveRightButton.disabled = !canEdit || currentStoryIndex >= currentStoryPages.length - 1;
    }
    if (deletePageButton) {
      deletePageButton.hidden = !canEdit;
      deletePageButton.disabled = !canEdit || currentStoryPages.length <= 1;
    }

    if (autoplayButton) {
      const isAutoPlaying = Boolean(storyReaderAutoPlayTimer);
      autoplayButton.textContent = isAutoPlaying ? 'Arrêter' : 'Lecture auto';
      autoplayButton.classList.toggle('is-active', isAutoPlaying);
      autoplayButton.setAttribute('aria-pressed', String(isAutoPlaying));
    }
    if (fullscreenButton) {
      const isFullscreen = document.fullscreenElement === modal;
      fullscreenButton.textContent = isFullscreen ? 'Quitter le plein écran' : 'Plein écran';
      fullscreenButton.setAttribute('aria-pressed', String(isFullscreen));
    }
  };

  const stopAutoPlay = () => {
    if (storyReaderAutoPlayTimer) {
      window.clearInterval(storyReaderAutoPlayTimer);
      storyReaderAutoPlayTimer = null;
    }
    syncReader();
  };

  const startAutoPlay = () => {
    if (currentStoryPages.length <= 1) return;
    stopAutoPlay();
    storyReaderAutoPlayTimer = window.setInterval(async () => {
      if (currentStoryIndex >= currentStoryPages.length - 1) {
        await goForward();
        return;
      }

      currentStoryIndex += 1;
      syncReader();
    }, 2200);
    syncReader();
  };

  const goToPage = (nextIndex) => {
    if (storyReaderAutoPlayTimer) {
      stopAutoPlay();
    }
    currentStoryIndex = clamp(nextIndex, 0, currentStoryPages.length - 1);
    syncReader();
  };

  const goForward = async () => {
    if (currentStoryIndex < currentStoryPages.length - 1) {
      goToPage(currentStoryIndex + 1);
      return true;
    }

    if (!nextStoryLoader) {
      stopAutoPlay();
      modal.close();
      return false;
    }

    const loadFollowingStory = nextStoryLoader;
    nextButton.disabled = true;
    nextButton.textContent = 'Chargement…';
    try {
      const followingStory = await loadFollowingStory();
      const followingPages = sortStoryReaderPages(followingStory?.pages || []);
      if (!followingPages.length) {
        nextStoryLoader = null;
        syncReader();
        return false;
      }

      currentStoryPages = followingPages;
      currentStoryLabel = String(followingStory.label || 'Histoire').trim() || 'Histoire';
      canEdit = Boolean(followingStory.canEdit);
      currentEditableStoryContext = {
        manuscriptTitle: String(followingStory.manuscriptTitle || currentStoryLabel).trim(),
        manuscriptAuthor: String(followingStory.manuscriptAuthor || '').trim(),
        manuscriptEmail: String(followingStory.manuscriptEmail || '').trim(),
      };
      nextStoryLoader = followingStory.nextStoryLoader || null;
      currentStoryIndex = 0;
      modal.classList.toggle('can-edit-pages', canEdit);
      syncReader();
      return true;
    } finally {
      nextButton.disabled = false;
    }
  };

  prevButton.onclick = () => {
    if (currentStoryIndex <= 0) return;
    goToPage(currentStoryIndex - 1);
  };

  nextButton.onclick = () => { void goForward(); };

  if (moveLeftButton) {
    moveLeftButton.onclick = () => {
      if (!canEdit || currentStoryIndex <= 0) return;
      const nextPage = currentStoryPages[currentStoryIndex];
      currentStoryPages.splice(currentStoryIndex, 1);
      currentStoryPages.splice(currentStoryIndex - 1, 0, nextPage);
      currentStoryIndex -= 1;
      syncReader();
      persistStoryPageEdits();
    };
  }

  if (moveRightButton) {
    moveRightButton.onclick = () => {
      if (!canEdit || currentStoryIndex >= currentStoryPages.length - 1) return;
      const nextPage = currentStoryPages[currentStoryIndex];
      currentStoryPages.splice(currentStoryIndex, 1);
      currentStoryPages.splice(currentStoryIndex + 1, 0, nextPage);
      currentStoryIndex += 1;
      syncReader();
      persistStoryPageEdits();
    };
  }

  if (deletePageButton) {
    deletePageButton.onclick = () => {
      if (!canEdit || currentStoryPages.length <= 1) return;
      currentStoryPages.splice(currentStoryIndex, 1);
      if (currentStoryIndex >= currentStoryPages.length) {
        currentStoryIndex = currentStoryPages.length - 1;
      }
      syncReader();
      persistStoryPageEdits();
    };
  }

  autoplayButton.onclick = () => {
    if (storyReaderAutoPlayTimer) {
      stopAutoPlay();
      return;
    }
    startAutoPlay();
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement === modal) {
        await document.exitFullscreen();
      } else if (modal.requestFullscreen) {
        await modal.requestFullscreen({ navigationUI: 'hide' });
      } else {
        modal.classList.toggle('is-expanded-reader');
      }
      syncReader();
    } catch {
      modal.classList.toggle('is-expanded-reader');
      syncReader();
    }
  };

  if (fullscreenButton) fullscreenButton.onclick = toggleFullscreen;

  const handleFullscreenChange = () => syncReader();
  document.addEventListener('fullscreenchange', handleFullscreenChange);

  if (readerStage) {
    readerStage.onwheel = (event) => {
      if (Math.abs(event.deltaY) < 18 || readerWheelLocked) return;
      event.preventDefault();
      readerWheelLocked = true;
      if (event.deltaY > 0) void goForward();
      if (event.deltaY < 0 && currentStoryIndex > 0) goToPage(currentStoryIndex - 1);
      window.setTimeout(() => { readerWheelLocked = false; }, 420);
    };
    readerStage.ontouchstart = (event) => { readerTouchStartY = event.changedTouches?.[0]?.clientY || 0; };
    readerStage.ontouchend = (event) => {
      const endY = event.changedTouches?.[0]?.clientY || 0;
      const distance = readerTouchStartY - endY;
      if (Math.abs(distance) < 42) return;
      if (distance > 0) void goForward();
      if (distance < 0 && currentStoryIndex > 0) goToPage(currentStoryIndex - 1);
    };
  }

  image.onclick = () => { void goForward(); };

  const handleReaderKeydown = (event) => {
    if (!modal.open) return;

    if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
      event.preventDefault();
      prevButton.click();
      return;
    }

    if (event.key === 'ArrowRight' || event.key === 'PageDown' || event.key === ' ') {
      event.preventDefault();
      void goForward();
      return;
    }

    if (event.key === 'a' || event.key === 'A') {
      event.preventDefault();
      if (storyReaderAutoPlayTimer) {
        stopAutoPlay();
      } else {
        startAutoPlay();
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      stopAutoPlay();
      modal.close();
    }
  };

  modal.onkeydown = handleReaderKeydown;
  document.getElementById('story-reader-close').onclick = () => {
    stopAutoPlay();
    modal.close();
  };
  modal.onclick = (event) => {
    if (event.target === modal) {
      stopAutoPlay();
      modal.close();
    }
  };

  modal.addEventListener('close', () => {
    stopAutoPlay();
    image.onclick = null;
    modal.onkeydown = null;
    if (document.fullscreenElement === modal) document.exitFullscreen().catch(() => {});
    document.removeEventListener('fullscreenchange', handleFullscreenChange);
    if (readerStage) {
      readerStage.onwheel = null;
      readerStage.ontouchstart = null;
      readerStage.ontouchend = null;
    }
    if (fullscreenButton) fullscreenButton.onclick = null;
    if (autoplayButton) {
      autoplayButton.onclick = null;
    }
  }, { once: true });

  syncReader();

  if (typeof modal.showModal === 'function') {
    modal.showModal();
  } else {
    modal.setAttribute('open', 'open');
  }
}

function setupSelectionGlow() {
  const focusableBlocks = document.querySelectorAll('.timeline-card, .story-submission-form label');

  focusableBlocks.forEach((block) => {
    block.addEventListener('click', () => {
      focusableBlocks.forEach((item) => item.classList.remove('is-selected'));
      block.classList.add('is-selected');
    });

    block.addEventListener('focusin', () => {
      focusableBlocks.forEach((item) => item.classList.remove('is-selected'));
      block.classList.add('is-selected');
    });
  });
}

function setupNeonButtonMotion() {
  const buttons = document.querySelectorAll('.add-story-button');
  if (!shouldEnableMotion) return;

  buttons.forEach((button) => {
    let buttonFrame = null;
    let latestX = 0;
    let latestY = 0;

    const render = () => {
      const rect = button.getBoundingClientRect();
      const x = (latestX - rect.left) / rect.width;
      const y = (latestY - rect.top) / rect.height;
      const rotateY = (x - 0.5) * 4;
      const rotateX = (0.5 - y) * 4;
      button.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-2px)`;
      buttonFrame = null;
    };

    button.addEventListener('pointermove', (event) => {
      latestX = event.clientX;
      latestY = event.clientY;
      if (!buttonFrame) {
        buttonFrame = requestAnimationFrame(render);
      }
    });

    button.addEventListener('pointerleave', () => {
      button.style.transform = '';
    });
  });
}

async function openCardStoryReader(card) {
  if (!card) return;

  if (card.classList.contains('timeline-card-placeholder')) {
    const newestManuscript = chronicleTrack?.querySelector('.timeline-manuscript-card:last-of-type');
    if (newestManuscript) {
      const rawPages = newestManuscript.dataset.storyPages || '';
      const pages = parseStoryPagesData(rawPages);
      const label = newestManuscript.dataset.storyLabel || newestManuscript.querySelector('h3')?.textContent?.trim() || 'Histoire';
      if (pages.length) {
        openStoryReader({ pages, label });
        return;
      }
    }
    return;
  }

  const isUserProposal = card.classList.contains('timeline-manuscript-card');
  const label = card.dataset.storyLabel || card.querySelector('h3')?.textContent?.trim() || 'Histoire';
  const readableCards = [...(chronicleTrack?.querySelectorAll('.timeline-card[data-story-card]') || [])]
    .filter((item) => !item.classList.contains('timeline-card-placeholder'));
  const cardIndex = readableCards.indexOf(card);
  const nextCard = cardIndex >= 0 ? readableCards[cardIndex + 1] : null;
  const nextStoryLoader = nextCard ? () => getStoryReaderDescriptor(nextCard) : null;

  if (isUserProposal) {
    const rawPages = card.dataset.storyPages || '';
    const pages = parseStoryPagesData(rawPages);
    const manuscriptTitle = card.dataset.manuscriptTitle || label;
    const manuscriptAuthor = card.dataset.manuscriptAuthor || '';
    const manuscriptEmail = card.dataset.manuscriptEmail || '';
    const canEdit = isCurrentUserAllowedToEditStory(manuscriptAuthor, manuscriptEmail);
    if (pages.length) {
      openStoryReader({ pages, label, canEdit, manuscriptTitle, manuscriptAuthor, manuscriptEmail, nextStoryLoader });
    }
    return;
  }

  const adventureNumber = Number(card.dataset.adventureNumber || card.dataset.adventureIndex || 0);
  if (!adventureNumber) return;

  const frontImage = card.querySelector('.timeline-cover-front')?.getAttribute('src');
  const pages = await discoverAdventurePages(adventureNumber, frontImage, frontImage);
  if (pages.length) {
    openStoryReader({ pages, label, nextStoryLoader });
  }
}

async function getStoryReaderDescriptor(card) {
  if (!card) return null;

  const label = card.dataset.storyLabel || card.querySelector('h3')?.textContent?.trim() || 'Histoire';
  const readableCards = [...(chronicleTrack?.querySelectorAll('.timeline-card[data-story-card]') || [])]
    .filter((item) => !item.classList.contains('timeline-card-placeholder'));
  const cardIndex = readableCards.indexOf(card);
  const nextCard = cardIndex >= 0 ? readableCards[cardIndex + 1] : null;
  const nextStoryLoader = nextCard ? () => getStoryReaderDescriptor(nextCard) : null;

  if (card.classList.contains('timeline-manuscript-card')) {
    const pages = parseStoryPagesData(card.dataset.storyPages || '');
    const manuscriptTitle = card.dataset.manuscriptTitle || label;
    const manuscriptAuthor = card.dataset.manuscriptAuthor || '';
    const manuscriptEmail = card.dataset.manuscriptEmail || '';
    return {
      pages,
      label,
      canEdit: isCurrentUserAllowedToEditStory(manuscriptAuthor, manuscriptEmail),
      manuscriptTitle,
      manuscriptAuthor,
      manuscriptEmail,
      nextStoryLoader,
    };
  }

  const adventureNumber = Number(card.dataset.adventureNumber || card.dataset.adventureIndex || 0);
  if (!adventureNumber) return null;
  const frontImage = card.querySelector('.timeline-cover-front')?.getAttribute('src');
  const pages = await discoverAdventurePages(adventureNumber, frontImage, frontImage);
  return { pages, label, nextStoryLoader };
}

function getNewestManuscriptCard() {
  if (!chronicleTrack) return null;
  const manuscripts = [...chronicleTrack.querySelectorAll('.timeline-manuscript-card')];
  return manuscripts[manuscripts.length - 1] || null;
}

function openNewestSubmissionReader() {
  const newest = getNewestManuscriptCard();
  if (!newest) return;

  const rawPages = newest.dataset.storyPages || '';
  const pages = parseStoryPagesData(rawPages);
  const label = newest.dataset.storyLabel || newest.querySelector('h3')?.textContent?.trim() || 'Histoire';

  if (pages.length) {
    openStoryReader({ pages, label });
  }
}

function setupStoryReaderControls() {
  if (!chronicleTrack || chronicleTrack.dataset.storyReaderBound === 'true') return;
  chronicleTrack.dataset.storyReaderBound = 'true';

  chronicleTrack.addEventListener('click', async (event) => {
    const voteButton = event.target.closest('[data-vote]');
    if (voteButton) return;

    const storyButton = event.target.closest('.add-story-button');
    if (storyButton) return;

    const readerButton = event.target.closest('.timeline-story-open');
    const card = readerButton?.closest('.timeline-card');
    if (!readerButton || !card) return;

    await openCardStoryReader(card);
  });
}

menuToggle?.addEventListener('click', () => {
  const isOpen = nav?.classList.toggle('open');
  menuToggle.setAttribute('aria-expanded', String(Boolean(isOpen)));
  menuToggle.setAttribute('aria-label', isOpen ? 'Fermer le menu' : 'Ouvrir le menu');
});

nav?.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => {
    nav.classList.remove('open');
    menuToggle?.setAttribute('aria-expanded', 'false');
    menuToggle?.setAttribute('aria-label', 'Ouvrir le menu');
  });
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !nav?.classList.contains('open')) return;
  nav.classList.remove('open');
  menuToggle?.setAttribute('aria-expanded', 'false');
  menuToggle?.setAttribute('aria-label', 'Ouvrir le menu');
  menuToggle?.focus();
});

const reveals = document.querySelectorAll('.reveal');
const observer = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.18 });

reveals.forEach((element) => observer.observe(element));

const year = document.getElementById('year');
if (year) year.textContent = new Date().getFullYear();

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function syncBrandAvatarFromSession() {
  const brandMark = document.querySelector('.brand-mark');
  if (!brandMark) return;

  const fallbackLogo = 'assets/images/logo du site.png';
  const defaultLogoMarkup = `<img src="${fallbackLogo}" alt="Bouddha & Co" />`;

  try {
    const adminSession = JSON.parse(localStorage.getItem('bouddha-admin-auth') || 'null');
    const avatarUrl = adminSession?.avatar || adminSession?.picture || adminSession?.photoURL;

    if (avatarUrl) {
      brandMark.classList.add('has-avatar');
      brandMark.innerHTML = `<img src="${avatarUrl}" alt="Photo de profil ${adminSession?.username || 'utilisateur'}" />`;
      return;
    }
  } catch {
    // Ignore invalid session data and keep brand fallback.
  }

  brandMark.classList.remove('has-avatar');
  brandMark.innerHTML = defaultLogoMarkup;
}

function syncHeaderLogoFromSession(session = getStoredAdminSession(), badge = normalizeUserBadge(session?.badge)) {
  const headerLogo = document.querySelector('.header-logo');
  const headerBadge = document.querySelector('.header-user-badge');
  if (!headerLogo) return;

  const normalizedBadge = normalizeUserBadge(badge);
  const userAvatar = String(session?.avatar || session?.picture || session?.photoURL || '');
  const avatarSource = normalizedBadge.image || userAvatar;

  if (session?.loggedIn && avatarSource) {
    headerLogo.src = avatarSource;
    headerLogo.alt = `Avatar de ${session.username || 'l’utilisateur'}`;
    headerLogo.classList.add('is-user-avatar');
    if (headerBadge) headerBadge.hidden = true;
    return;
  }

  headerLogo.src = 'assets/images/logo du site.png';
  headerLogo.alt = 'Bouddha & Co';
  headerLogo.classList.remove('is-user-avatar');
  if (headerBadge) headerBadge.hidden = true;
}

function syncConnectedUserName() {
  const userMetaNode = document.querySelector('.header-user-meta');
  const userNameNode = document.querySelector('.header-user-name');
  const roleNode = document.querySelector('.header-user-role');
  if (!userNameNode) return;

  try {
    const adminSession = getStoredAdminSession();
    const userName = String(adminSession?.username || '').trim();
    const role = normalizeRoleName(adminSession?.role || 'guest');
    const resolvedRole = getRoleLabel(role, adminSession?.authorTitle);

    if (adminSession?.loggedIn && userName) {
      userNameNode.textContent = userName;
      userNameNode.hidden = false;
      if (userMetaNode) userMetaNode.hidden = false;
      if (roleNode) {
        roleNode.textContent = resolvedRole;
        roleNode.dataset.role = role;
        roleNode.hidden = false;
      }
      syncUserBadgeAppearance(adminSession);
      syncUserCommentNotification(adminSession);
      return;
    }
  } catch {
    // Ignore invalid session data and keep the name hidden.
  }

  userNameNode.textContent = '';
  userNameNode.hidden = true;
  if (userMetaNode) userMetaNode.hidden = true;
  if (roleNode) {
    roleNode.textContent = '';
    delete roleNode.dataset.role;
    roleNode.hidden = true;
  }
  syncUserBadgeAppearance(null);
  syncUserCommentNotification(null);
}

function saveUserProfileFromForm(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const formData = new FormData(form);
  const nextUsername = String(formData.get('username') || '').trim();
  const nextEmail = String(formData.get('email') || '').trim();
  const nextAuthorTitle = normalizeManuscriptAuthorRole(formData.get('authorTitle'));

  const currentSession = getStoredAdminSession();
  if (!currentSession?.loggedIn) {
    openAdminAuthDialog('login');
    showProfileSaveToast(true);
    return;
  }

  if (!nextUsername || !nextEmail) {
    window.alert('Le nom et l’adresse e-mail sont obligatoires.');
    showProfileSaveToast(true);
    return;
  }

  const accounts = getAdminAccounts();
  const matchIndex = accounts.findIndex((account) => {
    const sameEmail = normalizeAdminEmail(account.email || '') === normalizeAdminEmail(currentSession.email || '');
    const sameUsername = normalizeUsername(account.username || '') === normalizeUsername(currentSession.username || '');
    return sameEmail || sameUsername;
  });

  const accountToUpdate = matchIndex >= 0 ? accounts[matchIndex] : { email: currentSession.email || nextEmail, username: currentSession.username || nextUsername, role: currentSession.role || 'guest', rights: currentSession.rights || [] };

  const normalizedNextUsername = nextUsername.replace(/\s+/g, ' ');
  const duplicateUsername = accounts.some((account, index) => {
    if (index === matchIndex) return false;
    return normalizeUsername(account.username || '') === normalizeUsername(normalizedNextUsername);
  });

  if (duplicateUsername) {
    window.alert('Ce nom est déjà utilisé. Choisissez un autre nom.');
    showProfileSaveToast(true);
    return;
  }

  const updatedAccount = {
    ...accountToUpdate,
    username: normalizedNextUsername,
    email: nextEmail,
    role: normalizeRoleName(accountToUpdate.role || currentSession.role || 'guest'),
    rights: Array.isArray(accountToUpdate.rights) ? accountToUpdate.rights : (Array.isArray(currentSession.rights) ? currentSession.rights : []),
    avatar: accountToUpdate.avatar || currentSession.avatar || currentSession.picture || currentSession.photoURL || null,
    provider: accountToUpdate.provider || currentSession.provider || 'local',
    badge: normalizeUserBadge(accountToUpdate.badge || currentSession.badge),
    authorTitle: nextAuthorTitle,
  };

  try {
    if (matchIndex >= 0) {
      accounts[matchIndex] = updatedAccount;
    } else {
      accounts.push(updatedAccount);
    }

    saveAdminAccounts(accounts);

    const updatedSession = {
      ...currentSession,
      username: normalizedNextUsername,
      email: nextEmail,
      role: normalizeRoleName(updatedAccount.role || currentSession.role || 'guest'),
      rights: Array.isArray(updatedAccount.rights) ? updatedAccount.rights : (Array.isArray(currentSession.rights) ? currentSession.rights : []),
      avatar: updatedAccount.avatar || currentSession.avatar || currentSession.picture || currentSession.photoURL || null,
      provider: updatedAccount.provider || currentSession.provider || 'local',
      authorTitle: nextAuthorTitle,
      loggedIn: true,
    };

    setStoredAdminSession(updatedSession);
    syncConnectedUserName();
    syncUserBadgeAppearance(updatedSession);
    openUserProfileModal();
    showProfileSaveToast();
  } catch (error) {
    console.error('Profile persistence failed', error);
    showProfileSaveToast(true);
  }
}

function isSuperAdminSession(session = null) {
  const normalizedRole = normalizeRoleName(session?.role || 'guest');
  const email = normalizeAdminEmail(session?.email || '');
  return normalizedRole === 'super_admin' || email === 'bouddha692026@icloud.com' || email === 'admin@bouddhaandco.fr';
}

function deleteSubmittedManuscriptByIndex(index) {
  if (!Number.isInteger(Number(index))) return;

  const manuscripts = getStoredSubmittedManuscripts();
  const targetIndex = Number(index);
  const target = manuscripts[targetIndex];
  if (!target) return;
  const session = getStoredAdminSession();
  if (!isSuperAdminSession(session) && !isManuscriptOwnedBySession(target, session)) {
    showActionToast('Vous pouvez supprimer uniquement vos propres créations.', true);
    return;
  }

  const confirmedTitle = String(target.title || 'Cette création').trim() || 'Cette création';
  const shouldDelete = window.confirm(`Supprimer la création “${confirmedTitle}” ?`);
  if (!shouldDelete) return;

  try {
    const nextManuscripts = manuscripts.filter((_, itemIndex) => itemIndex !== targetIndex);
    saveSubmittedManuscripts(nextManuscripts);

    if (typeof setupChronicleExperience === 'function') {
      setupChronicleExperience();
    }

    const modal = document.getElementById('user-profile-modal');
    if (modal && typeof modal.showModal === 'function') {
      openUserProfileModal();
    }
    showActionToast('Création supprimée');
  } catch (error) {
    console.error('Manuscript deletion failed', error);
    showActionToast('Échec de la suppression', true);
  }
}

function openUserProfileModal() {
  const modal = document.getElementById('user-profile-modal');
  if (!modal) return;

  try {
    const session = getStoredAdminSession();
    if (!session?.loggedIn) {
      openAdminAuthDialog('login');
      return;
    }

    const username = String(session.username || 'Utilisateur').trim() || 'Utilisateur';
    const email = String(session.email || '').trim() || 'Aucun e-mail renseigné';
    const role = String(session.role || 'guest').trim() || 'guest';

    const titleNode = document.getElementById('user-profile-title');
    const roleNode = document.getElementById('user-profile-role');
    const namePreviewNode = document.getElementById('user-profile-name-preview');
    const emailPreviewNode = document.getElementById('user-profile-email-preview');
    const nameInput = document.getElementById('user-profile-name-input');
    const emailInput = document.getElementById('user-profile-email-input');
    const authorTitleInput = modal.querySelector(`input[name="authorTitle"][value="${normalizeManuscriptAuthorRole(session.authorTitle)}"]`);
    const creationList = document.getElementById('user-profile-creations-list');

    if (titleNode) titleNode.textContent = `Badge de ${username}`;
    if (namePreviewNode) namePreviewNode.textContent = username;
    if (roleNode) {
      const normalizedRole = normalizeRoleName(role);
      roleNode.textContent = getRoleLabel(normalizedRole, session.authorTitle);
      roleNode.dataset.role = normalizedRole;
    }
    if (emailPreviewNode) emailPreviewNode.textContent = email;
    if (nameInput) nameInput.value = username;
    if (emailInput) emailInput.value = email;
    if (authorTitleInput) authorTitleInput.checked = true;
    closeUserBadgeSettings();
    populateUserBadgeForm(session);
    syncUserBadgeAppearance(session);

    if (creationList) {
      const manuscripts = getStoredSubmittedManuscripts();
      const allowDelete = true;
      const userCreations = Array.isArray(manuscripts)
        ? manuscripts
            .map((item, index) => ({ ...item, __index: index }))
            .filter((item) => isManuscriptOwnedBySession(item, session))
        : [];
      const creationDetails = userCreations.map((item) => {
        const comments = getManuscriptComments(item);
        return {
          ...item,
          __comments: comments,
          __unreadCommentCount: comments.filter((comment) => !comment.readAt).length,
        };
      });

      creationList.innerHTML = creationDetails.length
        ? creationDetails.map((item) => {
            const unreadCommentLabel = item.__unreadCommentCount === 1
              ? 'Nouveau commentaire'
              : `${item.__unreadCommentCount} nouveaux commentaires`;
            const commentsMarkup = item.__comments.length
              ? `
                  <div class="user-profile-creation-comments">
                    ${item.__unreadCommentCount ? `<span class="user-profile-comment-notice">${unreadCommentLabel}</span>` : ''}
                    ${item.__comments.map((comment) => `
                      <article class="user-profile-comment-entry">
                        <p>${escapeHtml(comment.message)}</p>
                        <small>${escapeHtml(comment.author || 'Administration')} · ${formatProfileCommentDate(comment.createdAt)}</small>
                      </article>
                    `).join('')}
                  </div>
                `
              : '';

            return `
            <li class="user-profile-creation-item">
              <div class="user-profile-creation-copy">
                ${escapeHtml(item.title || 'Création sans titre')}
                <small>${item.submittedAt ? new Date(item.submittedAt).toLocaleDateString('fr-FR') : 'Créée récemment'}</small>
                ${commentsMarkup}
              </div>
              ${allowDelete ? `<button type="button" class="user-profile-delete-button" data-manuscript-delete-index="${item.__index}">Supprimer</button>` : ''}
            </li>
          `;
          }).join('')
        : '<li>Aucune création pour le moment.</li>';

      const creationsWithUnreadComments = creationDetails.filter((item) => item.__unreadCommentCount > 0);
      if (creationsWithUnreadComments.length) {
        markManuscriptCommentsRead(creationsWithUnreadComments);
        syncUserCommentNotification(session);
      }
    }

    if (typeof modal.showModal === 'function') {
      modal.showModal();
    } else {
      modal.setAttribute('open', 'open');
    }
  } catch {
    openAdminAuthDialog('login');
  }
}

function setupDynamicHeader() {
  const header = document.querySelector('.site-header');
  const brandLink = document.getElementById('header-profile-trigger');
  const profileTrigger = document.getElementById('header-profile-trigger');
  if (!header) return;

  let scrollFrame = null;
  const updateHeaderState = () => {
    const scrolled = window.scrollY > 18;
    header.classList.toggle('scrolled', scrolled);
    body.style.setProperty('--scroll-progress', String(Math.min(window.scrollY / 220, 1)));
  };

  const onScroll = () => {
    if (scrollFrame) return;
    scrollFrame = window.requestAnimationFrame(() => {
      updateHeaderState();
      scrollFrame = null;
    });
  };

  try {
    const adminSession = getStoredAdminSession();
    const sessionRole = normalizeRoleName(adminSession?.role || 'guest');
    const isLoggedIn = Boolean(adminSession?.loggedIn);
    const isAdminLoggedIn = Boolean(adminSession?.loggedIn && isAdminRole(sessionRole));
    const isGuestLoggedIn = Boolean(adminSession?.loggedIn && sessionRole === 'guest');
    const logoutButton = document.getElementById('header-logout-button');
    const dashboardButton = document.getElementById('header-dashboard-button');

    if (brandLink) {
      brandLink.setAttribute('href', '#');
      brandLink.setAttribute('aria-label', isLoggedIn ? 'Accéder à mon badge' : 'Se connecter');
      brandLink.setAttribute('data-open-admin-auth', String(!isLoggedIn));
    }

    if (profileTrigger) {
      profileTrigger.setAttribute('aria-label', isLoggedIn ? 'Accéder à mon badge' : 'Se connecter');
    }

    if (dashboardButton) {
      dashboardButton.hidden = !isAdminLoggedIn;
      dashboardButton.classList.toggle('is-visible', isAdminLoggedIn);
      dashboardButton.setAttribute('aria-label', 'Accéder au tableau de bord');
    }

    if (logoutButton) {
      logoutButton.textContent = isLoggedIn ? 'Se déconnecter' : 'Se connecter';
      logoutButton.classList.add('is-visible');
      logoutButton.hidden = false;
      logoutButton.setAttribute('aria-label', isLoggedIn ? 'Se déconnecter' : 'Se connecter');
    }
  } catch {
    const logoutButton = document.getElementById('header-logout-button');
    if (brandLink) {
      brandLink.setAttribute('href', 'index.html');
      brandLink.setAttribute('aria-label', 'Accéder à l’administration');
      brandLink.setAttribute('data-open-admin-auth', 'true');
    }
    if (profileTrigger) {
      profileTrigger.setAttribute('aria-label', 'Se connecter');
    }
    if (logoutButton) {
      logoutButton.textContent = 'Se connecter';
      logoutButton.hidden = false;
      logoutButton.classList.add('is-visible');
    }
  }

  profileTrigger?.addEventListener('click', (event) => {
    const session = getStoredAdminSession();

    if (session?.loggedIn) {
      event.preventDefault();
      openUserProfileModal();
      return;
    }

    event.preventDefault();
    openAdminAuthDialog('login');
  });

  const dashboardButton = document.getElementById('header-dashboard-button');
  dashboardButton?.addEventListener('click', () => {
    window.location.href = 'admin.html';
  });

  const closeProfileButton = document.getElementById('close-user-profile');
  closeProfileButton?.addEventListener('click', () => {
    const modal = document.getElementById('user-profile-modal');
    if (modal && typeof modal.close === 'function') {
      closeUserBadgeSettings();
      modal.close();
    }
  });

  const profileForm = document.getElementById('user-profile-form');
  profileForm?.addEventListener('submit', saveUserProfileFromForm);
  setupUserBadgeSettings();
  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const badgeTrigger = target.closest('#story-badge-settings-trigger');
    if (!badgeTrigger) return;

    event.preventDefault();
    const storyModal = document.getElementById('story-submission-modal');
    storyModal?.close();
    openUserProfileModal();
    openUserBadgeSettings();
  });

  document.getElementById('story-author-profile-trigger')?.addEventListener('click', () => {
    document.getElementById('story-submission-modal')?.close();
    openUserProfileModal();
  });

  const profileModal = document.getElementById('user-profile-modal');
  profileModal?.addEventListener('click', (event) => {
    const deleteButton = event.target.closest('[data-manuscript-delete-index]');
    if (!deleteButton) return;

    const manuscriptIndex = Number(deleteButton.dataset.manuscriptDeleteIndex);
    deleteSubmittedManuscriptByIndex(manuscriptIndex);
  });

  syncBrandAvatarFromSession();
  syncConnectedUserName();
  syncHeaderLogoFromSession();
  updateHeaderState();
  window.addEventListener('storage', (event) => {
    if (event.key === MANUSCRIPT_COMMENTS_STORAGE_KEY || event.key === 'bouddha-manuscripts') {
      syncUserCommentNotification();
    }
  });
  window.addEventListener('scroll', onScroll, { passive: true });
}

function setupCursorGlow() {
  if (prefersReducedMotion || !body || !window.matchMedia('(pointer: fine)').matches) return;

  const cursorGlow = document.createElement('div');
  cursorGlow.className = 'cursor-glow';
  body.appendChild(cursorGlow);
  let cursorFrame = null;
  let lastPulse = 0;
  let latestX = window.innerWidth / 2;
  let latestY = window.innerHeight / 2;

  const createPulse = (x, y) => {
    const pulse = document.createElement('span');
    pulse.className = 'cursor-pulse';
    pulse.style.left = `${x}px`;
    pulse.style.top = `${y}px`;
    body.appendChild(pulse);
    window.setTimeout(() => pulse.remove(), 320);
  };

  window.addEventListener('pointermove', (event) => {
    latestX = event.clientX;
    latestY = event.clientY;
    if (!cursorFrame) {
      cursorFrame = requestAnimationFrame(() => {
        cursorGlow.style.opacity = '1';
        cursorGlow.style.transform = `translate(${latestX - 240}px, ${latestY - 240}px)`;
        cursorFrame = null;
      });
    }

    const now = performance.now();
    if (now - lastPulse > 90 && Math.random() > 0.75) {
      createPulse(event.clientX, event.clientY);
      lastPulse = now;
    }
  });

  window.addEventListener('pointerleave', () => {
    cursorGlow.style.opacity = '0';
  });
}

function setupHeroStatsPulse() {
  const statBlocks = document.querySelectorAll('.hero-stats > div');
  statBlocks.forEach((item, index) => {
    item.style.animationDelay = `${index * 120}ms`;
    item.addEventListener('pointerenter', () => item.classList.add('is-active'));
    item.addEventListener('pointerleave', () => item.classList.remove('is-active'));
  });
}

function setupRevealSequence() {
  const elements = document.querySelectorAll('.reveal');
  elements.forEach((element, index) => {
    element.style.transitionDelay = `${index * 60}ms`;
  });
}

function setupNeonPointerParallax() {
  if (!shouldEnableMotion || !body) return;

  let pendingFrame = null;
  let latestX = window.innerWidth / 2;
  let latestY = window.innerHeight / 2;

  const render = () => {
    const xPercent = (latestX / window.innerWidth) * 100;
    const yPercent = (latestY / window.innerHeight) * 100;
    body.style.setProperty('--cursor-x', `${xPercent}%`);
    body.style.setProperty('--cursor-y', `${yPercent}%`);

    const shiftX = (xPercent - 50) * 0.2;
    const shiftY = (yPercent - 50) * 0.2;
    if (glowOne) glowOne.style.transform = `translate3d(${shiftX}px, ${shiftY}px, 0)`;
    if (glowTwo) glowTwo.style.transform = `translate3d(${-shiftX}px, ${-shiftY}px, 0)`;

    pendingFrame = null;
  };

  window.addEventListener('pointermove', (event) => {
    latestX = event.clientX;
    latestY = event.clientY;
    if (!pendingFrame) pendingFrame = requestAnimationFrame(render);
  });
}

function setupInteractiveCardTilt() {
  if (!shouldEnableMotion) return;

  const interactiveCards = document.querySelectorAll('.info-card, .person-card, .book-card, .comic-card, .edison-panel');
  interactiveCards.forEach((card) => {
    card.classList.add('interactive-card');
    let frame = null;
    let latestX = 0;
    let latestY = 0;

    const render = () => {
      const rect = card.getBoundingClientRect();
      const x = (latestX - rect.left) / rect.width;
      const y = (latestY - rect.top) / rect.height;
      const rotateY = clamp((x - 0.5) * 10, -5, 5);
      const rotateX = clamp((0.5 - y) * 10, -5, 5);
      card.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px)`;
      frame = null;
    };

    card.addEventListener('pointermove', (event) => {
      latestX = event.clientX;
      latestY = event.clientY;
      if (!frame) {
        frame = requestAnimationFrame(render);
      }
    });

    card.addEventListener('pointerleave', () => {
      card.style.transform = '';
    });
  });
}

function setupNeonParticles() {
  if (!shouldEnableMotion || !body) return;

  const particlesLayer = document.createElement('div');
  particlesLayer.className = 'neon-particles';
  particlesLayer.setAttribute('aria-hidden', 'true');

  const viewportArea = window.innerWidth * window.innerHeight;
  const particleCount = viewportArea >= 1_250_000 ? 8 : 4;
  for (let i = 0; i < particleCount; i += 1) {
    const particle = document.createElement('span');
    particle.className = 'neon-particle';
    const hue = 160 + Math.floor(Math.random() * 180);
    const left = Math.floor(Math.random() * 100);
    const size = (Math.random() * 7 + 4).toFixed(1);
    const duration = (Math.random() * 8 + 9).toFixed(2);
    const delay = (Math.random() * -14).toFixed(2);
    particle.style.setProperty('--hue', String(hue));
    particle.style.setProperty('--left', `${left}%`);
    particle.style.setProperty('--size', `${size}px`);
    particle.style.setProperty('--duration', `${duration}s`);
    particle.style.setProperty('--delay', `${delay}s`);
    particlesLayer.appendChild(particle);
  }

  body.appendChild(particlesLayer);
}

function setActiveNavLink(activeSectionId) {
  navLinks.forEach((link) => {
    const href = link.getAttribute('href');
    const isActive = href === `#${activeSectionId}`;
    link.classList.toggle('active', isActive);
  });
}

function setupSectionCinematics() {
  if (!pageSections.length) return;

  const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const section = entry.target;
      if (entry.isIntersecting) {
        section.classList.add('section-in-view');
        if (section.id) setActiveNavLink(section.id);
      } else {
        section.classList.remove('section-in-view');
      }
    });
  }, { threshold: 0.34, rootMargin: '-10% 0px -20% 0px' });

  pageSections.forEach((section) => sectionObserver.observe(section));
}

function setupEdisonOrbImage() {
  const edisonOrb = document.querySelector('.edison-orb');
  if (!edisonOrb) return;

  const image = edisonOrb.querySelector('img') || document.createElement('img');
  image.className = 'edison-orb-image';
  image.src = 'assets/Personnages/Edison.png';
  image.alt = "Portrait d'Edison";

  image.onerror = () => {
    edisonOrb.classList.add('edison-orb-fallback');
    image.remove();
  };

  if (!edisonOrb.contains(image)) {
    edisonOrb.appendChild(image);
  }
}

function setupCharacterDiscordDialog() {
  if (!characterImages.length) return;

  const openDiscordDialog = () => {
    const trigger = document.getElementById('open-author-message-bubble');
    const session = getStoredAdminSession();
    const defaultChannel = DEFAULT_DISCORD_CHANNELS[0];
    const channelLink = document.getElementById('open-author-message-channel');

    if (session?.loggedIn && trigger) {
      openAuthorModerationBubble();
      return;
    }

    const discordUrl = channelLink?.href || defaultChannel.url;
    if (discordUrl) {
      window.open(discordUrl, '_blank', 'noopener,noreferrer');
      return;
    }

    showActionToast('Le canal Discord est introuvable pour le moment.', true);
  };

  characterImages.forEach((image) => {
    const alt = image.alt || 'Portrait';
    image.setAttribute('role', 'button');
    image.setAttribute('tabindex', '0');
    image.setAttribute('aria-label', `Discuter avec ${alt} sur Discord`);

    image.addEventListener('click', () => {
      openDiscordDialog();
    });

    image.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openDiscordDialog();
      }
    });
  });
}

function imageExists(url) {
  const normalizedUrl = String(url || '');
  if (!normalizedUrl) return Promise.resolve(false);
  if (imageAvailabilityCache.has(normalizedUrl)) {
    return imageAvailabilityCache.get(normalizedUrl);
  }

  const availability = new Promise((resolve) => {
    const finalUrl = encodeURI(normalizedUrl);

    if (typeof fetch === 'function') {
      fetch(finalUrl, { method: 'HEAD', cache: 'force-cache' })
        .then((response) => resolve(response.ok))
        .catch(() => {
          const image = new Image();
          image.onload = () => resolve(true);
          image.onerror = () => resolve(false);
          image.src = finalUrl;
        });
      return;
    }

    const image = new Image();
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = finalUrl;
  });

  imageAvailabilityCache.set(normalizedUrl, availability);
  return availability;
}

function applyTimelineImageFallback(imageNode) {
  if (!(imageNode instanceof HTMLImageElement) || imageNode.dataset.timelineImageFallback === 'true') return;

  imageNode.dataset.timelineImageFallback = 'true';
  const fallbackTimeoutMs = 9000;
  const fallbackTimeout = window.setTimeout(() => {
    if (imageNode.dataset.timelineImageFallbackUsed === 'true') return;
    if (imageNode.naturalWidth > 0) return;
    imageNode.dataset.timelineImageFallbackUsed = 'true';
    imageNode.src = CHRONICLE_COVER_FALLBACK;
  }, fallbackTimeoutMs);

  const cancelFallbackTimer = () => {
    window.clearTimeout(fallbackTimeout);
  };

  imageNode.addEventListener('load', cancelFallbackTimer, { once: true });
  imageNode.addEventListener('error', () => {
    if (imageNode.dataset.timelineImageFallbackUsed === 'true') return;
    imageNode.dataset.timelineImageFallbackUsed = 'true';
    imageNode.src = CHRONICLE_COVER_FALLBACK;
    cancelFallbackTimer();
  }, { once: true });
}

async function findFirstExistingImage(basePathWithoutExt) {
  const extensions = ['svg', 'png', 'jpg', 'jpeg', 'webp'];
  for (const extension of extensions) {
    const candidate = `${basePathWithoutExt}.${extension}`;
    if (await imageExists(candidate)) {
      return candidate;
    }
  }
  return null;
}

async function resolveCoverBasePath() {
  return CHRONICLE_COVER_BASE_PATH;
}

function getStoredSubmittedManuscripts() {
  const database = getAppDatabase();
  if (database.manuscripts.length) return database.manuscripts;

  try {
    const data = JSON.parse(localStorage.getItem('bouddha-manuscripts') || '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function getSubmittedManuscripts() {
  return getStoredSubmittedManuscripts();
}

function createManuscriptId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `story-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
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

async function fetchSubmittedManuscriptsFromBackend() {
  for (const url of getManuscriptApiUrls()) {
    try {
      const response = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) continue;
      const payload = await response.json();
      if (Array.isArray(payload?.manuscripts)) return payload.manuscripts;
    } catch {}
  }

  return null;
}

async function saveSubmittedManuscriptToBackend(manuscript) {
  let lastError = null;

  for (const url of getManuscriptApiUrls()) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(manuscript),
      });

      if (!response.ok) {
        lastError = new Error(`Backend response ${response.status}`);
        continue;
      }

      const payload = await response.json();
      if (payload?.manuscript) return payload.manuscript;
      lastError = new Error('Backend response did not contain the saved story.');
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error('No manuscript backend is available.');
}

function getManuscriptIdentity(manuscript = {}) {
  return String(manuscript.id || `${manuscript.title || ''}|${manuscript.author || ''}|${manuscript.submittedAt || ''}`);
}

function mergeSubmittedManuscripts(remoteManuscripts = [], localManuscripts = []) {
  const seen = new Set();
  return [...remoteManuscripts, ...localManuscripts].filter((manuscript) => {
    const identity = getManuscriptIdentity(manuscript);
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}

async function hydrateSubmittedManuscriptsFromBackend() {
  if (manuscriptBackendSyncPromise) return manuscriptBackendSyncPromise;

  manuscriptBackendSyncPromise = (async () => {
    const remoteManuscripts = await fetchSubmittedManuscriptsFromBackend();
    if (!Array.isArray(remoteManuscripts)) return false;

    const localManuscripts = getStoredSubmittedManuscripts();
    const mergedManuscripts = mergeSubmittedManuscripts(remoteManuscripts, localManuscripts);
    saveSubmittedManuscripts(mergedManuscripts);
    return true;
  })().finally(() => {
    manuscriptBackendSyncPromise = null;
  });

  return manuscriptBackendSyncPromise;
}

function saveSubmittedManuscripts(manuscripts) {
  const nextManuscripts = Array.isArray(manuscripts) ? manuscripts : [];
  const database = getAppDatabase();
  database.manuscripts = nextManuscripts;

  const serializable = JSON.stringify(nextManuscripts);

  try {
    localStorage.setItem('bouddha-manuscripts', serializable);
  } catch {
    const compact = nextManuscripts.map((manuscript) => {
      const pages = Array.isArray(manuscript.pages) ? manuscript.pages.filter(Boolean) : [];
      const firstCover = manuscript.firstCover || manuscript.front || pages[0] || '';
      const lastCover = manuscript.lastCover || pages[pages.length - 1] || '';

      return {
        ...manuscript,
        pages,
        front: manuscript.front || firstCover,
        firstCover,
        lastCover,
        files: Array.isArray(manuscript.files) ? manuscript.files.filter(Boolean) : pages.map((_, index) => `page-${index + 1}`),
      };
    });

    try {
      localStorage.setItem('bouddha-manuscripts', JSON.stringify(compact));
    } catch {
      const minimal = compact.map((manuscript) => ({
        title: manuscript.title || 'Manuscrit',
        author: manuscript.author || 'Auteur anonyme',
        authorRole: normalizeManuscriptAuthorRole(manuscript.authorRole),
        summary: manuscript.summary || '',
        submittedAt: manuscript.submittedAt || new Date().toISOString(),
        likes: Number(manuscript.likes || 0),
        dislikes: Number(manuscript.dislikes || 0),
        score: Number(manuscript.score || 0),
        front: manuscript.front || manuscript.firstCover || '',
        firstCover: manuscript.firstCover || '',
        lastCover: manuscript.lastCover || '',
        pages: Array.isArray(manuscript.pages) ? manuscript.pages.filter(Boolean).slice(0, 3) : [],
      }));
      localStorage.setItem('bouddha-manuscripts', JSON.stringify(minimal));
    }
  }

  saveAppDatabase({
    accounts: database.accounts,
    session: database.session,
  });
}

async function persistSubmittedManuscript(manuscript) {
  const payload = { id: manuscript.id || createManuscriptId(), ...manuscript };
  let savedManuscript = payload;

  if (getManuscriptApiUrls().length) {
    try {
      savedManuscript = await saveSubmittedManuscriptToBackend(payload);
    } catch (error) {
      console.warn('Manuscript backend unavailable; saved locally instead.', error);
    }
  }

  const manuscripts = await getSubmittedManuscripts();
  const normalizedManuscripts = manuscripts.filter((entry) => {
    return getManuscriptIdentity(entry) !== getManuscriptIdentity(savedManuscript);
  });

  saveSubmittedManuscripts([...normalizedManuscripts, savedManuscript]);
  return savedManuscript;
}

function normalizeVoteKey(value = '') {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function getStoryVoteState(targetKey = '', fallback = { likes: 0, dislikes: 0 }) {
  try {
    const raw = JSON.parse(localStorage.getItem('bouddha-story-votes') || '{}');
    const entry = raw && typeof raw === 'object' ? raw[targetKey] || {} : {};
    const likes = Number(entry.likes ?? fallback.likes ?? 0);
    const dislikes = Number(entry.dislikes ?? fallback.dislikes ?? 0);
    return {
      likes,
      dislikes,
      liked: Boolean(entry.liked),
      disliked: Boolean(entry.disliked),
      score: likes - dislikes,
    };
  } catch {
    return {
      likes: Number(fallback.likes ?? 0),
      dislikes: Number(fallback.dislikes ?? 0),
      liked: false,
      disliked: false,
      score: Number(fallback.likes ?? 0) - Number(fallback.dislikes ?? 0),
    };
  }
}

function saveStoryVoteState(targetKey = '', voteState = { likes: 0, dislikes: 0, liked: false, disliked: false }) {
  if (!targetKey) return;

  try {
    const raw = JSON.parse(localStorage.getItem('bouddha-story-votes') || '{}');
    const state = raw && typeof raw === 'object' ? raw : {};
    state[targetKey] = {
      likes: Number(voteState.likes || 0),
      dislikes: Number(voteState.dislikes || 0),
      liked: Boolean(voteState.liked),
      disliked: Boolean(voteState.disliked),
    };
    localStorage.setItem('bouddha-story-votes', JSON.stringify(state));
  } catch {
    // ignore storage issues silently
  }
}

function applyVoteToggle(targetKey = '', voteType = 'like', fallback = { likes: 0, dislikes: 0 }) {
  if (!targetKey) return { ...fallback, liked: false, disliked: false, score: 0 };

  const current = getStoryVoteState(targetKey, fallback);
  const next = {
    likes: Number(current.likes || 0),
    dislikes: Number(current.dislikes || 0),
    liked: Boolean(current.liked),
    disliked: Boolean(current.disliked),
  };

  if (voteType === 'like') {
    if (next.liked) {
      next.likes = Math.max(0, next.likes - 1);
      next.liked = false;
    } else {
      next.likes += 1;
      next.liked = true;
      if (next.disliked) {
        next.dislikes = Math.max(0, next.dislikes - 1);
        next.disliked = false;
      }
    }
  }

  if (voteType === 'dislike') {
    if (next.disliked) {
      next.dislikes = Math.max(0, next.dislikes - 1);
      next.disliked = false;
    } else {
      next.dislikes += 1;
      next.disliked = true;
      if (next.liked) {
        next.likes = Math.max(0, next.likes - 1);
        next.liked = false;
      }
    }
  }

  next.score = next.likes - next.dislikes;
  saveStoryVoteState(targetKey, next);
  return next;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const source = String(reader.result || '');
      const isCompressibleImage = /^image\/(?:jpeg|jpg|png|webp)$/i.test(String(file?.type || ''));
      if (!isCompressibleImage || Number(file?.size || 0) < 350 * 1024) {
        resolve(source);
        return;
      }

      const image = new Image();
      image.onload = () => {
        try {
          const maximumSide = 1920;
          const scale = Math.min(1, maximumSide / Math.max(image.naturalWidth || 1, image.naturalHeight || 1));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = canvas.getContext('2d', { alpha: true });
          if (!context) {
            resolve(source);
            return;
          }
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/webp', 0.82);
          resolve(compressed.length < source.length ? compressed : source);
        } catch {
          resolve(source);
        }
      };
      image.onerror = () => resolve(source);
      image.src = source;
    };
    reader.onerror = () => reject(new Error('Impossible de lire le fichier'));
    reader.readAsDataURL(file);
  });
}

function normalizeStoryPageName(value = '') {
  return String(value)
    .split('/')
    .pop()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isStoryOpeningCoverName(fileName = '') {
  const normalized = normalizeStoryPageName(fileName);
  return normalized.startsWith('0 ') || normalized.startsWith('0.') || normalized.includes('premiere de couverture');
}

function isStoryEndingCoverName(fileName = '') {
  const normalized = normalizeStoryPageName(fileName);
  return normalized.startsWith('9 ') || normalized.startsWith('9.') || normalized.includes('derniere de couverture') || normalized.includes('quatrieme de couverture') || normalized.includes('quatreieme de couverture');
}

function getStoryPageSortInfo(fileName = '') {
  const normalized = normalizeStoryPageName(fileName);
  const match = normalized.match(/^(\d+)/);

  if (match) {
    return {
      number: Number(match[1]),
      label: normalized,
      isCover: normalized.startsWith('0 ') || normalized.startsWith('0.') || normalized.includes('premiere de couverture') || normalized.includes('derniere de couverture') || normalized.includes('quatrieme de couverture') || normalized.includes('quatreieme de couverture'),
    };
  }

  if (normalized.startsWith('0 ') || normalized.startsWith('0.') || normalized.includes('premiere de couverture') || normalized.includes('derniere de couverture') || normalized.includes('quatrieme de couverture') || normalized.includes('quatreieme de couverture')) {
    return {
      number: 0,
      label: normalized,
      isCover: true,
    };
  }

  return {
    number: Number.MAX_SAFE_INTEGER,
    label: normalized,
    isCover: false,
  };
}

function getPreferredStoryCover(entries = []) {
  const items = Array.isArray(entries) ? entries : [];
  const coverEntry = items.find((entry) => {
    const itemName = typeof entry === 'string' ? entry : (entry?.name || entry?.fileName || '');
    const normalized = normalizeStoryPageName(itemName);
    return normalized.startsWith('0 ') || normalized.startsWith('0.') || normalized.includes('premiere de couverture') || normalized.includes('derniere de couverture') || normalized.includes('quatrieme de couverture') || normalized.includes('quatreieme de couverture');
  });

  if (!coverEntry) {
    const firstEntry = items[0];
    if (!firstEntry) return '';
    return typeof firstEntry === 'string' ? firstEntry : (firstEntry.dataUrl || firstEntry.src || firstEntry.url || '');
  }

  return typeof coverEntry === 'string' ? coverEntry : (coverEntry.dataUrl || coverEntry.src || coverEntry.url || '');
}

function sortStoryFiles(files = []) {
  return [...files].map((file, originalIndex) => ({ file, originalIndex })).sort((aEntry, bEntry) => {
    const a = aEntry.file;
    const b = bEntry.file;
    const aInfo = getStoryPageSortInfo(a.name || '');
    const bInfo = getStoryPageSortInfo(b.name || '');

    if (aInfo.isCover !== bInfo.isCover) {
      return aInfo.isCover ? -1 : 1;
    }

    const aHasNumber = aInfo.number !== Number.MAX_SAFE_INTEGER;
    const bHasNumber = bInfo.number !== Number.MAX_SAFE_INTEGER;
    if (aHasNumber && bHasNumber && aInfo.number !== bInfo.number) {
      return aInfo.number - bInfo.number;
    }

    return aEntry.originalIndex - bEntry.originalIndex;
  }).map((entry) => entry.file);
}

function getOfficialStoryCardTitle(chapterNumber, title) {
  const cleanedTitle = String(title || '').trim();
  return cleanedTitle ? `Chapitre ${chapterNumber} • ${cleanedTitle}` : `Chapitre ${chapterNumber}`;
}

async function discoverChronicleCovers() {
  if (!chronicleTrack) return [];
  const storyPromptCover = CHRONICLE_PROMPT_COVER;
  const maxAdventures = Math.min(Number(chronicleTrack.dataset.maxAventures || 7), 7);
  const discovered = [{
    index: 0,
    adventureNumber: 0,
    label: 'Ajouter une histoire',
    front: storyPromptCover,
    isStoryPrompt: true,
  }];

  const submittedManuscripts = (await getSubmittedManuscripts())
    .filter((manuscript) => manuscript.status === 'approved')
    .map((manuscript, index) => ({
    index: 1 + index,
    adventureNumber: 100 + index,
    label: manuscript.title || `Manuscrit ${index + 1}`,
    front: manuscript.front || getPreferredStoryCover(manuscript.pages || manuscript.files || []) || manuscript.pages?.[0] || 'assets/images/portrait-placeholder.svg',
    pages: Array.isArray(manuscript.pages) ? manuscript.pages.filter(Boolean) : [],
    isUserProposal: true,
    manuscript: {
      ...manuscript,
      likes: Number(manuscript.likes || 0),
      dislikes: Number(manuscript.dislikes || 0),
      score: Number(manuscript.score || (Number(manuscript.likes || 0) - Number(manuscript.dislikes || 0))),
    },
    }));

  discovered.push(...submittedManuscripts);

  const chapterConfigs = [
    {
      adventureNumber: 2,
      title: getOfficialStoryCardTitle(2, 'Safari'),
      coverPath: 'assets/images/chapter-2-cover.png',
      folderNames: ['Chapitre 2 = Safari'],
      aliases: ['0.Première de couverture.png', '0.Première de couverture.png', '0.Premiere de couverture.png', 'Première de couverture.png', 'Première de couverture.png', 'Premiere de couverture.png']
    },
    {
      adventureNumber: 3,
      title: getOfficialStoryCardTitle(3, 'Le monde aquatique'),
      coverPath: 'assets/images/chapter-3-cover.png',
      folderNames: ['Chapitre 3 = Le monde aquatique'],
      aliases: ['0.Première de couverture du monde aquatique.png', '0.Première de couverture du monde aquatique.png', '0.Premiere de couverture du monde aquatique.png', 'Première de couverture du monde aquatique.png', 'Première de couverture du monde aquatique.png', 'Premiere de couverture du monde aquatique.png', 'Première de couverture.png', 'Première de couverture.png']
    },
    {
      adventureNumber: 4,
      title: getOfficialStoryCardTitle(4, 'Le journaliste'),
      coverPath: 'assets/images/chapter-4-cover.png',
      folderNames: ['Chapitre 4 = Le journaliste'],
      aliases: ['0.Première de couverture.png', '0.Première de couverture.png', '0.Premiere de couverture.png', 'Première de couverture.png', 'Première de couverture.png', 'Premiere de couverture.png']
    },
    {
      adventureNumber: 5,
      title: getOfficialStoryCardTitle(5, 'Le monde moderne'),
      coverPath: 'assets/images/chapter-5-cover.png',
      folderNames: ['Chapitre 5 = Le monde modèrne', 'Chapitre 5 = Le monde modèrne', 'Chapitre 5 = Le monde moderne'],
      aliases: ['0.Première de couverture.png', '0.Première de couverture.png', '0.Premiere de couverture.png', 'Première de couverture.png', 'Première de couverture.png', 'Premere de couverture.png', 'Premiere de couverture.png']
    },
    {
      adventureNumber: 6,
      title: getOfficialStoryCardTitle(6, 'Lily chante'),
      coverPath: 'assets/images/chapter-6-cover.png',
      folderNames: ['Chapitre 6 = Lily chante'],
      aliases: ['0.Première de couverture.png', '0.Première de couverture.png', '0.Premiere de couverture.png', 'Première de couverture.png', 'Première de couverture.png', 'Premere de couverture.png', 'Lily et ses chansons préférées.png', 'Lily et ses chansons préférées.png', 'Lily et ses chansons preferees.png']
    },
    {
      adventureNumber: 7,
      title: getOfficialStoryCardTitle(7, 'Le leaker'),
      coverPath: 'assets/images/chapter-7-cover.png',
      folderNames: ['Chapitre 7 = Le leaker', 'Le leaker', 'Leaker'],
      aliases: ['0.Première de couverture.png', '0.Première de couverture.png', '0.Premiere de couverture.png', 'Première de couverture.png', 'Première de couverture.png', 'Premere de couverture.png', 'Premiere de couverture.png']
    }
  ];

  for (let i = 0; i < chapterConfigs.length; i += 1) {
    const chapter = chapterConfigs[i];
    const displayIndex = discovered.length;
    if (displayIndex > maxAdventures + submittedManuscripts.length) break;

    let resolvedFront = chapter.coverPath && await imageExists(chapter.coverPath) ? chapter.coverPath : '';
    if (!resolvedFront) {
      for (const folderName of chapter.folderNames) {
        resolvedFront = await findExistingAsset(
          `${CHRONICLE_COVER_BASE_PATH}/${folderName}`,
          chapter.aliases
        );
        if (resolvedFront) break;
      }
    }

    discovered.push({
      index: displayIndex,
      adventureNumber: chapter.adventureNumber,
      label: chapter.title,
      front: resolvedFront || CHRONICLE_COVER_FALLBACK,
      author: 'Bouddha',
      authorRole: 'auteur',
      isPlaceholder: !resolvedFront,
    });
  }

  return discovered;
}

function renderChronicleCards(covers) {
  if (!chronicleTrack) return;

  if (!covers.length) {
    chronicleTrack.innerHTML = '<article class="timeline-card"><h3>Aucune couverture detectee</h3><p>Ajoute des fichiers dans assets/couvertures et histoires avec le format aventure-1-premiere.png et aventure-1-complete.png.</p></article>';
    return;
  }

  chronicleTrack.innerHTML = covers.map((cover) => {
    const isPlaceholder = Boolean(cover.isPlaceholder);
    const isUserProposal = Boolean(cover.isUserProposal);
    const isStoryPrompt = Boolean(cover.isStoryPrompt);
    const isFirstStory = cover.index === 0;
    const label = cover.label;

    if (isStoryPrompt) {
      const safeFront = escapeHtml(cover.front || 'assets/images/portrait-placeholder.svg');
      return `
        <article class="timeline-card timeline-card-placeholder timeline-manuscript-card" data-adventure-index="${cover.index}">
          <div class="timeline-cover-wrap timeline-manuscript-wrap">
            <img class="timeline-cover timeline-cover-front" src="${safeFront}" alt="Ajouter une histoire" data-adventure-index="${cover.index}" loading="lazy" decoding="async" />
          </div>
          <span class="timeline-year">Contribution</span>
          <h3>Ajouter une histoire</h3>
          <p class="manuscript-summary">Partagez une nouvelle aventure, un univers ou une mini-saga avec la communauté.</p>
          <button type="button" class="add-story-button">Ajouter une histoire</button>
        </article>
      `;
    }

    if (isUserProposal) {
      const manuscript = cover.manuscript || {};
      const likes = Number(manuscript.likes || 0);
      const dislikes = Number(manuscript.dislikes || 0);
      const displayLabel = String(label || manuscript.title || 'Manuscrit');
      const manuscriptTitle = String(manuscript.title || displayLabel);
      const voteKey = `manuscript:${normalizeVoteKey(manuscriptTitle)}`;
      const voteState = getStoryVoteState(voteKey, { likes, dislikes });
      const author = String(manuscript.author || 'Invité');
      const authorCredit = getManuscriptAuthorCredit(manuscript, author);
      const summary = String(manuscript.summary || 'Un manuscrit proposé par la communauté.');
      const rawDate = manuscript.submittedAt ? new Date(manuscript.submittedAt) : new Date();
      const submittedAt = Number.isNaN(rawDate.getTime()) ? 'Récemment' : rawDate.toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      const storyPages = Array.isArray(manuscript.pages) ? manuscript.pages.filter(Boolean) : (cover.pages || [cover.front]);
      const pagesData = encodeURIComponent(JSON.stringify(storyPages));
      const safeDisplayLabel = escapeHtml(displayLabel);
      const safeManuscriptTitle = escapeHtml(manuscriptTitle);
      const safeAuthor = escapeHtml(author);
      const safeAuthorCredit = escapeHtml(authorCredit);
      const safeSummary = escapeHtml(summary);
      const safeManuscriptEmail = escapeHtml(String(manuscript.email || ''));
      const safeCover = escapeHtml(cover.front || manuscript.front || 'assets/images/portrait-placeholder.svg');
      const safeVoteKey = escapeHtml(voteKey);

      return `
        <article class="timeline-card timeline-manuscript-card" data-adventure-index="${cover.index}" data-adventure-number="${cover.adventureNumber || cover.index}" data-story-card="user" data-story-pages="${pagesData}" data-story-label="${safeDisplayLabel}" data-manuscript-title="${safeManuscriptTitle}" data-manuscript-author="${safeAuthor}" data-manuscript-email="${safeManuscriptEmail}">
          <button type="button" class="timeline-story-open" aria-label="Lire ${safeDisplayLabel}">
            <div class="timeline-cover-wrap timeline-manuscript-wrap">
              <img class="timeline-cover timeline-cover-front" src="${safeCover}" alt="" data-adventure-index="${cover.index}" loading="lazy" decoding="async" />
            </div>
            <span class="timeline-year">Soumission</span>
            <h3>${safeDisplayLabel}</h3>
            <p class="manuscript-summary">${safeSummary}</p>
            <div class="manuscript-meta">
              <span>${safeAuthorCredit}</span>
              <span>${submittedAt}</span>
            </div>
          </button>
          <div class="manuscript-votes" aria-label="Votes pour ${safeDisplayLabel}">
            <button type="button" class="vote-button vote-like ${voteState.liked ? 'is-active' : ''}" data-vote="like" data-vote-target="${safeVoteKey}" data-base-likes="${likes}" data-base-dislikes="${dislikes}" data-is-manuscript="true" data-manuscript-title="${safeManuscriptTitle}">
              <span>👍</span>
            </button>
            <strong class="vote-score" data-vote-target="${safeVoteKey}">${voteState.score}</strong>
            <button type="button" class="vote-button vote-dislike ${voteState.disliked ? 'is-active' : ''}" data-vote="dislike" data-vote-target="${safeVoteKey}" data-base-likes="${likes}" data-base-dislikes="${dislikes}" data-is-manuscript="true" data-manuscript-title="${safeManuscriptTitle}">
              <span>👎</span>
            </button>
          </div>
        </article>
      `;
    }

    const description = isPlaceholder
      ? 'Cette histoire n’existe pas encore.'
      : 'Clique sur l\'image pour lire l\'histoire en grand ecran, image par image, dans l\'ordre.';
    const voteKey = `story:${normalizeVoteKey(cover.label || `chapitre-${cover.adventureNumber || cover.index}`)}`;
    const baseLikes = 18 + (cover.index * 4);
    const baseDislikes = 2 + (cover.index % 3);
    const voteState = getStoryVoteState(voteKey, { likes: baseLikes, dislikes: baseDislikes });
    const adventureNumber = Number(cover.adventureNumber || cover.index || 0);
    const authorCredit = getManuscriptAuthorCredit({
      author: cover.author || 'Bouddha',
      authorRole: cover.authorRole || 'auteur',
    }, 'Bouddha');

    return `
      <article class="timeline-card timeline-cover-card ${isPlaceholder ? 'timeline-card-placeholder' : ''}" data-adventure-index="${cover.index}" data-adventure-number="${adventureNumber}" data-story-card="official" data-story-label="${(cover.label || label).replace(/"/g, '&quot;')}">
        ${isPlaceholder ? `
          <div class="timeline-cover-wrap">
            <img class="timeline-cover timeline-cover-front" src="${cover.front}" alt="${label}" data-adventure-index="${cover.index}" loading="lazy" decoding="async" />
          </div>
          <span class="timeline-year">À venir</span>
          <p>${description}</p>
        ` : `
          <button type="button" class="timeline-story-open" aria-label="Lire ${escapeHtml(label)}">
            <div class="timeline-cover-wrap">
              <img class="timeline-cover timeline-cover-front" src="${cover.front}" alt="" data-adventure-index="${cover.index}" loading="lazy" decoding="async" />
            </div>
            <span class="timeline-year">${cover.label}</span>
            <p>${description}</p>
            <div class="manuscript-meta official-story-credit"><span>${escapeHtml(authorCredit)}</span></div>
          </button>
        `}
        ${isPlaceholder ? '' : `
          <div class="manuscript-votes" aria-label="Votes pour ${label}">
            <button type="button" class="vote-button vote-like ${voteState.liked ? 'is-active' : ''}" data-vote="like" data-vote-target="${voteKey}" data-base-likes="${baseLikes}" data-base-dislikes="${baseDislikes}">
              <span>👍</span>
            </button>
            <strong class="vote-score" data-vote-target="${voteKey}">${voteState.score}</strong>
            <button type="button" class="vote-button vote-dislike ${voteState.disliked ? 'is-active' : ''}" data-vote="dislike" data-vote-target="${voteKey}" data-base-likes="${baseLikes}" data-base-dislikes="${baseDislikes}">
              <span>👎</span>
            </button>
          </div>
        `}
      </article>
    `;
  }).join('');

  chronicleTrack.querySelectorAll('.timeline-cover-front').forEach(applyTimelineImageFallback);

  reveals.forEach((element) => {
    if (!element.classList.contains('visible')) {
      observer.observe(element);
    }
  });
}

function normalizeAssetName(value = '') {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function shouldSkipStoryPageAsset(fileName = '') {
  const normalized = normalizeAssetName(fileName);
  if (!normalized) return true;
  return normalized.includes('couverture complete') || normalized.includes('couverture completee');
}

function isStoryCoverBoundary(fileName = '') {
  const normalized = normalizeAssetName(fileName);
  if (!normalized) return false;
  return normalized.includes('premiere de couverture') || normalized.includes('quatrieme de couverture') || normalized.includes('quatreieme de couverture');
}

function getAssetNameVariants(fileName = '') {
  const variants = new Set([fileName]);
  const normalizedNfd = fileName.normalize('NFD');
  const normalizedNfc = fileName.normalize('NFC');

  variants.add(normalizedNfd);
  variants.add(normalizedNfc);

  if (normalizedNfd !== fileName) {
    variants.add(normalizedNfd.replace(/[\u0300-\u036f]/g, ''));
  }

  return [...variants].filter(Boolean);
}

async function findExistingAsset(folderPath, aliases = []) {
  const candidatePaths = aliases.flatMap((alias) => getAssetNameVariants(alias).map((variant) => `${folderPath}/${variant}`));

  if (!candidatePaths.length) {
    return null;
  }

  const foundPath = (await Promise.all(candidatePaths.map(async (candidatePath) => {
    return (await imageExists(candidatePath)) ? candidatePath : '';
  }))).find(Boolean);

  return foundPath || null;
}

function getStoryFolderName(adventureNumber) {
  return {
    1: 'Chapitre 1 = Les secrêts de notre île',
    2: 'Chapitre 2 = Safari',
    3: 'Chapitre 3 = Le monde aquatique',
    4: 'Chapitre 4 = Le journaliste',
    5: 'Chapitre 5 = Le monde modèrne',
    6: 'Chapitre 6 = Lily chante',
    7: 'Chapitre 7 = Le leaker',
  }[Number(adventureNumber)] || `Chapitre ${Number(adventureNumber) || ''}`.trim();
}

function getAdventurePageCandidates(adventureNumber) {
  const chapterConfigs = {
    1: [],
    2: [
      '0.Première de couverture.png',
      '1.Inscription Safari.png',
      '2.En route vers les éléphants.png',
      '3.Arrivée sur les éléphants.png',
      '4.Les secrets des éléphants.png',
      '5.En route vers les lions.png',
      '6.Humilité devant les éléphants.png',
      '7.Nina s\'interesse aux lions.png',
      '8.Nina raconte les lions.png',
      '9.Les oiseaux de la savane.png',
      '10. Le thé au village.png',
      '11.Du réveil au coucher.png',
      '12.Ptit Bouddha au souk.png',
      '13.Les leçons du souk.png',
      '14.Le journaliste.png'
    ],
    3: [
      '0.Première de couverture du monde aquatique.png',
      '1.Embarquement dans le vaisseau.png',
      '2.Une vaste cité.png',
      '3.Connexion avec Gaïa.png',
      "5. L'aide de Gaïa.png",
      '6.Avec Gaïa.png',
      '7. Gaïa aiguille.png',
      '8. Retour à la surface.png',
      '8.Les profondeurs avec Gaïa.png',
      '9.Quatrième de couverture océan.png'
    ],
    4: [
      '0.Première de couverture.png',
      '1.Le dossier.png',
      '2.Le voyage.png',
      '3.L\'arrivée.png',
      '4.Cherche un café.png',
      '5. Visite de la ville.png',
      '6. La guerre vu d\'un Ukrainien.png',
      '7. Direction les zones de guerre.png',
      '8. Le terrain.png',
      '9.Militaires ukrainiens.png',
      '10. Les soldats russes.png',
      '11. Réunire des guerriers.png',
      '12.Le port d\'arme.png',
      '13. retour au bureau.png',
      '14. Au coeur de la guerre.png',
      '15. Article.png',
      '16.Retour au bureau.png',
      '17.Quatrième de couverture.png'
    ],
    5: [
      '0.Première de couverture.png',
      '1. Malika pense.png',
      '2.Malika fait.png',
      '3. Samba explique.png',
      '4.Bouddha explique.png',
      '5.Nora explique.png',
      '6.Nina explique.png',
      '7. Oscar explique.png',
      '8.Samba explique.png',
      '9.Sacha et son papa expliquent.png',
      '10.Ptit Bouddha et Edison expliquent.png',
      '11.Quatrième de couverture.png'
    ],
    6: [
      '0.Première de couverture.png',
      '1.Lily commence à chanter.png',
      '2.Lily raconte ses préférences.png',
      '3.Lily apprend.png',
      '4.Lily présente son tiktok.png',
      '5.Lily et ses chansons préferées.png',
      '6.Quatrième de couverture.png'
    ],
    7: [
      '0.Première de couverture.png',
      '1.Il connait des choses.png',
      '2.Hacker.png',
      '3.100 000 dossiers.png',
      '4.Début du leak.png',
      '5.Projet couvercle.png',
      '6.Black vault.png',
      '7.Argent propre.png',
      '7.Fin de cette histoire, à suivre.png',
      '8.Prométhé.png',
      '9.Résaux pégase.png',
      '10.quatrième de couverture.png'
    ]
  };

  const configured = chapterConfigs[adventureNumber] || [];
  if (configured.length) return configured;
  return [];
}

async function discoverAdventurePages(adventureNumber, frontFallback, fullFallback) {
  const pages = [];
  const coverBasePath = await resolveCoverBasePath();
  if (!coverBasePath) {
    if (frontFallback) pages.push(frontFallback);
    return pages;
  }

  const legacyFolderName = [
    'Chapitre 1 = près des yeux',
    'Chapitre 2 = Safari',
    'Chapitre 3 = Le monde aquatique',
    'Chapitre 4 = Le journaliste',
    'Chapitre 5 = Le monde modèrne',
    'Chapitre 6 = Lily chante',
    'Le leaker',
  ][adventureNumber - 1] || `Chapitre ${adventureNumber}`;
  const folderName = getStoryFolderName(adventureNumber) || legacyFolderName;

  const folderPath = `${coverBasePath}/${folderName}`;
  const configuredPages = getAdventurePageCandidates(adventureNumber);
  const resolvedPages = await Promise.all(configuredPages.map(async (candidateName) => {
    const candidateVariants = getAssetNameVariants(candidateName);
    for (const candidateVariant of candidateVariants) {
      const candidatePath = `${folderPath}/${candidateVariant}`;
      if (await imageExists(candidatePath)) {
        return candidatePath;
      }
    }
    return '';
  }));

  const seen = new Set();
  resolvedPages.forEach((page) => {
    if (page && !seen.has(page)) {
      pages.push(page);
      seen.add(page);
    }
  });

  if (!pages.length && frontFallback) {
    pages.push(frontFallback);
  }

  return pages;
}

async function setupChronicleExperience() {
  const covers = await discoverChronicleCovers();
  renderChronicleCards(covers);
  if (typeof setupStorySubmissionForm === 'function') {
    setupStorySubmissionForm();
  }

  if (!manuscriptBackendHydrated) {
    manuscriptBackendHydrated = true;
    void hydrateSubmittedManuscriptsFromBackend().then((didHydrate) => {
      if (didHydrate) setupChronicleExperience();
    });
  }
}

function setupChronicleVoteControls() {
  if (!chronicleTrack) return;

  chronicleTrack.addEventListener('click', (event) => {
    const button = event.target.closest('[data-vote]');
    if (!button) return;

    const voteType = button.dataset.vote;
    const voteTarget = button.dataset.voteTarget;
    if (!voteType || !voteTarget) return;

    const baseLikes = Number(button.dataset.baseLikes || 0);
    const baseDislikes = Number(button.dataset.baseDislikes || 0);
    const fallback = { likes: baseLikes, dislikes: baseDislikes };
    const voteState = applyVoteToggle(voteTarget, voteType, fallback);

    if (button.dataset.isManuscript === 'true') {
      const title = button.dataset.manuscriptTitle || voteTarget.replace(/^manuscript:/, '');
      getSubmittedManuscripts().then((items) => {
        const manuscripts = items.map((manuscript) => {
          const manuscriptTitle = (manuscript.title || 'Manuscrit').trim();
          if (manuscriptTitle !== title) return manuscript;

          return {
            ...manuscript,
            likes: voteState.likes,
            dislikes: voteState.dislikes,
            score: voteState.score,
          };
        });

        saveSubmittedManuscripts(manuscripts);
      });
    }

    const relatedButtons = chronicleTrack.querySelectorAll('[data-vote-target="' + voteTarget + '"]');
    relatedButtons.forEach((voteButton) => {
      const card = voteButton.closest('.timeline-card');
      const scoreNode = card?.querySelector('.vote-score[data-vote-target="' + voteTarget + '"]') || card?.querySelector('.vote-score');
      const likeNode = card?.querySelector('.vote-like[data-vote-target="' + voteTarget + '"]');
      const dislikeNode = card?.querySelector('.vote-dislike[data-vote-target="' + voteTarget + '"]');

      if (scoreNode) scoreNode.textContent = String(voteState.score);
      if (likeNode) {
        likeNode.classList.toggle('is-active', voteState.liked);
        likeNode.setAttribute('aria-pressed', String(Boolean(voteState.liked)));
      }
      if (dislikeNode) {
        dislikeNode.classList.toggle('is-active', voteState.disliked);
        dislikeNode.setAttribute('aria-pressed', String(Boolean(voteState.disliked)));
      }
    });

    showActionToast('Vote enregistré');
  });
}

function getActiveStoryUploadFiles(storyFilesInput) {
  if (!Array.isArray(activeStoryUploadFiles)) {
    activeStoryUploadFiles = Array.from(storyFilesInput?.files || []).filter((file) => file && file.name);
  }

  return activeStoryUploadFiles;
}

function syncStoryUploadFileInput(storyFilesInput) {
  if (!storyFilesInput || !Array.isArray(activeStoryUploadFiles)) return;

  try {
    const dataTransfer = new DataTransfer();
    activeStoryUploadFiles.forEach((file) => dataTransfer.items.add(file));
    storyFilesInput.files = dataTransfer.files;
  } catch {}
}

function renderStoryUploadPreview(firstCoverInput, lastCoverInput, storyFilesInput) {
  const previewHost = document.getElementById('story-files-preview');
  if (!previewHost) return;

  const allFiles = getActiveStoryUploadFiles(storyFilesInput);

  const entries = allFiles
    .map((file, index) => ({
      file,
      index,
      label: file.name,
      src: file.type.startsWith('image/') ? URL.createObjectURL(file) : '',
    }))
    .filter((entry) => entry.label && (entry.src || /\.(pdf|doc|docx|zip)$/i.test(entry.label)));

  if (!entries.length) {
    previewHost.innerHTML = '<div class="story-preview-item"><span>Aucune image sélectionnée pour le moment.</span></div>';
    return;
  }

  previewHost.innerHTML = entries.map((entry, listIndex) => `
    <div class="story-preview-item" data-preview-index="${listIndex}">
      ${entry.src ? `<img src="${escapeHtml(entry.src)}" alt="${escapeHtml(entry.label)}" />` : '<div class="story-preview-file-placeholder">Fichier</div>'}
      <span>${escapeHtml(entry.label)}</span>
      <div class="story-preview-actions">
        <button type="button" class="story-preview-move-left" data-preview-action="move-left" data-preview-index="${listIndex}" aria-label="Déplacer ${escapeHtml(entry.label)} vers la gauche">←</button>
        <button type="button" class="story-preview-delete" data-preview-action="delete" data-preview-index="${listIndex}" aria-label="Supprimer ${escapeHtml(entry.label)}">Supprimer</button>
        <button type="button" class="story-preview-move-right" data-preview-action="move-right" data-preview-index="${listIndex}" aria-label="Déplacer ${escapeHtml(entry.label)} vers la droite">→</button>
      </div>
    </div>
  `).join('');

  previewHost.querySelectorAll('[data-preview-action]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      const action = button.dataset.previewAction;
      const previewIndex = Number(button.dataset.previewIndex);
      if (Number.isNaN(previewIndex) || previewIndex < 0 || previewIndex >= activeStoryUploadFiles.length) return;

      if (action === 'delete') {
        activeStoryUploadFiles.splice(previewIndex, 1);
      }

      if (action === 'move-left' && previewIndex > 0) {
        [activeStoryUploadFiles[previewIndex - 1], activeStoryUploadFiles[previewIndex]] = [activeStoryUploadFiles[previewIndex], activeStoryUploadFiles[previewIndex - 1]];
      }

      if (action === 'move-right' && previewIndex < activeStoryUploadFiles.length - 1) {
        [activeStoryUploadFiles[previewIndex], activeStoryUploadFiles[previewIndex + 1]] = [activeStoryUploadFiles[previewIndex + 1], activeStoryUploadFiles[previewIndex]];
      }

      syncStoryUploadFileInput(storyFilesInput);
      renderStoryUploadPreview(firstCoverInput, lastCoverInput, storyFilesInput);
      showActionToast(action === 'delete' ? 'Fichier retiré' : 'Ordre des pages mis à jour');
    });
  });
}

function bindStoryUploadPreview() {
  const form = document.getElementById('story-submission-form');
  if (!form) return;

  const firstCoverInput = form.querySelector('input[name="firstCover"]');
  const lastCoverInput = form.querySelector('input[name="lastCover"]');
  const storyFilesInput = form.querySelector('input[name="storyFiles"]');

  [firstCoverInput, lastCoverInput, storyFilesInput].forEach((input) => {
    if (!input) return;
    input.addEventListener('change', () => {
      if (input === storyFilesInput) {
        activeStoryUploadFiles = null;
      }
      renderStoryUploadPreview(firstCoverInput, lastCoverInput, storyFilesInput);
    });
  });

  form.addEventListener('reset', () => {
    window.setTimeout(() => {
      activeStoryUploadFiles = null;
      renderStoryUploadPreview(firstCoverInput, lastCoverInput, storyFilesInput);
    }, 0);
  });

  renderStoryUploadPreview(firstCoverInput, lastCoverInput, storyFilesInput);
}

function setupAnonymousStoryPopup() {
  const anonymousModal = document.getElementById('story-anonymous-modal');
  const anonymousImage = document.getElementById('story-anonymous-image');
  const anonymousLogin = document.getElementById('story-anonymous-login');
  const anonymousClose = document.getElementById('close-story-anonymous');

  if (!anonymousModal || !anonymousImage || !anonymousLogin) return;

  const openAnonymousStoryPopup = () => {
    if (anonymousImage) {
      anonymousImage.src = 'assets/images/Connectes-toi.png';
      anonymousImage.alt = 'Connexion nécessaire pour partager une histoire';
    }

    if (typeof anonymousModal.showModal === 'function') {
      anonymousModal.showModal();
    } else {
      anonymousModal.setAttribute('open', 'open');
    }
  };

  const closeAnonymousStoryPopup = () => {
    if (typeof anonymousModal.close === 'function') {
      anonymousModal.close();
    } else {
      anonymousModal.removeAttribute('open');
    }
  };

  anonymousClose?.addEventListener('click', closeAnonymousStoryPopup);
  anonymousModal?.addEventListener('click', (event) => {
    if (event.target === anonymousModal) {
      closeAnonymousStoryPopup();
    }
  });

  anonymousLogin?.addEventListener('click', (event) => {
    event.preventDefault();
    closeAnonymousStoryPopup();
    openAdminAuthDialog('login');
  });

  return openAnonymousStoryPopup;
}

function setupStorySubmissionForm() {
  const modal = document.getElementById('story-submission-modal');
  const closeButton = document.getElementById('close-story-submission');
  const cancelButton = document.getElementById('cancel-story-submission');
  const form = document.getElementById('story-submission-form');
  const successMessage = document.getElementById('story-submission-success');
  const errorMessage = document.getElementById('story-submission-error');
  const authorField = document.getElementById('story-author-field');
  const authorRoleField = document.getElementById('story-author-role-field');
  const authorRoleLabel = document.getElementById('story-author-role-label');
  const openAnonymousStoryPopup = setupAnonymousStoryPopup();

  if (form?.dataset.storySubmissionBound === 'true') {
    return;
  }
  if (form) {
    form.dataset.storySubmissionBound = 'true';
  }

  const clearSubmissionFeedback = () => {
    modal?.classList.remove('is-submission-success', 'is-submission-error');
    if (successMessage) successMessage.hidden = true;
    if (errorMessage) {
      errorMessage.textContent = '';
      errorMessage.hidden = true;
    }
  };

  const showSubmissionError = (message) => {
    showActionToast('Échec de la publication', true);
    if (!errorMessage) {
      window.alert(message);
      return;
    }

    errorMessage.textContent = message;
    errorMessage.hidden = false;
    if (successMessage) successMessage.hidden = true;
    modal?.classList.remove('is-submission-success', 'is-submission-error');
    window.requestAnimationFrame(() => {
      modal?.classList.add('is-submission-error');
    });
    errorMessage.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const syncAuthorField = () => {
    if (!authorField) return;

    const resolvedUsername = getStoryAuthorNameFromSession();
    authorField.value = resolvedUsername;
    authorField.readOnly = true;
    authorField.disabled = false;
    authorField.setAttribute('aria-label', `Nom de l’auteur : ${resolvedUsername}`);
    const authorTitle = normalizeManuscriptAuthorRole(getStoredAdminSession()?.authorTitle);
    if (authorRoleField) authorRoleField.value = authorTitle;
    if (authorRoleLabel) authorRoleLabel.textContent = authorTitle === 'autrice' ? 'Autrice' : 'Auteur';
  };

  const ensureLoggedInForStorySubmission = () => {
    const session = getStoredAdminSession();
    if (session?.loggedIn) {
      return true;
    }

    if (typeof openAnonymousStoryPopup === 'function') {
      openAnonymousStoryPopup();
      return false;
    }

    if (errorMessage) {
      errorMessage.textContent = 'Connectez-vous pour publier une histoire.';
      errorMessage.hidden = false;
    } else {
      window.alert('Connectez-vous pour publier une histoire.');
    }

    openAdminAuthDialog('login');
    return false;
  };

  const ensureStoryPromptBindings = () => {
    document.querySelectorAll('.add-story-button').forEach((button) => {
      if (button.dataset.storyPromptBound === 'true') return;
      button.dataset.storyPromptBound = 'true';
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!ensureLoggedInForStorySubmission()) return;
        syncAuthorField();
        if (typeof modal?.showModal === 'function') {
          modal.showModal();
        } else {
          modal?.setAttribute('open', 'open');
        }
      });
    });
  };

  const openModal = () => {
    if (!ensureLoggedInForStorySubmission()) return;
    clearSubmissionFeedback();
    syncAuthorField();
    if (!modal) return;
    if (typeof modal.showModal === 'function') {
      modal.showModal();
    } else {
      modal.setAttribute('open', 'open');
    }
  };

  syncAuthorField();
  bindStoryUploadPreview();

  const closeModal = () => {
    if (!modal) return;
    modal.close();
    clearSubmissionFeedback();
  };

  ensureStoryPromptBindings();

  if (chronicleTrack) {
    chronicleTrack.addEventListener('click', (event) => {
      const button = event.target.closest('.add-story-button');
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      openModal();
    });
  }

  closeButton?.addEventListener('click', closeModal);
  cancelButton?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (event) => {
    if (event.target === modal) closeModal();
  });

  form?.addEventListener('input', clearSubmissionFeedback);
  form?.addEventListener('change', clearSubmissionFeedback);

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearSubmissionFeedback();

    if (!ensureLoggedInForStorySubmission()) {
      return;
    }

    const formData = new FormData(form);
    const author = String(formData.get('author') || '').trim();
    const authorRoleValue = String(formData.get('authorRole') || '').trim();
    const title = String(formData.get('title') || '').trim();
    const summary = String(formData.get('summary') || '').trim();
    const firstCoverFiles = Array.from(formData.getAll('firstCover')).filter((file) => file && file.name);
    const storyFiles = Array.isArray(activeStoryUploadFiles)
      ? [...activeStoryUploadFiles]
      : Array.from(formData.getAll('storyFiles')).filter((file) => file && file.name);

    if (!author) {
      showSubmissionError('Merci d’indiquer votre nom avant de publier l’histoire.');
      return;
    }

    if (!['auteur', 'autrice'].includes(authorRoleValue)) {
      showSubmissionError('Choisissez si vous publiez en tant qu’auteur ou autrice.');
      return;
    }

    if (!title) {
      showSubmissionError('Le titre de l’histoire est obligatoire avant publication.');
      return;
    }

    if (!summary) {
      showSubmissionError('Ajoute un résumé ou pitch pour présenter ton histoire.');
      return;
    }

    if (!firstCoverFiles.length && !storyFiles.length) {
      showSubmissionError('Ajoute au moins un fichier à ta contribution. Son nom et sa numérotation sont libres.');
      return;
    }

    try {
      const allSelectedFiles = Array.isArray(activeStoryUploadFiles)
        ? [...firstCoverFiles, ...activeStoryUploadFiles]
        : [...firstCoverFiles, ...storyFiles];

      const pageEntries = await Promise.all(
        allSelectedFiles.map(async (file) => ({
          name: file.name,
          dataUrl: await readFileAsDataUrl(file),
        }))
      );

      const uniquePageEntries = [...pageEntries].filter((entry, index, array) => {
        const firstIndex = array.findIndex((candidate) => candidate.name === entry.name && candidate.dataUrl === entry.dataUrl);
        return firstIndex === index;
      });

      const firstImageEntry = uniquePageEntries.find((entry) => /\.(png|jpe?g|webp|gif|svg)$/i.test(entry.name || '')) || null;
      const firstCoverFile = firstCoverFiles[0] || uniquePageEntries.find((entry) => isStoryOpeningCoverName(entry.name)) || firstImageEntry;
      const lastCoverFile = [...uniquePageEntries].reverse().find((entry) => isStoryEndingCoverName(entry.name)) || null;

      const orderedPageFiles = [...uniquePageEntries].sort((a, b) => {
        const aInfo = getStoryPageSortInfo(a.name || '');
        const bInfo = getStoryPageSortInfo(b.name || '');
        if (aInfo.isCover !== bInfo.isCover) return aInfo.isCover ? -1 : 1;
        const aHasNumber = aInfo.number !== Number.MAX_SAFE_INTEGER;
        const bHasNumber = bInfo.number !== Number.MAX_SAFE_INTEGER;
        if (aHasNumber && bHasNumber && aInfo.number !== bInfo.number) return aInfo.number - bInfo.number;
        return uniquePageEntries.indexOf(a) - uniquePageEntries.indexOf(b);
      });

      const firstCoverPreview = firstCoverFile ? firstCoverFile.dataUrl || await readFileAsDataUrl(firstCoverFile) : '';
      const lastCoverPreview = lastCoverFile ? lastCoverFile.dataUrl || await readFileAsDataUrl(lastCoverFile) : '';
      const allStoryPages = orderedPageFiles.map((page) => page.dataUrl).filter(Boolean);
      const fullStoryPages = [...new Set([
        ...allStoryPages,
        ...(firstCoverPreview ? [firstCoverPreview] : []),
        ...(lastCoverPreview ? [lastCoverPreview] : []),
      ])].filter(Boolean);

      const front = firstCoverPreview || getPreferredStoryCover(fullStoryPages) || fullStoryPages[0] || 'assets/images/portrait-placeholder.svg';

      const submitted = {
        id: createManuscriptId(),
        author: author || getStoryAuthorNameFromSession(),
        authorRole: normalizeManuscriptAuthorRole(authorRoleValue),
        email: String(getStoredAdminSession()?.email || '').trim(),
        title: String(formData.get('title') || '').trim() || 'Nouvelle histoire',
        summary: formData.get('summary') || '',
        fileCount: fullStoryPages.length,
        files: fullStoryPages.map((page, index) => `page-${index + 1}`),
        pages: fullStoryPages,
        front: firstCoverPreview || front,
        firstCover: firstCoverPreview,
        lastCover: lastCoverPreview,
        status: 'pending',
        submittedAt: new Date().toISOString(),
        likes: 0,
        dislikes: 0,
        score: 0,
      };

      await persistSubmittedManuscript(submitted);
      const authorPromotion = promoteCurrentUserToAuthor(authorRoleValue);
      showActionToast('Création envoyée pour validation');

      form.reset();
      if (successMessage) {
        successMessage.textContent = 'Création envoyée : elle sera publiée après validation par Bouddha.';
        successMessage.hidden = false;
      }
      if (errorMessage) {
        errorMessage.hidden = true;
        errorMessage.textContent = '';
      }
      modal?.classList.remove('is-submission-error');
      modal?.classList.add('is-submission-success');

      window.setTimeout(() => {
        if (typeof closeModal === 'function') {
          closeModal();
        }
        if (typeof setupChronicleExperience === 'function') {
          setupChronicleExperience();
        }
        if (authorPromotion.promoted) {
          showAuthorPromotionCelebration(authorRoleValue, authorPromotion.session);
        }
      }, 1200);
    } catch (error) {
      console.error('Story submission failed', error);
      const storageIsFull = error?.name === 'QuotaExceededError' || /quota|storage/i.test(String(error?.message || ''));
      showSubmissionError(storageIsFull
        ? 'Les fichiers dépassent encore la capacité du navigateur. Réduisez le poids des vidéos, PDF ou archives, puis réessayez. Les grandes images sont maintenant optimisées automatiquement.'
        : `Impossible d’enregistrer cette contribution${error?.message ? ` : ${error.message}` : '.'}`);
    }
  });
}

function setupDonationForm() {
  const donationForm = document.getElementById('donation-form');
  const donationModal = document.getElementById('donation-modal');
  const openDonationButton = document.getElementById('open-donation-modal');
  const closeDonationButton = document.getElementById('close-donation-modal');
  const donationResultModal = document.getElementById('donation-result-modal');
  const closeDonationResultButton = document.getElementById('close-donation-result-modal');
  const donationResultMessage = document.getElementById('donation-result-message');
  const manageRecurringDonationButton = document.getElementById('manage-recurring-donation');
  const donationStatus = document.getElementById('donation-status');
  const amountInput = document.getElementById('donation-amount');
  const currencyInput = document.getElementById('donation-currency');
  const currencySymbol = document.getElementById('donation-currency-symbol');
  const emailInput = document.getElementById('donation-email');
  const transferNote = document.getElementById('donation-bank-transfer-note');
  const recurringNote = document.getElementById('donation-recurring-note');
  const recurringConsent = document.getElementById('donation-recurring-consent');
  const recurringConsentInput = document.getElementById('donation-recurring-consent-input');
  const recurringConsentText = document.getElementById('donation-recurring-consent-text');
  const submitButton = document.getElementById('donation-submit');
  if (!donationForm || !donationModal || !donationResultModal || !donationResultMessage || !manageRecurringDonationButton || !donationStatus || !amountInput || !currencyInput || !emailInput || !recurringConsent || !recurringConsentInput || !recurringConsentText || !submitButton) return;

  const currencySymbols = { eur: '€', usd: '$', gbp: '£' };
  const frequencyLabels = {
    one_time: 'ponctuel',
    weekly: 'hebdomadaire',
    monthly: 'mensuel',
  };
  const formatDonationAmount = (amount, currency) => new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: String(currency || 'eur').toUpperCase(),
  }).format(Number(amount || 0));

  const setStatus = (message = '', type = 'info') => {
    donationStatus.hidden = !message;
    donationStatus.textContent = message;
    donationStatus.classList.remove('is-success', 'is-error');
    if (type === 'success') donationStatus.classList.add('is-success');
    if (type === 'error') donationStatus.classList.add('is-error');
  };

  const getPaymentMethod = () => donationForm.querySelector('input[name="paymentMethod"]:checked')?.value || 'card';
  const getDonationFrequency = () => donationForm.querySelector('input[name="donationFrequency"]:checked')?.value || 'one_time';

  const syncDonationChoices = () => {
    const donationFrequency = getDonationFrequency();
    const isRecurring = donationFrequency !== 'one_time';
    const cardInput = donationForm.querySelector('input[name="paymentMethod"][value="card"]');
    const bankTransferInput = donationForm.querySelector('input[name="paymentMethod"][value="bank_transfer"]');
    const bankTransferOption = bankTransferInput?.closest('.donation-method-option');

    if (bankTransferInput) {
      bankTransferInput.disabled = isRecurring;
      bankTransferOption?.classList.toggle('is-unavailable', isRecurring);
      bankTransferOption?.setAttribute('aria-disabled', String(isRecurring));
      if (isRecurring && bankTransferInput.checked && cardInput) cardInput.checked = true;
    }

    const paymentMethod = getPaymentMethod();
    const isBankTransfer = paymentMethod === 'bank_transfer';

    if (isBankTransfer) {
      currencyInput.value = 'eur';
      currencyInput.disabled = true;
      emailInput.required = true;
      transferNote.hidden = false;
    } else {
      currencyInput.disabled = false;
      emailInput.required = false;
      transferNote.hidden = true;
    }

    if (recurringNote) recurringNote.hidden = !isRecurring;
    recurringConsent.hidden = !isRecurring;
    recurringConsentInput.required = isRecurring;
    if (!isRecurring) recurringConsentInput.checked = false;
    recurringConsentText.textContent = isRecurring
      ? `Je confirme que ce soutien sera renouvelé chaque ${donationFrequency === 'weekly' ? 'semaine' : 'mois'} jusqu’à annulation.`
      : 'Je confirme ce soutien récurrent.';
    submitButton.textContent = isRecurring
      ? `Soutenir chaque ${donationFrequency === 'weekly' ? 'semaine' : 'mois'}`
      : 'Envoyer à Bouddha';
    if (currencySymbol) currencySymbol.textContent = currencySymbols[currencyInput.value] || '€';
  };

  const closeDonationModal = () => {
    if (typeof donationModal.close === 'function') {
      donationModal.close();
    } else {
      donationModal.removeAttribute('open');
    }
  };

  const closeDonationResultModal = () => {
    if (typeof donationResultModal.close === 'function') {
      donationResultModal.close();
    } else {
      donationResultModal.removeAttribute('open');
    }
  };

  const openRecurringDonationResult = (amount, frequency, sessionId) => {
    const frequencyLabel = frequency === 'weekly' ? 'hebdomadaire' : 'mensuel';
    donationResultMessage.textContent = `Merci pour votre soutien ${frequencyLabel} de ${amount}. Vous pouvez gérer ou annuler votre soutien depuis le portail Stripe.`;
    manageRecurringDonationButton.dataset.sessionId = sessionId;
    manageRecurringDonationButton.hidden = false;

    if (typeof donationResultModal.showModal === 'function') {
      donationResultModal.showModal();
    } else {
      donationResultModal.setAttribute('open', 'open');
    }
  };

  const openDonationModal = () => {
    setStatus();
    syncDonationChoices();
    if (typeof donationModal.showModal === 'function') {
      donationModal.showModal();
    } else {
      donationModal.setAttribute('open', 'open');
    }
    amountInput.focus();
  };

  const removeDonationQuery = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('donation');
    url.searchParams.delete('session_id');
    window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
  };

  const handleDonationReturn = async () => {
    const url = new URL(window.location.href);
    const donationState = url.searchParams.get('donation');
    const sessionId = url.searchParams.get('session_id');
    if (!donationState) return;

    if (donationState === 'cancelled') {
      removeDonationQuery();
      showActionToast('Envoi annulé');
      return;
    }

    if (donationState !== 'return' || !sessionId) {
      removeDonationQuery();
      return;
    }

    try {
      const response = await fetch(`/api/donations/checkout-session/${encodeURIComponent(sessionId)}`, {
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
      });
      const payload = await response.json().catch(() => ({}));
      removeDonationQuery();

      if (!response.ok) throw new Error(payload.error || 'Impossible de vérifier le paiement.');

      const amount = formatDonationAmount((Number(payload.amountTotal || 0) / 100), payload.currency);
      if (payload.paymentStatus === 'paid') {
        const frequency = String(payload.frequency || 'one_time');
        const frequencyLabel = frequencyLabels[frequency] || 'ponctuel';
        if (frequency !== 'one_time') {
          openRecurringDonationResult(amount, frequency, sessionId);
          return;
        }
        showActionToast(
          frequency === 'one_time'
            ? `Merci pour votre soutien de ${amount}`
            : `Merci pour votre soutien ${frequencyLabel} de ${amount}`
        );
        return;
      }

      if (payload.paymentMethod === 'bank_transfer') {
        showActionToast('Merci. Stripe traite votre virement bancaire.');
        return;
      }

      showActionToast('Votre paiement est en cours de confirmation.');
    } catch {
      removeDonationQuery();
      showActionToast('Retour de paiement reçu. Vérifiez votre e-mail Stripe pour le statut.', true);
    }
  };

  openDonationButton?.addEventListener('click', openDonationModal);
  closeDonationButton?.addEventListener('click', closeDonationModal);
  closeDonationResultButton?.addEventListener('click', closeDonationResultModal);
  donationModal.addEventListener('click', (event) => {
    if (event.target === donationModal) closeDonationModal();
  });
  donationResultModal.addEventListener('click', (event) => {
    if (event.target === donationResultModal) closeDonationResultModal();
  });
  manageRecurringDonationButton.addEventListener('click', async () => {
    const sessionId = String(manageRecurringDonationButton.dataset.sessionId || '');
    if (!sessionId) return;

    manageRecurringDonationButton.disabled = true;
    try {
      const response = await fetch(`/api/donations/checkout-session/${encodeURIComponent(sessionId)}/customer-portal`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.url) {
        throw new Error(payload.error || 'Le portail Stripe est indisponible.');
      }
      window.location.assign(payload.url);
    } catch (error) {
      donationResultMessage.textContent = error.message || 'Le portail Stripe est indisponible. Réessayez plus tard.';
      manageRecurringDonationButton.disabled = false;
    }
  });
  donationForm.querySelectorAll('input[name="paymentMethod"]').forEach((input) => {
    input.addEventListener('change', syncDonationChoices);
  });
  donationForm.querySelectorAll('input[name="donationFrequency"]').forEach((input) => {
    input.addEventListener('change', syncDonationChoices);
  });
  currencyInput.addEventListener('change', syncDonationChoices);
  void handleDonationReturn();

  donationForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const amount = String(amountInput.value || '').trim();
    const paymentMethod = getPaymentMethod();
    const frequency = getDonationFrequency();
    const recurringConsentAccepted = recurringConsentInput.checked;
    const currency = String(currencyInput.value || 'eur').toLowerCase();
    const email = String(emailInput.value || '').trim();
    const normalizedAmount = Number(amount.replace(',', '.'));

    if (!Number.isFinite(normalizedAmount) || normalizedAmount < 1 || normalizedAmount > 100000) {
      setStatus('Saisissez un montant compris entre 1 et 100 000.', 'error');
      amountInput.focus();
      return;
    }

    if (paymentMethod === 'bank_transfer' && !email) {
      setStatus('Votre adresse e-mail est requise pour recevoir les instructions de virement.', 'error');
      emailInput.focus();
      return;
    }

    if (frequency !== 'one_time' && paymentMethod !== 'card') {
      setStatus('Les soutiens récurrents sont disponibles uniquement par carte bancaire.', 'error');
      return;
    }

    if (frequency !== 'one_time' && !recurringConsentAccepted) {
      setStatus('Confirmez la fréquence du soutien récurrent avant de continuer.', 'error');
      recurringConsentInput.focus();
      return;
    }

    setStatus('Redirection sécurisée vers Stripe…');
    donationForm.setAttribute('aria-busy', 'true');
    submitButton.disabled = true;

    try {
      const response = await fetch('/api/donations/checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ amount, currency, paymentMethod, frequency, recurringConsent: recurringConsentAccepted, email }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.url) {
        throw new Error(payload.error || 'Le paiement sécurisé est indisponible.');
      }

      window.location.assign(payload.url);
    } catch (error) {
      setStatus(error.message || 'Le paiement sécurisé est indisponible. Réessayez plus tard.', 'error');
      donationForm.removeAttribute('aria-busy');
      submitButton.disabled = false;
    }
  });
}

setupDynamicHeader();
setupAdminAuthDialog();
setupCursorGlow();
setupRevealSequence();
setupNeonPointerParallax();
setupInteractiveCardTilt();
setupNeonParticles();
setupHeroStatsPulse();
setupSectionCinematics();
setupEdisonOrbImage();
setupCharacterDiscordDialog();
setupChronicleVoteControls();
setupStoryReaderControls();
setupNeonButtonMotion();
setupSelectionGlow();
setupStorySubmissionForm();
setupDonationForm();
setupDiscordChannelBubble();
setupChronicleExperience();
