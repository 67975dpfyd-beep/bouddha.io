const header = document.querySelector(".site-header");

const primaryNavigation = document.querySelector(".nav-links");
if (primaryNavigation && !primaryNavigation.querySelector('a[href="ia.html"]')) {
    const aiLink = document.createElement("a");
    aiLink.href = "ia.html";
    aiLink.textContent = "Outils";
    const profileLink = primaryNavigation.querySelector('a[href="profile.html"]');
    primaryNavigation.insertBefore(aiLink, profileLink || null);
}

const SHARED_SESSION_KEY = "bouddha-admin-auth";
const SHARED_DATABASE_KEY = "bouddha-app-database-v1";
const SHARED_ACCOUNTS_KEY = "bouddha-admin-accounts";

function readSharedSession() {
    try {
        const directSession = JSON.parse(localStorage.getItem(SHARED_SESSION_KEY) || "null");
        if (directSession && typeof directSession === "object") return directSession;

        const database = JSON.parse(localStorage.getItem(SHARED_DATABASE_KEY) || "null");
        return database?.session && typeof database.session === "object" ? database.session : null;
    } catch {
        return null;
    }
}

function readSharedAccounts() {
    try {
        const database = JSON.parse(localStorage.getItem(SHARED_DATABASE_KEY) || "null");
        if (Array.isArray(database?.accounts) && database.accounts.length) return database.accounts;

        const accounts = JSON.parse(localStorage.getItem(SHARED_ACCOUNTS_KEY) || "[]");
        return Array.isArray(accounts) ? accounts : [];
    } catch {
        return [];
    }
}

function normalizeIdentity(value = "") {
    return String(value || "").trim().toLocaleLowerCase("fr-FR");
}

function isSharedSuperAdmin(session = readSharedSession()) {
    const email = normalizeIdentity(session?.email);
    return session?.role === "super_admin" || email === "bouddha692026@icloud.com" || email === "admin@bouddhaandco.fr";
}

function saveSharedSession(account) {
    const session = {
        loggedIn: true,
        username: account.username || account.email?.split("@")[0] || "Utilisateur",
        email: account.email || "",
        role: account.role || "member",
        authorTitle: account.authorTitle || "auteur",
        rights: Array.isArray(account.rights) ? account.rights : [],
        provider: account.provider || "local",
        avatar: account.avatar || account.picture || account.photoURL || null,
        bio: account.bio || "",
        soulmateName: account.soulmateName || "",
        badge: account.badge && typeof account.badge === "object" ? account.badge : {},
        loggedAt: new Date().toISOString(),
    };

    writeSharedSession(session);
    return session;
}

function writeSharedSession(session) {
    localStorage.setItem(SHARED_SESSION_KEY, JSON.stringify(session));

    let database = {};
    try {
        database = JSON.parse(localStorage.getItem(SHARED_DATABASE_KEY) || "{}") || {};
    } catch {
        database = {};
    }
    database.accounts = Array.isArray(database.accounts) ? database.accounts : readSharedAccounts();
    database.session = session;
    localStorage.setItem(SHARED_DATABASE_KEY, JSON.stringify(database));
}

function createSharedLoginDialog() {
    const dialog = document.createElement("dialog");
    dialog.className = "shared-login-dialog";
    dialog.setAttribute("aria-labelledby", "shared-login-title");
    dialog.innerHTML = `
        <form class="shared-login-panel" data-shared-login-form>
            <div class="shared-login-heading">
                <div>
                    <span class="shared-login-eyebrow">Compte Bouddha &amp; Co</span>
                    <h2 id="shared-login-title">Se connecter</h2>
                </div>
                <button class="shared-login-close" type="button" data-shared-login-close aria-label="Fermer">&times;</button>
            </div>
            <label>
                <span>E-mail ou nom</span>
                <input name="email" type="text" autocomplete="username" required>
            </label>
            <label>
                <span>Mot de passe</span>
                <input name="password" type="password" autocomplete="current-password" required>
            </label>
            <p class="shared-login-error" data-shared-login-error hidden></p>
            <button class="button primary shared-login-submit" type="submit">Se connecter</button>
            <small>La même session sera utilisée sur Bouddha &amp; Co et 99%.</small>
        </form>`;
    document.body.append(dialog);

    const form = dialog.querySelector("[data-shared-login-form]");
    const errorNode = dialog.querySelector("[data-shared-login-error]");
    dialog.querySelector("[data-shared-login-close]")?.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
    });

    form?.addEventListener("submit", (event) => {
        event.preventDefault();
        const formData = new FormData(form);
        const identity = normalizeIdentity(formData.get("email"));
        const password = String(formData.get("password") || "").trim();
        const account = readSharedAccounts().find((candidate) => {
            const sameIdentity = normalizeIdentity(candidate.email) === identity || normalizeIdentity(candidate.username) === identity;
            const storedPassword = String(candidate.password || "").trim();
            return sameIdentity && (storedPassword === password || storedPassword.toLocaleLowerCase("fr-FR") === password.toLocaleLowerCase("fr-FR"));
        });

        if (!account) {
            if (errorNode) {
                errorNode.textContent = "Identifiants invalides. Vérifiez votre e-mail, votre nom et votre mot de passe.";
                errorNode.hidden = false;
            }
            return;
        }

        saveSharedSession(account);
        if (errorNode) errorNode.hidden = true;
        form.reset();
        dialog.close();
        renderSharedUser();
        renderProfileWorkspace();
        renderForum();
    });

    return dialog;
}

function safeCssImage(value = "") {
    const image = String(value || "");
    return image.startsWith("data:image/") || image.startsWith("https://") || image.startsWith("http://")
        ? `url(${JSON.stringify(image)})`
        : "";
}

function renderSharedUser() {
    const userLink = document.querySelector("[data-shared-user]");
    const avatarNode = document.querySelector("[data-shared-user-avatar]");
    const nameNode = document.querySelector("[data-shared-user-name]");
    if (!userLink || !avatarNode || !nameNode) return;

    const session = readSharedSession();
    const username = String(session?.username || "").trim();
    const isConnected = Boolean(session?.loggedIn && username);

    userLink.classList.toggle("is-connected", isConnected);
    userLink.setAttribute("aria-label", isConnected
        ? `Profil Bouddha & Co de ${username}`
        : "Se connecter sur Bouddha & Co");
    nameNode.textContent = isConnected ? username : "Se connecter";
    avatarNode.textContent = isConnected ? username.charAt(0).toUpperCase() : "?";

    const badge = session?.badge && typeof session.badge === "object" ? session.badge : {};
    const avatarImage = safeCssImage(badge.image || session?.avatar || session?.picture || session?.photoURL);
    const backgroundImage = safeCssImage(badge.backgroundImage);
    avatarNode.classList.toggle("has-image", Boolean(isConnected && avatarImage));
    avatarNode.style.setProperty("--shared-user-image", avatarImage || "none");
    avatarNode.style.setProperty("--shared-user-background-image", backgroundImage || "none");
    avatarNode.style.setProperty("--shared-user-image-position", `${Number(badge.imagePositionX) || 50}% ${Number(badge.imagePosition) || 50}%`);
    avatarNode.style.setProperty("--shared-user-image-size", badge.shape === "square" ? "contain" : `${Number(badge.imageScale) || 100}%`);
    avatarNode.style.setProperty("--shared-user-background", badge.background || "#b3fa73");
    userLink.style.setProperty("--shared-user-border", badge.border || "rgba(179, 250, 115, 0.7)");
    userLink.style.setProperty("--shared-user-glow", badge.glow || "rgba(179, 250, 115, 0.18)");
    userLink.style.setProperty("--shared-user-radius", badge.shape === "square" ? "10px" : badge.shape === "hexagon" ? "28%" : "50%");
}

const sharedLoginDialog = createSharedLoginDialog();
document.querySelector("[data-shared-user]")?.addEventListener("click", (event) => {
    if (readSharedSession()?.loggedIn) return;
    event.preventDefault();
    sharedLoginDialog.showModal();
    sharedLoginDialog.querySelector("input")?.focus();
});

renderSharedUser();

function readSharedManuscripts() {
    try {
        const direct = JSON.parse(localStorage.getItem("bouddha-manuscripts") || "[]");
        if (Array.isArray(direct)) return direct;
        const database = JSON.parse(localStorage.getItem(SHARED_DATABASE_KEY) || "{}");
        return Array.isArray(database?.manuscripts) ? database.manuscripts : [];
    } catch { return []; }
}

const publicBadgeDialog = document.createElement("dialog");
publicBadgeDialog.className = "shared-login-dialog public-badge-dialog";
publicBadgeDialog.innerHTML = `<div class="public-badge-panel"><div class="shared-login-heading"><div><span class="shared-login-eyebrow">Badge public</span><h2 data-public-badge-name>Profil</h2></div><button class="shared-login-close" type="button" data-close-public-badge aria-label="Fermer">&times;</button></div><div class="public-badge-identity"><div class="public-badge-avatar" data-public-badge-avatar>?</div><div><strong data-public-badge-title>Membre</strong><p data-public-badge-bio></p></div></div><section><div class="public-badge-section-title"><h3>Histoires et images partagées</h3><span data-public-badge-count></span></div><div class="public-badge-stories" data-public-badge-stories></div></section></div>`;
document.body.append(publicBadgeDialog);
publicBadgeDialog.querySelector("[data-close-public-badge]")?.addEventListener("click", () => publicBadgeDialog.close());
publicBadgeDialog.addEventListener("click", (event) => { if (event.target === publicBadgeDialog) publicBadgeDialog.close(); });

function openPublicBadge(username) {
    const normalizedName = normalizeIdentity(username);
    const account = readSharedAccounts().find((item) => normalizeIdentity(item.username) === normalizedName) || { username };
    const name = String(account.username || username || "Membre").trim();
    const stories = readSharedManuscripts().filter((story) => story.status === "approved" && (normalizeIdentity(story.author) === normalizedName || (account.email && normalizeIdentity(story.email) === normalizeIdentity(account.email))));
    const nameNode = publicBadgeDialog.querySelector("[data-public-badge-name]");
    const titleNode = publicBadgeDialog.querySelector("[data-public-badge-title]");
    const bioNode = publicBadgeDialog.querySelector("[data-public-badge-bio]");
    const countNode = publicBadgeDialog.querySelector("[data-public-badge-count]");
    const avatar = publicBadgeDialog.querySelector("[data-public-badge-avatar]");
    if (nameNode) nameNode.textContent = name || "Membre";
    if (titleNode) titleNode.textContent = account.authorTitle === "autrice" ? "Autrice" : account.role === "admin" || account.role === "super_admin" ? "Administration" : "Auteur";
    if (bioNode) bioNode.textContent = String(account.bio || "Membre de la communauté 99%.");
    if (countNode) countNode.textContent = `${stories.length} histoire${stories.length > 1 ? "s" : ""}`;
    const badge = account.badge && typeof account.badge === "object" ? account.badge : {};
    const avatarImage = safeCssImage(badge.image || account.avatar || account.picture || account.photoURL);
    if (avatar) {
        avatar.textContent = avatarImage ? "" : name.charAt(0).toUpperCase();
        avatar.style.backgroundImage = avatarImage || "none";
        avatar.style.backgroundColor = badge.background || "#b3fa73";
        avatar.style.borderColor = badge.border || "#9dff5f";
        avatar.style.boxShadow = `0 0 32px ${badge.glow || "rgba(179,250,115,.3)"}`;
        avatar.style.borderRadius = badge.shape === "square" ? "16px" : badge.shape === "hexagon" ? "28%" : "50%";
        const ownsBadge = normalizedName === normalizeIdentity(readSharedSession()?.username);
        avatar.classList.toggle("is-editable", ownsBadge);
        avatar.setAttribute("role", ownsBadge ? "button" : "img");
        avatar.setAttribute("aria-label", ownsBadge ? "Modifier mon badge et ma photo" : `Photo de profil de ${name}`);
        avatar.tabIndex = ownsBadge ? 0 : -1;
        avatar.onclick = ownsBadge ? () => { window.location.href = "profile.html"; } : null;
        avatar.onkeydown = ownsBadge ? (event) => { if (["Enter", " "].includes(event.key)) { event.preventDefault(); window.location.href = "profile.html"; } } : null;
    }
    const storyHost = publicBadgeDialog.querySelector("[data-public-badge-stories]");
    storyHost.replaceChildren();
    if (!stories.length) {
        const empty = document.createElement("p");
        empty.className = "empty-community-state";
        empty.textContent = "Aucune histoire publique pour le moment.";
        storyHost.append(empty);
    }
    stories.forEach((story) => {
        const details = document.createElement("details");
        details.className = "public-badge-story";
        const summary = document.createElement("summary");
        const cover = document.createElement("img");
        cover.src = story.front || story.firstCover || story.pages?.[0] || "/assets/images/portrait-placeholder.svg";
        cover.alt = `Couverture de ${story.title || "l’histoire"}`;
        const copy = document.createElement("span");
        const title = document.createElement("strong");
        title.textContent = story.title || "Histoire sans titre";
        const description = document.createElement("small");
        description.textContent = story.summary || "Ouvrir pour voir toutes les images";
        copy.append(title, description);
        summary.append(cover, copy);
        const gallery = document.createElement("div");
        gallery.className = "public-badge-gallery";
        [...new Set((story.pages || []).filter(Boolean))].forEach((source, index) => {
            const image = document.createElement("img");
            image.src = source;
            image.alt = `Page ${index + 1} de ${story.title || "l’histoire"}`;
            image.loading = "lazy";
            gallery.append(image);
        });
        details.append(summary, gallery);
        storyHost.append(details);
    });
    publicBadgeDialog.showModal();
}

function createPublicBadgeButton(username, prefix = "") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "public-badge-link";
    button.textContent = `${prefix}${username}`;
    button.setAttribute("aria-label", `Voir le badge de ${username}`);
    button.addEventListener("click", () => openPublicBadge(username));
    return button;
}

async function requestStripeJson(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Stripe est momentanément indisponible.");
    return payload;
}

const donationDialog = document.querySelector("[data-donation-dialog]");
const donationForm = document.querySelector("[data-donation-form]");
const donationStatus = document.querySelector("[data-donation-status]");
const donationSubmit = document.querySelector("[data-donation-submit]");

function setDonationStatus(message = "", isError = false) {
    if (!donationStatus) return;
    donationStatus.textContent = message;
    donationStatus.hidden = !message;
    donationStatus.classList.toggle("is-error", isError);
}

function syncDonationOptions() {
    if (!donationForm) return;
    const frequency = donationForm.querySelector('input[name="frequency"]:checked')?.value || "one_time";
    const recurring = frequency !== "one_time";
    const bankOption = donationForm.querySelector("[data-bank-transfer-option]");
    const bankInput = donationForm.querySelector('input[value="bank_transfer"]');
    const cardInput = donationForm.querySelector('input[value="card"]');
    const currencyInput = donationForm.querySelector('select[name="currency"]');
    const consent = donationForm.querySelector("[data-recurring-consent]");
    if (bankOption) bankOption.hidden = recurring;
    if (recurring && bankInput?.checked && cardInput) cardInput.checked = true;
    if (bankInput?.checked && currencyInput) currencyInput.value = "eur";
    if (consent) consent.hidden = !recurring;
}

document.querySelector("[data-open-donation]")?.addEventListener("click", () => {
    const session = readSharedSession();
    const emailInput = donationForm?.querySelector('input[name="email"]');
    if (emailInput && !emailInput.value) emailInput.value = session?.email || "";
    setDonationStatus();
    donationDialog?.showModal();
});
document.querySelector("[data-close-donation]")?.addEventListener("click", () => donationDialog?.close());
donationDialog?.addEventListener("click", (event) => {
    if (event.target === donationDialog) donationDialog.close();
});
donationForm?.addEventListener("change", syncDonationOptions);
syncDonationOptions();

donationForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(donationForm);
    const frequency = String(formData.get("frequency") || "one_time");
    const recurringConsent = formData.get("recurringConsent") === "true";
    if (frequency !== "one_time" && !recurringConsent) {
        setDonationStatus("Confirmez le don récurrent avant de continuer.", true);
        return;
    }

    donationSubmit.disabled = true;
    setDonationStatus("Ouverture de la page Stripe sécurisée…");
    try {
        const payload = await requestStripeJson("/api/donations/checkout-session", {
            method: "POST",
            body: JSON.stringify({
                amount: formData.get("amount"),
                currency: formData.get("currency"),
                email: formData.get("email"),
                paymentMethod: formData.get("paymentMethod"),
                frequency,
                recurringConsent,
                returnPath: "/99/",
            }),
        });
        if (!payload.url) throw new Error("Stripe n’a pas retourné de lien sécurisé.");
        window.location.assign(payload.url);
    } catch (error) {
        setDonationStatus(error.message, true);
        donationSubmit.disabled = false;
    }
});

const donationReturn = new URLSearchParams(window.location.search);
const donationSessionId = donationReturn.get("session_id") || "";
const donationReturnStatus = document.querySelector("[data-donation-return-status]");
if (donationReturn.get("donation") === "return" && donationSessionId) {
    requestStripeJson(`/api/donations/checkout-session/${encodeURIComponent(donationSessionId)}`)
        .then((payload) => {
            if (donationReturnStatus) donationReturnStatus.textContent = payload.paymentStatus === "paid"
                ? "Merci pour votre soutien ♥ Votre don Stripe est confirmé."
                : "Merci. Stripe traite encore votre don et confirmera sa réception.";
        })
        .catch((error) => {
            if (donationReturnStatus) donationReturnStatus.textContent = error.message;
        })
        .finally(() => window.history.replaceState({}, "", `${window.location.pathname}#soutien`));
} else if (donationReturn.get("donation") === "cancelled") {
    if (donationReturnStatus) donationReturnStatus.textContent = "Le don a été annulé avant validation.";
    window.history.replaceState({}, "", `${window.location.pathname}#soutien`);
}

window.addEventListener("pageshow", renderSharedUser);
window.addEventListener("storage", (event) => {
    if (event.key === SHARED_SESSION_KEY || event.key === SHARED_DATABASE_KEY) renderSharedUser();
});

const PROGRAMME_STORAGE_KEY = "99-programme-ideas";
const FORUM_STORAGE_KEY = "99-forum-topics";
const LIKE_VOTER_KEY = "99-like-voter-id";

function readCollection(key) {
    try {
        const value = JSON.parse(localStorage.getItem(key) || "[]");
        return Array.isArray(value) ? value : [];
    } catch {
        return [];
    }
}

function writeCollection(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
}

function renderHomeLatestForumTopic() {
    const link = document.querySelector("[data-home-latest-forum]");
    if (!link) return;
    const latestTopic = readCollection(FORUM_STORAGE_KEY).slice().sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))[0];
    const title = link.querySelector("[data-home-latest-forum-title]");
    const action = link.querySelector("[data-home-latest-forum-action]");
    if (!latestTopic) {
        link.href = "forum.html";
        if (title) title.textContent = "Lancer le premier sujet";
        if (action) action.textContent = "Accéder au forum →";
        return;
    }
    link.href = `forum.html?topic=${encodeURIComponent(latestTopic.id)}`;
    link.setAttribute("aria-label", `Lire le dernier sujet du forum : ${latestTopic.title}`);
    if (title) title.textContent = latestTopic.title;
    if (action) action.textContent = "Lire le dernier sujet et participer →";
}
renderHomeLatestForumTopic();

function createCommunityId() {
    return typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getLikeVoterId() {
    const session = readSharedSession();
    if (session?.loggedIn) return `user:${normalizeIdentity(session.email || session.username)}`;
    let voterId = localStorage.getItem(LIKE_VOTER_KEY) || "";
    if (!voterId) {
        voterId = `device:${createCommunityId()}`;
        localStorage.setItem(LIKE_VOTER_KEY, voterId);
    }
    return voterId;
}

function requireSharedSession() {
    const session = readSharedSession();
    if (session?.loggedIn) return session;
    sharedLoginDialog.showModal();
    sharedLoginDialog.querySelector("input")?.focus();
    return null;
}

function formatCommunityDate(value) {
    try {
        return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
    } catch {
        return "Récemment";
    }
}

const programmeForm = document.querySelector("[data-programme-form]");
const programmeList = document.querySelector("[data-programme-list]");
const programmeStatus = document.querySelector("[data-programme-status]");

function renderProgrammeIdeas() {
    if (!programmeList) return;
    const ideas = readCollection(PROGRAMME_STORAGE_KEY);
    programmeList.replaceChildren();
    if (!ideas.length) {
        const empty = document.createElement("p");
        empty.className = "empty-community-state";
        empty.textContent = "Aucune proposition pour le moment. La première peut être la tienne.";
        programmeList.append(empty);
        return;
    }
    ideas.slice().reverse().forEach((idea) => {
        const article = document.createElement("article");
        article.className = "community-card";
        const title = document.createElement("h3");
        title.textContent = idea.title;
        const description = document.createElement("p");
        description.textContent = idea.description;
        const meta = document.createElement("small");
        meta.textContent = `${idea.author} · ${formatCommunityDate(idea.createdAt)}`;
        article.append(title, description, meta);
        programmeList.append(article);
    });
}

programmeForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const session = requireSharedSession();
    if (!session) return;
    const data = new FormData(programmeForm);
    const ideas = readCollection(PROGRAMME_STORAGE_KEY);
    ideas.push({ id: createCommunityId(), title: String(data.get("title") || "").trim(), description: String(data.get("description") || "").trim(), author: session.username, createdAt: new Date().toISOString() });
    writeCollection(PROGRAMME_STORAGE_KEY, ideas);
    programmeForm.reset();
    if (programmeStatus) programmeStatus.textContent = "Proposition ajoutée au programme.";
    renderProgrammeIdeas();
});
renderProgrammeIdeas();

const forumForm = document.querySelector("[data-forum-form]");
const forumList = document.querySelector("[data-forum-list]");
const forumStatus = document.querySelector("[data-forum-status]");
const richEditor = document.querySelector("[data-rich-editor]");
const richEditorValue = document.querySelector("[data-rich-editor-value]");
const richEditorCount = document.querySelector("[data-editor-count]");
const richEditorToolbar = document.querySelector("[data-editor-toolbar]");
let requestedForumTopicHandled = false;

if (richEditorToolbar && richEditor && !richEditorToolbar.querySelector("[data-editor-file]")) {
    richEditorToolbar.insertAdjacentHTML("beforeend", `<span class="toolbar-separator"></span><label class="editor-file-button"><span>＋ Fichier</span><input type="file" data-editor-file multiple></label>`);
    richEditor.insertAdjacentHTML("afterend", `<aside class="media-layout-panel" data-media-layout hidden><div><strong>Média sélectionné</strong><button type="button" data-media-remove>Retirer du paragraphe</button></div><div class="media-layout-grid"><label>Largeur <input type="range" min="20" max="100" value="100" data-media-width><output data-media-width-output>100%</output></label><label>Hauteur / recadrage <input type="range" min="140" max="700" value="360" data-media-height><output data-media-height-output>360 px</output></label><label>Horizontal <input type="range" min="0" max="100" value="50" data-media-x><output data-media-x-output>50%</output></label><label>Vertical <input type="range" min="0" max="100" value="50" data-media-y><output data-media-y-output>50%</output></label><label>Coins <input type="range" min="0" max="80" value="16" data-media-radius><output data-media-radius-output>16 px</output></label><label>Épaisseur bordure <input type="range" min="0" max="12" value="1" data-media-border-width><output data-media-border-width-output>1 px</output></label><label>Couleur bordure <input type="color" value="#33e6fa" data-media-border-color></label><label>Placement <select data-media-align><option value="center">Centré</option><option value="left">À gauche du texte</option><option value="right">À droite du texte</option><option value="wide">Pleine largeur</option></select></label></div></aside>`);
}

let selectedForumMedia = null;
let savedEditorRange = null;

function rememberEditorSelection() {
    const selection = window.getSelection();
    if (selection?.rangeCount && richEditor?.contains(selection.anchorNode)) savedEditorRange = selection.getRangeAt(0).cloneRange();
}

function insertAtEditorSelection(node) {
    richEditor?.focus();
    if (savedEditorRange && richEditor?.contains(savedEditorRange.commonAncestorContainer)) {
        savedEditorRange.deleteContents();
        savedEditorRange.insertNode(node);
        savedEditorRange.setStartAfter(node);
        savedEditorRange.collapse(true);
    } else richEditor?.append(node);
    const writingParagraph = document.createElement("p");
    writingParagraph.append(document.createElement("br"));
    node.after(writingParagraph);
    const nextRange = document.createRange();
    nextRange.setStart(writingParagraph, 0);
    nextRange.collapse(true);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(nextRange);
    savedEditorRange = nextRange.cloneRange();
    syncRichEditorValue();
}

function selectForumMedia(figure) {
    richEditor?.querySelectorAll(".forum-media.is-selected").forEach((item) => item.classList.remove("is-selected"));
    selectedForumMedia = figure;
    figure?.classList.add("is-selected");
    const panel = document.querySelector("[data-media-layout]");
    if (panel) panel.hidden = !figure;
}

function readForumFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener("load", () => resolve(String(reader.result || "")));
        reader.addEventListener("error", () => reject(new Error(`Impossible de lire ${file.name}.`)));
        reader.readAsDataURL(file);
    });
}

richEditor?.addEventListener("mouseup", rememberEditorSelection);
richEditor?.addEventListener("keyup", rememberEditorSelection);
richEditor?.addEventListener("click", (event) => {
    const figure = event.target.closest(".forum-media");
    if (figure) { event.preventDefault(); selectForumMedia(figure); }
});

document.querySelector("[data-editor-file]")?.addEventListener("change", async (event) => {
    const files = [...(event.target.files || [])];
    if (!files.length) return;
    rememberEditorSelection();
    for (const file of files) {
        if (file.size > 50 * 1024 * 1024) { if (forumStatus) forumStatus.textContent = `${file.name} dépasse la limite de 50 Mo.`; continue; }
        const uploadPlaceholder = document.createElement("span");
        uploadPlaceholder.className = "forum-upload-placeholder";
        uploadPlaceholder.contentEditable = "false";
        uploadPlaceholder.innerHTML = `<span aria-hidden="true">↥</span><strong></strong><small>Envoi en cours…</small>`;
        uploadPlaceholder.querySelector("strong").textContent = file.name;
        insertAtEditorSelection(uploadPlaceholder);
        try {
            if (forumStatus) forumStatus.textContent = `Envoi de ${file.name}…`;
            let upload;
            try {
                const response = await fetch("/api/99/forum/uploads", { method: "POST", headers: { "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(file.name), "x-file-type": file.type || "application/octet-stream" }, body: file });
                const contentType = response.headers.get("content-type") || "";
                const payload = contentType.includes("application/json") ? await response.json() : {};
                if (!response.ok || !payload.url) throw new Error(payload.error || "Serveur d’envoi indisponible.");
                upload = payload;
            } catch (uploadError) {
                if (file.size <= 1.5 * 1024 * 1024) {
                    const dataUrl = await readForumFileAsDataUrl(file);
                    const base64 = dataUrl.split(",")[1] || "";
                    upload = { url: dataUrl, downloadUrl: `data:application/octet-stream;base64,${base64}`, name: file.name, type: file.type, localFallback: true };
                } else {
                    const temporaryUrl = URL.createObjectURL(file);
                    upload = { url: temporaryUrl, downloadUrl: temporaryUrl, name: file.name, type: file.type, localFallback: true, temporary: true };
                }
            }
            const isSafeImage = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"].includes(file.type);
            const isSafeVideo = ["video/mp4", "video/webm", "video/ogg"].includes(file.type);
            if (isSafeImage || isSafeVideo) {
                const figure = document.createElement("figure");
                figure.className = "forum-media";
                if (upload.temporary) figure.dataset.temporaryUpload = "true";
                figure.contentEditable = "false";
                figure.style.cssText = "width:100%;margin-left:auto;margin-right:auto;border:1px solid #33e6fa;border-radius:16px";
                const media = document.createElement(isSafeVideo ? "video" : "img");
                media.src = upload.url;
                media.style.cssText = "width:100%;height:360px;object-fit:cover;object-position:50% 50%;border-radius:15px";
                if (media.tagName === "VIDEO") media.controls = true;
                else media.alt = file.name;
                figure.append(media);
                uploadPlaceholder.replaceWith(figure);
                selectForumMedia(figure);
            } else {
                const link = document.createElement("a");
                link.href = upload.downloadUrl;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                link.download = upload.name;
                link.className = "forum-attachment";
                if (upload.temporary) link.dataset.temporaryUpload = "true";
                link.textContent = `📎 ${upload.name}`;
                uploadPlaceholder.replaceWith(link);
            }
            syncRichEditorValue();
            if (forumStatus) forumStatus.textContent = upload.temporary ? `${file.name} est placé dans le texte. Vous pouvez continuer à écrire puis publier le sujet.` : upload.localFallback ? `${file.name} ajouté localement au sujet.` : `${file.name} ajouté au sujet.`;
        } catch (error) {
            uploadPlaceholder.classList.add("is-error");
            const state = uploadPlaceholder.querySelector("small");
            if (state) state.textContent = "Échec de l’envoi — cliquez sur + Fichier pour réessayer";
            if (forumStatus) forumStatus.textContent = error.message;
        }
    }
    event.target.value = "";
});

const mediaControlMap = [
    ["width", "width", "%", (value) => `${value}%`], ["height", "height", " px", (value) => `${value}px`], ["x", "objectPositionX", "%", null], ["y", "objectPositionY", "%", null], ["radius", "borderRadius", " px", (value) => `${value}px`], ["border-width", "borderWidth", " px", (value) => `${value}px`],
];
mediaControlMap.forEach(([name, property, suffix, formatter]) => document.querySelector(`[data-media-${name}]`)?.addEventListener("input", (event) => {
    if (!selectedForumMedia) return;
    const media = selectedForumMedia.querySelector("img, video");
    const value = event.target.value;
    if (name === "x" || name === "y") {
        const x = document.querySelector("[data-media-x]").value;
        const y = document.querySelector("[data-media-y]").value;
        media.style.objectPosition = `${x}% ${y}%`;
    } else if (["height"].includes(name)) media.style[property] = formatter(value);
    else { selectedForumMedia.style[property] = formatter(value); if (name === "radius") media.style.borderRadius = `${Math.max(0, Number(value) - 1)}px`; }
    const output = document.querySelector(`[data-media-${name}-output]`);
    if (output) output.textContent = `${value}${suffix}`;
    syncRichEditorValue();
}));
document.querySelector("[data-media-border-color]")?.addEventListener("input", (event) => { if (selectedForumMedia) { selectedForumMedia.style.borderColor = event.target.value; syncRichEditorValue(); } });
document.querySelector("[data-media-align]")?.addEventListener("change", (event) => {
    if (!selectedForumMedia) return;
    const mode = event.target.value;
    selectedForumMedia.style.float = ["left", "right"].includes(mode) ? mode : "none";
    selectedForumMedia.style.marginLeft = mode === "right" || mode === "center" ? "auto" : "0";
    selectedForumMedia.style.marginRight = mode === "left" || mode === "center" ? "auto" : "0";
    if (mode === "wide") selectedForumMedia.style.width = "100%";
    syncRichEditorValue();
});
document.querySelector("[data-media-remove]")?.addEventListener("click", () => { selectedForumMedia?.remove(); selectForumMedia(null); syncRichEditorValue(); });

const forumEditorShell = forumForm?.querySelector(".rich-editor-shell");
if (forumForm && forumEditorShell && !forumForm.querySelector("[data-topic-appearance]")) {
    forumEditorShell.insertAdjacentHTML("beforebegin", `
        <fieldset class="topic-appearance-panel" data-topic-appearance>
            <legend>Apparence du sujet</legend>
            <p>Donnez une identité visuelle à votre discussion.</p>
            <div class="topic-appearance-grid">
                <label><span>Icône</span><select name="topicIcon"><option value="idea">💡 Idée</option><option value="debate">💬 Débat</option><option value="alert">⚡ Urgent</option><option value="planet">🌍 Société</option><option value="heart">♥ Solidarité</option><option value="culture">✦ Culture</option><option value="tech">⌘ Numérique</option><option value="none">Sans icône</option></select></label>
                <label><span>Couleur d’accent</span><input type="color" name="topicAccent" value="#33e6fa"></label>
                <label><span>Ambiance</span><select name="topicTheme"><option value="aurora">Aurore</option><option value="midnight">Nuit profonde</option><option value="light">Clair élégant</option><option value="minimal">Minimal</option></select></label>
                <label><span>Typographie</span><select name="topicFont"><option value="modern">Moderne</option><option value="editorial">Éditoriale</option><option value="rounded">Arrondie</option><option value="mono">Technique</option></select></label>
                <label><span>Forme</span><select name="topicShape"><option value="soft">Angles doux</option><option value="round">Très arrondie</option><option value="sharp">Graphique</option></select></label>
                <label class="topic-feature-toggle"><input type="checkbox" name="topicFeatured" value="true"><span><strong>En-tête spectaculaire</strong><small>Accent renforcé et titre mis en avant</small></span></label>
            </div>
            <article class="topic-appearance-preview" data-topic-appearance-preview><span data-topic-preview-icon>💡</span><div><small>Aperçu du sujet</small><strong data-topic-preview-title>Votre titre apparaîtra ici</strong></div></article>
        </fieldset>`);
}

const topicIconMap = { idea: "💡", debate: "💬", alert: "⚡", planet: "🌍", heart: "♥", culture: "✦", tech: "⌘", none: "" };
const allowedTopicThemes = new Set(["aurora", "midnight", "light", "minimal"]);
const allowedTopicFonts = new Set(["modern", "editorial", "rounded", "mono"]);
const allowedTopicShapes = new Set(["soft", "round", "sharp"]);

function normalizeTopicAppearance(source = {}) {
    const accent = /^#[0-9a-f]{6}$/i.test(String(source.accent || "")) ? String(source.accent) : "#33e6fa";
    return {
        icon: Object.hasOwn(topicIconMap, source.icon) ? source.icon : "idea",
        accent,
        theme: allowedTopicThemes.has(source.theme) ? source.theme : "aurora",
        font: allowedTopicFonts.has(source.font) ? source.font : "modern",
        shape: allowedTopicShapes.has(source.shape) ? source.shape : "soft",
        featured: source.featured === true || source.featured === "true",
    };
}

function updateTopicAppearancePreview() {
    const preview = forumForm?.querySelector("[data-topic-appearance-preview]");
    if (!preview) return;
    const data = new FormData(forumForm);
    const appearance = normalizeTopicAppearance({ icon: data.get("topicIcon"), accent: data.get("topicAccent"), theme: data.get("topicTheme"), font: data.get("topicFont"), shape: data.get("topicShape"), featured: data.get("topicFeatured") });
    preview.className = `topic-appearance-preview theme-${appearance.theme} font-${appearance.font} shape-${appearance.shape}${appearance.featured ? " is-featured" : ""}`;
    preview.style.setProperty("--topic-accent", appearance.accent);
    const icon = preview.querySelector("[data-topic-preview-icon]");
    const title = preview.querySelector("[data-topic-preview-title]");
    if (icon) { icon.textContent = topicIconMap[appearance.icon]; icon.hidden = appearance.icon === "none"; }
    const titleInput = forumForm.querySelector('input[name="title"]');
    if (title) title.textContent = String(titleInput?.value || "").trim() || "Votre titre apparaîtra ici";
}

forumForm?.querySelector("[data-topic-appearance]")?.addEventListener("input", updateTopicAppearancePreview);
const forumTitleInput = forumForm?.querySelector('input[name="title"]');
forumTitleInput?.addEventListener("input", () => {
    const previewTitle = forumForm.querySelector("[data-topic-preview-title]");
    if (previewTitle) previewTitle.textContent = forumTitleInput.value || "Votre titre apparaîtra ici";
});
updateTopicAppearancePreview();

let editingTopicId = "";
const topicAppearanceDialog = forumForm ? document.createElement("dialog") : null;
if (topicAppearanceDialog) {
    topicAppearanceDialog.className = "shared-login-dialog topic-appearance-dialog";
    topicAppearanceDialog.innerHTML = `<form class="shared-login-panel" data-topic-appearance-edit-form><div class="shared-login-heading"><div><span class="shared-login-eyebrow">Personnalisation</span><h2>Modifier l’apparence</h2></div><button class="shared-login-close" type="button" data-close-topic-appearance aria-label="Fermer">&times;</button></div><div class="topic-appearance-grid"><label><span>Icône</span><select name="icon"><option value="idea">💡 Idée</option><option value="debate">💬 Débat</option><option value="alert">⚡ Urgent</option><option value="planet">🌍 Société</option><option value="heart">♥ Solidarité</option><option value="culture">✦ Culture</option><option value="tech">⌘ Numérique</option><option value="none">Sans icône</option></select></label><label><span>Couleur</span><input type="color" name="accent"></label><label><span>Ambiance</span><select name="theme"><option value="aurora">Aurore</option><option value="midnight">Nuit profonde</option><option value="light">Clair élégant</option><option value="minimal">Minimal</option></select></label><label><span>Police</span><select name="font"><option value="modern">Moderne</option><option value="editorial">Éditoriale</option><option value="rounded">Arrondie</option><option value="mono">Technique</option></select></label><label><span>Forme</span><select name="shape"><option value="soft">Angles doux</option><option value="round">Très arrondie</option><option value="sharp">Graphique</option></select></label><label class="topic-feature-toggle"><input type="checkbox" name="featured" value="true"><span><strong>En-tête spectaculaire</strong><small>Mettre le titre en avant</small></span></label></div><button class="button primary" type="submit">Enregistrer l’apparence</button></form>`;
    document.body.append(topicAppearanceDialog);
    topicAppearanceDialog.querySelector("[data-close-topic-appearance]")?.addEventListener("click", () => topicAppearanceDialog.close());
    topicAppearanceDialog.addEventListener("click", (event) => { if (event.target === topicAppearanceDialog) topicAppearanceDialog.close(); });
    topicAppearanceDialog.querySelector("form")?.addEventListener("submit", (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const topics = readCollection(FORUM_STORAGE_KEY);
        const topic = topics.find((item) => item.id === editingTopicId);
        if (!topic) return;
        topic.appearance = normalizeTopicAppearance({ icon: data.get("icon"), accent: data.get("accent"), theme: data.get("theme"), font: data.get("font"), shape: data.get("shape"), featured: data.get("featured") });
        writeCollection(FORUM_STORAGE_KEY, topics);
        topicAppearanceDialog.close();
        renderForum();
    });
}

function openTopicAppearanceEditor(topic) {
    if (!topicAppearanceDialog) return;
    editingTopicId = topic.id;
    const form = topicAppearanceDialog.querySelector("form");
    const appearance = normalizeTopicAppearance(topic.appearance || {});
    form.elements.icon.value = appearance.icon;
    form.elements.accent.value = appearance.accent;
    form.elements.theme.value = appearance.theme;
    form.elements.font.value = appearance.font;
    form.elements.shape.value = appearance.shape;
    form.elements.featured.checked = appearance.featured;
    topicAppearanceDialog.showModal();
}

function sanitizeForumHtml(value = "") {
    const template = document.createElement("template");
    template.innerHTML = String(value || "");
    const allowedTags = new Set(["P", "BR", "STRONG", "B", "EM", "I", "U", "S", "UL", "OL", "LI", "BLOCKQUOTE", "PRE", "CODE", "H2", "H3", "A", "SPAN", "DIV", "FONT", "FIGURE", "IMG", "VIDEO"]);
    [...template.content.querySelectorAll("*")].forEach((element) => {
        if (!allowedTags.has(element.tagName)) {
            element.replaceWith(...element.childNodes);
            return;
        }
        const href = element.tagName === "A" ? element.getAttribute("href") : "";
        const color = element.tagName === "FONT" ? element.getAttribute("color") : "";
        const style = element.getAttribute("style") || "";
        const className = element.getAttribute("class") || "";
        const mediaSource = ["IMG", "VIDEO"].includes(element.tagName) ? element.getAttribute("src") : "";
        const alternativeText = element.tagName === "IMG" ? element.getAttribute("alt") : "";
        const downloadName = element.tagName === "A" ? element.getAttribute("download") : "";
        [...element.attributes].forEach((attribute) => element.removeAttribute(attribute.name));
        if (element.tagName === "A" && href) {
            try {
                const url = new URL(href, window.location.origin);
                if (["http:", "https:"].includes(url.protocol)) {
                    element.setAttribute("href", url.toString());
                    element.setAttribute("target", "_blank");
                    element.setAttribute("rel", "noopener noreferrer");
                }
            } catch { /* Ignore malformed links. */ }
            if (/^data:application\/octet-stream;base64,[a-z0-9+/=]+$/i.test(href)) {
                element.setAttribute("href", href);
                element.setAttribute("download", String(downloadName || "piece-jointe").replace(/[\r\n"\\/]/g, "_").slice(0, 180));
            }
            if (/^blob:/i.test(href)) {
                element.setAttribute("href", href);
                element.setAttribute("download", String(downloadName || "piece-jointe").replace(/[\r\n"\\/]/g, "_").slice(0, 180));
            }
        }
        if (["IMG", "VIDEO"].includes(element.tagName) && mediaSource) {
            try {
                const url = new URL(mediaSource, window.location.origin);
                const safeInlineData = /^(?:data:image\/(?:png|jpeg|webp|gif|avif)|data:video\/(?:mp4|webm|ogg));base64,[a-z0-9+/=]+$/i.test(mediaSource);
                if (url.origin === window.location.origin && url.pathname.startsWith("/uploads/forum/")) element.setAttribute("src", url.pathname);
                else if (safeInlineData || /^blob:/i.test(mediaSource)) element.setAttribute("src", mediaSource);
                if (element.tagName === "IMG") element.setAttribute("alt", String(alternativeText || "Média du sujet").slice(0, 180));
                if (element.tagName === "VIDEO") { element.setAttribute("controls", ""); element.setAttribute("preload", "metadata"); }
            } catch { /* Ignore invalid media URLs. */ }
        }
        const safeColor = color && /^#[0-9a-f]{6}$/i.test(color) ? color : style.match(/color:\s*(#[0-9a-f]{6})/i)?.[1];
        const alignment = style.match(/text-align:\s*(left|center|right)/i)?.[1];
        const listStyle = style.match(/list-style-type:\s*(disc|circle|square|decimal|decimal-leading-zero|lower-alpha|upper-alpha|lower-roman|upper-roman|none)/i)?.[1];
        const width = style.match(/(?:^|;)\s*width:\s*(\d{1,3})%/i)?.[1];
        const height = style.match(/(?:^|;)\s*height:\s*(\d{2,3})px/i)?.[1];
        const radius = style.match(/border-radius:\s*(\d{1,2})px/i)?.[1];
        const borderWidth = style.match(/border(?:-width)?:\s*(\d{1,2})px/i)?.[1];
        const borderColor = style.match(/border(?:-color|:[^;]*?)\s*(#[0-9a-f]{6})/i)?.[1];
        const objectPosition = style.match(/object-position:\s*(\d{1,3})%\s+(\d{1,3})%/i);
        const floatValue = style.match(/float:\s*(left|right|none)/i)?.[1];
        const marginLeft = style.match(/margin-left:\s*(auto|0(?:px)?)/i)?.[1];
        const marginRight = style.match(/margin-right:\s*(auto|0(?:px)?)/i)?.[1];
        const mediaStyles = [width ? `width:${Math.min(100, Number(width))}%` : "", height ? `height:${Math.min(700, Number(height))}px` : "", radius ? `border-radius:${Math.min(80, Number(radius))}px` : "", borderWidth ? `border-width:${Math.min(12, Number(borderWidth))}px` : "", borderColor ? `border-color:${borderColor}` : "", borderWidth ? "border-style:solid" : "", objectPosition ? `object-fit:cover;object-position:${Math.min(100, Number(objectPosition[1]))}% ${Math.min(100, Number(objectPosition[2]))}%` : "", floatValue ? `float:${floatValue}` : "", marginLeft ? `margin-left:${marginLeft}` : "", marginRight ? `margin-right:${marginRight}` : ""].filter(Boolean);
        const safeStyles = [safeColor ? `color:${safeColor}` : "", alignment ? `text-align:${alignment}` : "", listStyle ? `list-style-type:${listStyle}` : "", ...mediaStyles].filter(Boolean).join(";");
        if (safeStyles) element.setAttribute("style", safeStyles);
        if (["UL", "OL"].includes(element.tagName) && className.split(/\s+/).includes("forum-task-list")) element.classList.add("forum-task-list");
        if (element.tagName === "FIGURE" && className.split(/\s+/).includes("forum-media")) element.classList.add("forum-media");
        if (element.tagName === "A" && className.split(/\s+/).includes("forum-attachment")) element.classList.add("forum-attachment");
    });
    return template.innerHTML;
}

function syncRichEditorValue() {
    if (!richEditor || !richEditorValue) return;
    const text = richEditor.textContent.trim().slice(0, 5000);
    if (richEditor.textContent.length > 5000) richEditor.textContent = text;
    richEditorValue.value = sanitizeForumHtml(richEditor.innerHTML);
    if (richEditorCount) richEditorCount.textContent = `${text.length} / 5000`;
}

if (forumForm) forumForm.noValidate = true;
richEditor?.addEventListener("input", syncRichEditorValue);

const listToolbarButtons = [...document.querySelectorAll('[data-editor-command="insertUnorderedList"], [data-editor-command="insertOrderedList"]')];
if (listToolbarButtons.length) {
    const listMenu = document.createElement("select");
    listMenu.dataset.editorList = "";
    listMenu.setAttribute("aria-label", "Choisir un style de liste");
    listMenu.innerHTML = `
        <option value="">Listes ▾</option>
        <optgroup label="Listes à puces">
            <option value="ul:disc">● Puces rondes</option>
            <option value="ul:circle">○ Cercles</option>
            <option value="ul:square">■ Carrés</option>
            <option value="ul:task">☐ Liste de tâches</option>
            <option value="ul:none">Sans symbole</option>
        </optgroup>
        <optgroup label="Listes numérotées">
            <option value="ol:decimal">1. Nombres</option>
            <option value="ol:decimal-leading-zero">01. Nombres à deux chiffres</option>
            <option value="ol:lower-alpha">a. Lettres minuscules</option>
            <option value="ol:upper-alpha">A. Lettres majuscules</option>
            <option value="ol:lower-roman">i. Chiffres romains</option>
            <option value="ol:upper-roman">I. Chiffres romains majuscules</option>
        </optgroup>`;
    listToolbarButtons[0].before(listMenu);
    listToolbarButtons.forEach((button) => button.remove());

    listMenu.addEventListener("change", () => {
        if (!listMenu.value || !richEditor) return;
        const [kind, style] = listMenu.value.split(":");
        richEditor.focus();
        document.execCommand(kind === "ol" ? "insertOrderedList" : "insertUnorderedList", false);
        const selectionNode = window.getSelection()?.anchorNode;
        const selectedElement = selectionNode?.nodeType === Node.ELEMENT_NODE ? selectionNode : selectionNode?.parentElement;
        const list = selectedElement?.closest("ul, ol") || richEditor.querySelector(`${kind}:last-of-type`);
        if (list) {
            list.classList.toggle("forum-task-list", style === "task");
            list.style.listStyleType = style === "task" ? "none" : style;
        }
        syncRichEditorValue();
        listMenu.value = "";
    });
}

document.querySelectorAll("[data-editor-command]").forEach((button) => {
    button.addEventListener("click", () => {
        richEditor?.focus();
        document.execCommand(button.dataset.editorCommand, false);
        syncRichEditorValue();
    });
});
document.querySelector("[data-editor-block]")?.addEventListener("change", (event) => {
    richEditor?.focus();
    document.execCommand("formatBlock", false, event.target.value);
    syncRichEditorValue();
});
document.querySelector("[data-editor-blockquote]")?.addEventListener("click", () => {
    richEditor?.focus(); document.execCommand("formatBlock", false, "blockquote"); syncRichEditorValue();
});
document.querySelector("[data-editor-code]")?.addEventListener("click", () => {
    richEditor?.focus(); document.execCommand("formatBlock", false, "pre"); syncRichEditorValue();
});
document.querySelector("[data-editor-color]")?.addEventListener("input", (event) => {
    richEditor?.focus(); document.execCommand("foreColor", false, event.target.value); syncRichEditorValue();
});
document.querySelector("[data-editor-link]")?.addEventListener("click", () => {
    const href = window.prompt("Adresse du lien (https://…)", "https://");
    if (!href) return;
    richEditor?.focus(); document.execCommand("createLink", false, href); syncRichEditorValue();
});
document.querySelector("[data-editor-clear]")?.addEventListener("click", () => {
    richEditor?.focus(); document.execCommand("removeFormat", false); syncRichEditorValue();
});

function renderForum() {
    if (!forumList) return;
    const topics = readCollection(FORUM_STORAGE_KEY);
    const session = readSharedSession();
    const canModerate = isSharedSuperAdmin(session);
    forumList.replaceChildren();
    if (!topics.length) {
        const empty = document.createElement("p");
        empty.className = "empty-community-state";
        empty.textContent = "Aucun sujet ouvert. Lance la première conversation.";
        forumList.append(empty);
        return;
    }
    topics.slice().reverse().forEach((topic) => {
        const article = document.createElement("article");
        article.id = `topic-${topic.id}`;
        article.dataset.topicId = topic.id;
        article.tabIndex = -1;
        const appearance = normalizeTopicAppearance(topic.appearance || {});
        article.className = `forum-topic theme-${appearance.theme} font-${appearance.font} shape-${appearance.shape}${appearance.featured ? " is-featured" : ""}`;
        article.style.setProperty("--topic-accent", appearance.accent);
        const heading = document.createElement("div");
        heading.className = "forum-topic-heading";
        const copy = document.createElement("div");
        const title = document.createElement("h2");
        title.textContent = topic.title;
        const meta = document.createElement("small");
        meta.append(createPublicBadgeButton(topic.author), document.createTextNode(` · ${formatCommunityDate(topic.createdAt)}`));
        if (appearance.icon !== "none") {
            const topicIcon = document.createElement("span");
            topicIcon.className = "forum-topic-icon";
            topicIcon.setAttribute("aria-hidden", "true");
            topicIcon.textContent = topicIconMap[appearance.icon];
            copy.append(topicIcon);
        }
        copy.append(title, meta);
        heading.append(copy);
        const ownsTopic = Boolean(session?.loggedIn && normalizeIdentity(topic.author) === normalizeIdentity(session.username));
        if (ownsTopic || canModerate) {
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "moderation-button";
            remove.textContent = ownsTopic ? "Supprimer mon sujet" : "Supprimer · modération";
            remove.addEventListener("click", () => {
                const warning = ownsTopic ? `Supprimer définitivement votre sujet « ${topic.title} » ?` : `Supprimer « ${topic.title} » pour modération ?`;
                if (!window.confirm(warning)) return;
                writeCollection(FORUM_STORAGE_KEY, topics.filter((item) => item.id !== topic.id));
                renderForum();
            });
            heading.append(remove);
        }
        const message = document.createElement("div");
        message.className = "forum-rich-content";
        if (topic.messageHtml) message.innerHTML = sanitizeForumHtml(topic.messageHtml);
        else message.textContent = topic.message;
        const topicActions = document.createElement("div");
        topicActions.className = "topic-actions";
        const likeButton = document.createElement("button");
        likeButton.type = "button";
        likeButton.className = "like-button";
        const voterId = getLikeVoterId();
        const likes = Array.isArray(topic.likes) ? topic.likes : [];
        likeButton.classList.toggle("is-liked", likes.includes(voterId));
        likeButton.textContent = `♥ ${likes.length}`;
        likeButton.setAttribute("aria-label", `${likes.length} like${likes.length > 1 ? "s" : ""} pour ce sujet`);
        likeButton.addEventListener("click", () => {
            const source = readCollection(FORUM_STORAGE_KEY);
            const target = source.find((item) => item.id === topic.id);
            if (!target) return;
            const targetLikes = Array.isArray(target.likes) ? target.likes : [];
            target.likes = targetLikes.includes(voterId) ? targetLikes.filter((id) => id !== voterId) : [...targetLikes, voterId];
            writeCollection(FORUM_STORAGE_KEY, source);
            renderForum();
            renderFeaturedStack();
        });
        const credit = createPublicBadgeButton(topic.author, "Idée de ");
        topicActions.append(likeButton, credit);
        if (ownsTopic || canModerate) {
            const customizeButton = document.createElement("button");
            customizeButton.type = "button";
            customizeButton.className = "topic-customize-button";
            customizeButton.textContent = "Personnaliser";
            customizeButton.addEventListener("click", () => openTopicAppearanceEditor(topic));
            topicActions.append(customizeButton);
        }
        const replies = document.createElement("div");
        replies.className = "forum-replies";
        (topic.replies || []).forEach((reply, replyIndex) => {
            const replyNode = document.createElement("div");
            replyNode.className = "forum-reply-entry";
            const replyText = document.createElement("p");
            replyText.append(createPublicBadgeButton(reply.author, ""), document.createTextNode(` : ${reply.message}`));
            replyNode.append(replyText);
            const ownsReply = Boolean(session?.loggedIn && normalizeIdentity(reply.author) === normalizeIdentity(session.username));
            if (ownsReply || canModerate) {
                const deleteReply = document.createElement("button");
                deleteReply.type = "button";
                deleteReply.className = "reply-delete-button";
                deleteReply.textContent = ownsReply ? "Supprimer ma réponse" : "Supprimer · modération";
                deleteReply.addEventListener("click", () => {
                    if (!window.confirm("Supprimer définitivement cette réponse ?")) return;
                    const source = readCollection(FORUM_STORAGE_KEY);
                    const target = source.find((item) => item.id === topic.id);
                    if (!target) return;
                    target.replies = (target.replies || []).filter((_, index) => index !== replyIndex);
                    writeCollection(FORUM_STORAGE_KEY, source);
                    renderForum();
                });
                replyNode.append(deleteReply);
            }
            replies.append(replyNode);
        });
        const replyForm = document.createElement("form");
        replyForm.className = "reply-form";
        replyForm.innerHTML = '<input name="reply" maxlength="600" required placeholder="Ajouter une réponse"><button class="button secondary" type="submit">Répondre</button>';
        replyForm.addEventListener("submit", (event) => {
            event.preventDefault();
            const activeSession = requireSharedSession();
            if (!activeSession) return;
            const reply = String(new FormData(replyForm).get("reply") || "").trim();
            const source = readCollection(FORUM_STORAGE_KEY);
            const target = source.find((item) => item.id === topic.id);
            if (!target || !reply) return;
            target.replies = [...(target.replies || []), { author: activeSession.username, message: reply, createdAt: new Date().toISOString() }];
            writeCollection(FORUM_STORAGE_KEY, source);
            renderForum();
        });
        article.append(heading, message, topicActions, replies, replyForm);
        forumList.append(article);
    });

    if (!requestedForumTopicHandled) {
        const requestedTopicId = new URLSearchParams(window.location.search).get("topic");
        if (requestedTopicId) {
            requestedForumTopicHandled = true;
            const requestedTopic = [...forumList.querySelectorAll("[data-topic-id]")].find((item) => item.dataset.topicId === requestedTopicId);
            if (requestedTopic) {
                requestedTopic.classList.add("is-deep-linked");
                window.requestAnimationFrame(() => {
                    requestedTopic.scrollIntoView({ behavior: "smooth", block: "center" });
                    requestedTopic.focus({ preventScroll: true });
                });
                window.setTimeout(() => requestedTopic.classList.remove("is-deep-linked"), 4200);
            }
        }
    }
}

forumForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const session = requireSharedSession();
    if (!session) return;
    const data = new FormData(forumForm);
    const plainMessage = richEditor?.textContent.trim() || String(data.get("message") || "").trim();
    if (!String(data.get("title") || "").trim() || !plainMessage) {
        if (forumStatus) forumStatus.textContent = "Ajoute un titre et un message avant de publier.";
        return;
    }
    const topics = readCollection(FORUM_STORAGE_KEY);
    const appearance = normalizeTopicAppearance({ icon: data.get("topicIcon"), accent: data.get("topicAccent"), theme: data.get("topicTheme"), font: data.get("topicFont"), shape: data.get("topicShape"), featured: data.get("topicFeatured") });
    topics.push({ id: createCommunityId(), title: String(data.get("title") || "").trim(), message: plainMessage, messageHtml: sanitizeForumHtml(richEditor?.innerHTML || ""), appearance, author: session.username, createdAt: new Date().toISOString(), replies: [], likes: [] });
    writeCollection(FORUM_STORAGE_KEY, topics);
    forumForm.reset();
    if (richEditor) richEditor.innerHTML = "";
    if (forumForm.elements.topicAccent) forumForm.elements.topicAccent.value = "#33e6fa";
    updateTopicAppearancePreview();
    syncRichEditorValue();
    if (forumStatus) forumStatus.textContent = "Sujet publié.";
    renderForum();
});
renderForum();

const featuredStack = document.querySelector("[data-featured-stack]");
const featuredCount = document.querySelector("[data-featured-count]");
const featuredTrigger = document.querySelector("[data-featured-trigger]");

async function renderFeaturedStack() {
    if (!featuredStack) return;
    const topicIdeas = readCollection(FORUM_STORAGE_KEY).map((topic) => ({
        type: "Sujet",
        title: topic.title,
        text: topic.message,
        author: topic.author,
        likes: Array.isArray(topic.likes) ? topic.likes.length : 0,
        createdAt: topic.createdAt,
    }));
    let chatIdeas = [];
    try {
        const payload = await requestStripeJson("/api/99/chat/featured");
        chatIdeas = payload.featured.map((item) => ({ type: `Chat · ${item.groupName}`, title: item.text.slice(0, 80), text: item.text, author: item.author, likes: item.likes, createdAt: item.createdAt }));
    } catch {
        // The forum spotlight remains available if the live chat server is offline.
    }
    const ideas = [...topicIdeas, ...chatIdeas].filter((idea) => idea.likes > 0).sort((a, b) => b.likes - a.likes || new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 20);
    featuredStack.replaceChildren();
    if (featuredCount) featuredCount.textContent = `${ideas.length} idée${ideas.length > 1 ? "s" : ""}`;
    if (!ideas.length) {
        const empty = document.createElement("p");
        empty.className = "empty-community-state";
        empty.textContent = "La pile se remplira dès qu’une contribution recevra un like.";
        featuredStack.append(empty);
        return;
    }
    ideas.forEach((idea, index) => {
        const article = document.createElement("article");
        article.className = "featured-idea-card";
        article.style.setProperty("--stack-index", String(Math.min(index, 5)));
        const top = document.createElement("div");
        const type = document.createElement("span");
        type.textContent = idea.type;
        const likes = document.createElement("strong");
        likes.textContent = `♥ ${idea.likes}`;
        top.append(type, likes);
        const title = document.createElement("h3");
        title.textContent = idea.title;
        const text = document.createElement("p");
        text.textContent = idea.text;
        const credit = document.createElement("small");
        credit.textContent = `Idée proposée par ${idea.author}`;
        article.append(top, title, text, credit);
        featuredStack.append(article);
    });
}

featuredTrigger?.addEventListener("click", () => {
    const expanded = featuredTrigger.getAttribute("aria-expanded") !== "true";
    featuredTrigger.setAttribute("aria-expanded", String(expanded));
    if (featuredStack) featuredStack.hidden = !expanded;
});
renderFeaturedStack();

const profileForm = document.querySelector("[data-profile-form]");
const profileSignedOut = document.querySelector("[data-profile-signed-out]");
let profileBadgeDraftImage = "";
const profileAvatarEditor = document.querySelector("[data-profile-avatar]");

if (profileAvatarEditor) {
    profileAvatarEditor.setAttribute("role", "button");
    profileAvatarEditor.setAttribute("tabindex", "0");
    profileAvatarEditor.setAttribute("title", "Cliquer pour modifier l’image du badge");
    profileAvatarEditor.setAttribute("aria-label", "Modifier l’image de mon badge");
    const openBadgeImagePicker = () => profileForm?.elements.badgeImage?.click();
    profileAvatarEditor.addEventListener("click", openBadgeImagePicker);
    profileAvatarEditor.addEventListener("keydown", (event) => {
        if (["Enter", " "].includes(event.key)) { event.preventDefault(); openBadgeImagePicker(); }
    });
}

if (profileForm && !profileForm.elements.authorTitle) {
    const biographyField = profileForm.elements.bio?.closest("label");
    biographyField?.insertAdjacentHTML("afterend", `
        <fieldset class="profile-author-title">
            <legend>Comment souhaitez-vous être crédité·e ?</legend>
            <p>Ce choix sera utilisé automatiquement pour vos histoires.</p>
            <div class="profile-author-title-options">
                <label><input type="radio" name="authorTitle" value="auteur" required><span><b aria-hidden="true">A</b><strong>Auteur</strong><small>Crédité comme auteur</small></span></label>
                <label><input type="radio" name="authorTitle" value="autrice"><span><b aria-hidden="true">A</b><strong>Autrice</strong><small>Créditée comme autrice</small></span></label>
            </div>
        </fieldset>`);
}

function applyProfileBadgePreview(session) {
    const avatar = document.querySelector("[data-profile-avatar]");
    if (!avatar) return;
    const badge = session?.badge && typeof session.badge === "object" ? session.badge : {};
    const badgeImage = safeCssImage(profileBadgeDraftImage || badge.image || session?.avatar || session?.picture || session?.photoURL);
    avatar.textContent = badgeImage ? "" : (session?.username || "?").charAt(0).toUpperCase();
    avatar.style.backgroundImage = badgeImage || "none";
    avatar.style.backgroundColor = badge.background || "#39ff88";
    avatar.style.borderColor = badge.border || "#9dff5f";
    avatar.style.boxShadow = `0 0 28px ${badge.glow || "#9dff5f"}`;
    avatar.style.borderRadius = badge.shape === "square" ? "14px" : badge.shape === "hexagon" ? "28%" : "50%";
    avatar.classList.toggle("has-image", Boolean(badgeImage));
}

function renderProfileWorkspace() {
    if (!profileForm) return;
    const session = readSharedSession();
    const connected = Boolean(session?.loggedIn);
    profileForm.hidden = !connected;
    if (profileSignedOut) profileSignedOut.hidden = connected;
    if (!connected) return;
    profileForm.elements.username.value = session.username || "";
    profileForm.elements.email.value = session.email || "";
    profileForm.elements.bio.value = session.bio || "";
    const authorTitle = session.authorTitle === "autrice" ? "autrice" : "auteur";
    if (profileForm.elements.authorTitle) profileForm.elements.authorTitle.value = authorTitle;
    const badge = session.badge && typeof session.badge === "object" ? session.badge : {};
    profileBadgeDraftImage = badge.image || "";
    profileForm.elements.badgeShape.value = badge.shape || "round";
    profileForm.elements.badgeBackground.value = badge.background || "#39ff88";
    profileForm.elements.badgeBorder.value = badge.border || "#9dff5f";
    profileForm.elements.badgeGlow.value = badge.glow || badge.border || "#9dff5f";
    const role = document.querySelector("[data-profile-role]");
    if (role) role.textContent = session.role === "super_admin" ? "Super administrateur" : session.role === "admin" ? "Administrateur" : session.role === "author" ? "Auteur" : "Membre";
    applyProfileBadgePreview(session);
}

document.querySelector("[data-profile-login]")?.addEventListener("click", () => requireSharedSession());
profileForm?.elements.badgeImage?.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    const status = document.querySelector("[data-profile-status]");
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
        if (status) status.textContent = "Choisis une image PNG, JPEG, WebP ou GIF de moins de 5 Mo.";
        event.target.value = "";
        return;
    }
    const reader = new FileReader();
    reader.addEventListener("load", () => {
        profileBadgeDraftImage = String(reader.result || "");
        const session = readSharedSession();
        applyProfileBadgePreview({ ...session, badge: { ...(session?.badge || {}), image: profileBadgeDraftImage } });
        if (status) status.textContent = "Nouvelle image prête. Enregistre le profil pour la conserver.";
    });
    reader.readAsDataURL(file);
});
document.querySelector("[data-remove-badge-image]")?.addEventListener("click", () => {
    profileBadgeDraftImage = "";
    if (profileForm?.elements.badgeImage) profileForm.elements.badgeImage.value = "";
    const session = readSharedSession();
    applyProfileBadgePreview({ ...session, badge: { ...(session?.badge || {}), image: "" }, avatar: "" });
});
profileForm?.querySelectorAll('input[type="color"], select[name="badgeShape"]').forEach((control) => {
    control.addEventListener("input", () => {
        const session = readSharedSession();
        applyProfileBadgePreview({
            ...session,
            badge: {
                ...(session?.badge || {}),
                image: profileBadgeDraftImage,
                shape: profileForm.elements.badgeShape.value,
                background: profileForm.elements.badgeBackground.value,
                border: profileForm.elements.badgeBorder.value,
                glow: profileForm.elements.badgeGlow.value,
            },
        });
    });
});
profileForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const session = readSharedSession();
    if (!session?.loggedIn) return;
    const data = new FormData(profileForm);
    const nextBadge = {
        ...(session.badge || {}),
        image: profileBadgeDraftImage,
        shape: String(data.get("badgeShape") || "round"),
        background: String(data.get("badgeBackground") || "#39ff88"),
        border: String(data.get("badgeBorder") || "#9dff5f"),
        glow: String(data.get("badgeGlow") || "#9dff5f"),
    };
    const authorTitle = data.get("authorTitle") === "autrice" ? "autrice" : "auteur";
    const nextSession = { ...session, username: String(data.get("username") || "").trim(), bio: String(data.get("bio") || "").trim(), authorTitle, badge: nextBadge };
    writeSharedSession(nextSession);
    const accounts = readSharedAccounts();
    const index = accounts.findIndex((account) => normalizeIdentity(account.email) === normalizeIdentity(session.email));
    if (index >= 0) {
        accounts[index] = { ...accounts[index], username: nextSession.username, bio: nextSession.bio, authorTitle, badge: nextBadge };
        localStorage.setItem(SHARED_ACCOUNTS_KEY, JSON.stringify(accounts));
        try {
            const database = JSON.parse(localStorage.getItem(SHARED_DATABASE_KEY) || "{}") || {};
            database.accounts = accounts;
            database.session = nextSession;
            localStorage.setItem(SHARED_DATABASE_KEY, JSON.stringify(database));
        } catch {
            // The direct session and account stores remain available.
        }
    }
    const status = document.querySelector("[data-profile-status]");
    if (status) status.textContent = "Profil enregistré sur Bouddha & Co et 99%.";
    renderSharedUser();
    renderProfileWorkspace();
});
renderProfileWorkspace();

const chatGroupList = document.querySelector("[data-chat-groups]");
const chatMessageList = document.querySelector("[data-chat-messages]");
const chatForm = document.querySelector("[data-chat-form]");
const chatStatus = document.querySelector("[data-chat-status]");
const chatConnection = document.querySelector("[data-chat-connection]");
const groupDialog = document.querySelector("[data-group-dialog]");
const groupForm = document.querySelector("[data-group-form]");
let activeChatGroup = "";
let chatEventSource = null;
let knownChatMessageIds = new Set();

function appendChatMessage(message) {
    if (!chatMessageList || knownChatMessageIds.has(message.id)) return;
    knownChatMessageIds.add(message.id);
    const article = document.createElement("article");
    const session = readSharedSession();
    article.className = normalizeIdentity(message.author) === normalizeIdentity(session?.username) ? "chat-message is-mine" : "chat-message";
    article.dataset.messageId = message.id;
    const meta = document.createElement("div");
    const author = createPublicBadgeButton(message.author);
    const time = document.createElement("time");
    time.dateTime = message.createdAt;
    time.textContent = formatCommunityDate(message.createdAt);
    meta.append(author, time);
    const text = document.createElement("p");
    text.textContent = message.text;
    const actions = document.createElement("div");
    actions.className = "chat-message-actions";
    const likeButton = document.createElement("button");
    likeButton.type = "button";
    likeButton.className = "like-button chat-like-button";
    const voterId = getLikeVoterId();
    const likes = Array.isArray(message.likes) ? message.likes : [];
    likeButton.classList.toggle("is-liked", likes.includes(voterId));
    likeButton.textContent = `♥ ${likes.length}`;
    likeButton.addEventListener("click", async () => {
        try {
            await requestStripeJson(`/api/99/chat/groups/${encodeURIComponent(message.groupId)}/messages/${encodeURIComponent(message.id)}/like`, { method: "POST", body: JSON.stringify({ voterId }) });
        } catch (error) {
            if (chatStatus) chatStatus.textContent = error.message;
        }
    });
    const credit = createPublicBadgeButton(message.author, "Par ");
    actions.append(likeButton, credit);
    const ownsMessage = Boolean(session?.loggedIn && normalizeIdentity(message.author) === normalizeIdentity(session.username));
    const isSuperAdmin = isSharedSuperAdmin(session);
    if (ownsMessage || isSuperAdmin) {
        const deleteMessage = document.createElement("button");
        deleteMessage.type = "button";
        deleteMessage.className = "chat-delete-button";
        deleteMessage.textContent = ownsMessage ? "Supprimer mon message" : "Supprimer · modération";
        deleteMessage.addEventListener("click", async () => {
            if (!window.confirm("Supprimer définitivement ce message ?")) return;
            try {
                await requestStripeJson(`/api/99/chat/groups/${encodeURIComponent(message.groupId)}/messages/${encodeURIComponent(message.id)}`, { method: "DELETE", body: JSON.stringify({ requester: session.username, isSuperAdmin }) });
            } catch (error) { if (chatStatus) chatStatus.textContent = error.message; }
        });
        actions.append(deleteMessage);
    }
    article.append(meta, text, actions);
    chatMessageList.append(article);
    chatMessageList.scrollTop = chatMessageList.scrollHeight;
}

async function openChatGroup(group) {
    activeChatGroup = group.id;
    knownChatMessageIds = new Set();
    if (chatMessageList) chatMessageList.replaceChildren();
    document.querySelector("[data-chat-room-title]").textContent = group.name;
    document.querySelector("[data-chat-room-description]").textContent = group.description;
    chatGroupList?.querySelectorAll("button").forEach((button) => button.classList.toggle("is-active", button.dataset.groupId === group.id));
    chatEventSource?.close();
    if (chatConnection) chatConnection.textContent = "Connexion…";

    try {
        const payload = await requestStripeJson(`/api/99/chat/groups/${encodeURIComponent(group.id)}/messages`);
        payload.messages.forEach(appendChatMessage);
    } catch (error) {
        if (chatStatus) chatStatus.textContent = error.message;
    }

    chatEventSource = new EventSource(`/api/99/chat/groups/${encodeURIComponent(group.id)}/stream`);
    chatEventSource.addEventListener("connected", () => {
        if (chatConnection) chatConnection.textContent = "En direct";
    });
    chatEventSource.addEventListener("message", (event) => {
        try { appendChatMessage(JSON.parse(event.data)); } catch { /* Ignore invalid stream data. */ }
    });
    chatEventSource.addEventListener("reaction", (event) => {
        try {
            const reaction = JSON.parse(event.data);
            const button = chatMessageList?.querySelector(`[data-message-id="${CSS.escape(reaction.messageId)}"] .like-button`);
            if (!button) return;
            button.textContent = `♥ ${reaction.likes}`;
            if (reaction.voterId === getLikeVoterId()) button.classList.toggle("is-liked", reaction.liked);
        } catch { /* Ignore invalid reaction data. */ }
    });
    chatEventSource.addEventListener("deletion", (event) => {
        try {
            const deletion = JSON.parse(event.data);
            chatMessageList?.querySelector(`[data-message-id="${CSS.escape(deletion.messageId)}"]`)?.remove();
            knownChatMessageIds.delete(deletion.messageId);
        } catch { /* Ignore invalid deletion events. */ }
    });
    chatEventSource.onerror = () => {
        if (chatConnection) chatConnection.textContent = "Reconnexion…";
    };
}

async function loadChatGroups(preferredGroupId = "") {
    if (!chatGroupList) return;
    try {
        const payload = await requestStripeJson("/api/99/chat/groups");
        chatGroupList.replaceChildren();
        payload.groups.forEach((group) => {
            const button = document.createElement("button");
            button.type = "button";
            button.dataset.groupId = group.id;
            const title = document.createElement("strong");
            title.textContent = group.name;
            const description = document.createElement("span");
            description.textContent = group.description;
            button.append(title, description);
            button.addEventListener("click", () => openChatGroup(group));
            chatGroupList.append(button);
        });
        const selected = payload.groups.find((group) => group.id === preferredGroupId) || payload.groups[0];
        if (selected) openChatGroup(selected);
    } catch (error) {
        chatGroupList.textContent = error.message;
    }
}

chatForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const session = requireSharedSession();
    if (!session || !activeChatGroup) return;
    const message = String(new FormData(chatForm).get("message") || "").trim();
    if (!message) return;
    try {
        await requestStripeJson(`/api/99/chat/groups/${encodeURIComponent(activeChatGroup)}/messages`, {
            method: "POST",
            body: JSON.stringify({ author: session.username, message }),
        });
        chatForm.reset();
        if (chatStatus) chatStatus.textContent = "";
    } catch (error) {
        if (chatStatus) chatStatus.textContent = error.message;
    }
});

document.querySelector("[data-open-group-dialog]")?.addEventListener("click", () => {
    if (!requireSharedSession()) return;
    groupDialog?.showModal();
});
document.querySelector("[data-close-group-dialog]")?.addEventListener("click", () => groupDialog?.close());
groupDialog?.addEventListener("click", (event) => {
    if (event.target === groupDialog) groupDialog.close();
});
groupForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!requireSharedSession()) return;
    const data = new FormData(groupForm);
    try {
        const payload = await requestStripeJson("/api/99/chat/groups", { method: "POST", body: JSON.stringify({ name: data.get("name"), description: data.get("description") }) });
        groupForm.reset();
        groupDialog.close();
        await loadChatGroups(payload.group.id);
    } catch (error) {
        const status = document.querySelector("[data-group-status]");
        if (status) status.textContent = error.message;
    }
});
loadChatGroups();
window.addEventListener("pagehide", () => chatEventSource?.close());

const aiHub = document.querySelector("[data-ai-hub]");
if (aiHub) {
    const providerHost = document.querySelector("[data-ai-providers]");
    const workspace = document.querySelector("[data-ai-workspace]");
    const selectionLabel = document.querySelector("[data-ai-selection]");
    const conversation = document.querySelector("[data-ai-conversation]");
    const aiForm = document.querySelector("[data-ai-form]");
    const aiStatus = document.querySelector("[data-ai-status]");
    const aiSubmit = document.querySelector("[data-ai-submit]");
    let aiCatalog = [];
    let activeCapability = "all";
    let activeAi = null;
    const getAiHistoryKey = () => `bouddha-99-ai-history-v1:${normalizeIdentity(readSharedSession()?.email || readSharedSession()?.username || "visiteur")}`;

    const providerClass = { openai: "openai", anthropic: "anthropic", xai: "xai", google: "google" };
    const providerInitial = { openai: "◉", anthropic: "AI", xai: "𝕏", google: "✦" };
    const providerLogo = {
        openai: "assets/ai-logos/chatgpt.png",
        anthropic: "assets/ai-logos/claude.svg",
        xai: "assets/ai-logos/grok.webp",
        google: "assets/ai-logos/gemini.svg",
    };
    const capabilityLabels = { conversation: "Conversation", raisonnement: "Raisonnement", code: "Code", documents: "Documents", vision: "Vision", actualite: "Actualité", rapidite: "Rapide" };

    function readAiHistory() {
        try {
            const stored = JSON.parse(localStorage.getItem(getAiHistoryKey()) || "[]");
            return Array.isArray(stored) ? stored.slice(-40) : [];
        } catch { return []; }
    }

    function saveAiHistory() {
        if (!conversation) return;
        const messages = [...conversation.querySelectorAll(".ai-message[data-history-message]")].map((item) => ({
            role: item.classList.contains("user") ? "user" : "assistant",
            heading: item.querySelector("strong")?.textContent || "",
            text: item.querySelector("p")?.textContent || "",
        })).slice(-40);
        localStorage.setItem(getAiHistoryKey(), JSON.stringify(messages));
    }

    function appendAiMessage(role, text, heading, persist = true) {
        const article = document.createElement("article");
        article.className = `ai-message ${role}`;
        article.dataset.historyMessage = "";
        const strong = document.createElement("strong");
        strong.textContent = heading;
        const paragraph = document.createElement("p");
        paragraph.textContent = text;
        article.append(strong, paragraph);
        if (role === "assistant") {
            const copy = document.createElement("button");
            copy.type = "button";
            copy.className = "ai-copy-message";
            copy.textContent = "Copier";
            copy.setAttribute("aria-label", "Copier cette réponse");
            copy.addEventListener("click", async () => {
                try {
                    await navigator.clipboard.writeText(text);
                    copy.textContent = "Copié ✓";
                    window.setTimeout(() => { copy.textContent = "Copier"; }, 1800);
                } catch { copy.textContent = "Copie impossible"; }
            });
            article.append(copy);
        }
        conversation?.append(article);
        if (persist) saveAiHistory();
        article.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    function selectAi(provider, model) {
        activeAi = { provider, model };
        if (selectionLabel) selectionLabel.textContent = `${provider.name} · ${model.name}`;
        if (workspace) workspace.hidden = false;
        workspace?.scrollIntoView({ behavior: "smooth", block: "start" });
        aiForm?.elements.prompt?.focus();
    }

    function renderAiProviders() {
        if (!providerHost) return;
        providerHost.replaceChildren();
        aiCatalog.forEach((provider) => {
            const matchingModels = provider.models.filter((model) => activeCapability === "all" || model.capabilities.includes(activeCapability));
            if (!matchingModels.length) return;
            const card = document.createElement("article");
            card.className = `ai-provider-card ${providerClass[provider.id] || ""}`;
            const heading = document.createElement("div");
            heading.className = "ai-provider-heading";
            const logoContent = providerLogo[provider.id]
                ? `<img src="${providerLogo[provider.id]}" alt="" loading="lazy" decoding="async">`
                : providerInitial[provider.id] || "AI";
            heading.innerHTML = `<span class="ai-provider-logo" aria-hidden="true">${logoContent}</span><div><p>Fournisseur</p><h2>${provider.name}</h2></div><span class="ai-provider-state ${provider.configured ? "is-ready" : ""}">${provider.configured ? "Intégré" : "Application officielle"}</span>`;
            const modelList = document.createElement("div");
            modelList.className = "ai-model-list";
            matchingModels.forEach((model) => {
                const modelButton = document.createElement("button");
                modelButton.type = "button";
                modelButton.className = "ai-model-button";
                modelButton.innerHTML = `<strong>${model.name}</strong><span>${model.capabilities.map((item) => capabilityLabels[item] || item).join(" · ")}</span><small>${provider.configured ? "Utiliser dans 99% →" : "API à configurer"}</small>`;
                modelButton.addEventListener("click", () => {
                    if (provider.configured) selectAi(provider, model);
                    else window.open(provider.accountUrl, "_blank", "noopener,noreferrer");
                });
                modelList.append(modelButton);
            });
            const officialLink = document.createElement("a");
            officialLink.className = "ai-official-link ai-login-link";
            officialLink.href = provider.accountUrl;
            officialLink.target = "_blank";
            officialLink.rel = "noopener noreferrer";
            officialLink.textContent = `Se connecter à ${provider.name} ↗`;
            const connectionOptions = document.createElement("details");
            connectionOptions.className = "ai-connection-options";
            const connectionSummary = document.createElement("summary");
            connectionSummary.textContent = "Tous les moyens de connexion";
            const connectionBody = document.createElement("div");
            const methodText = document.createElement("p");
            methodText.textContent = `Connexion proposée par ${provider.name} : ${(provider.signInMethods || []).join(" · ")}.`;
            const personalAccountLink = officialLink.cloneNode(true);
            personalAccountLink.className = "button primary ai-account-button";
            const developerLink = document.createElement("a");
            developerLink.className = "button secondary ai-account-button";
            developerLink.href = provider.developerUrl;
            developerLink.target = "_blank";
            developerLink.rel = "noopener noreferrer";
            developerLink.textContent = `Compte développeur / API ${provider.name} ↗`;
            const explanation = document.createElement("small");
            explanation.textContent = provider.id === "google"
                ? "Google autorise aussi OAuth pour un projet Gemini API configuré. Cela reste distinct de l’abonnement Gemini personnel."
                : "La connexion et le paiement restent chez le fournisseur. 99 % ne reçoit jamais vos identifiants.";
            connectionBody.append(methodText, personalAccountLink, developerLink, explanation);
            connectionOptions.append(connectionSummary, connectionBody);
            card.append(heading, modelList, officialLink, connectionOptions);
            providerHost.append(card);
        });
    }

    document.querySelectorAll("[data-ai-capability]").forEach((button) => button.addEventListener("click", () => {
        activeCapability = button.dataset.aiCapability;
        document.querySelectorAll("[data-ai-capability]").forEach((item) => item.classList.toggle("is-active", item === button));
        renderAiProviders();
    }));
    document.querySelector("[data-ai-change]")?.addEventListener("click", () => providerHost?.scrollIntoView({ behavior: "smooth", block: "start" }));
    document.querySelector("[data-ai-new]")?.addEventListener("click", () => {
        conversation?.querySelectorAll("[data-history-message]").forEach((message) => message.remove());
        localStorage.removeItem(getAiHistoryKey());
        if (aiStatus) aiStatus.textContent = "Nouvelle conversation prête.";
        aiForm?.elements.prompt?.focus();
    });
    document.querySelectorAll("[data-ai-prompt]").forEach((button) => button.addEventListener("click", () => {
        const field = aiForm?.elements.prompt;
        if (!field) return;
        field.value = button.dataset.aiPrompt || "";
        field.focus();
        field.setSelectionRange(field.value.length, field.value.length);
    }));
    aiForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!requireSharedSession() || !activeAi) return;
        const prompt = String(new FormData(aiForm).get("prompt") || "").trim();
        if (!prompt) return;
        appendAiMessage("user", prompt, "Vous");
        aiForm.reset();
        if (aiStatus) aiStatus.textContent = `${activeAi.provider.name} réfléchit…`;
        if (aiSubmit) aiSubmit.disabled = true;
        try {
            const messages = [...conversation.querySelectorAll(".ai-message[data-history-message]")].slice(-12).map((item) => ({ role: item.classList.contains("user") ? "user" : "assistant", content: item.querySelector("p")?.textContent || "" }));
            const publicStories = readSharedManuscripts().filter((story) => story.status === "approved").slice(-20).map((story) => ({ titre: story.title || story.name, auteur: story.author, resume: String(story.summary || story.description || "").slice(0, 300) }));
            const publicTopics = readCollection(FORUM_STORAGE_KEY).slice(-30).map((topic) => ({ titre: topic.title, auteur: topic.author, categorie: topic.category, texte: String(topic.content || topic.message || "").replace(/<[^>]+>/g, " ").slice(0, 300) }));
            const publicIdeas = readCollection(PROGRAMME_STORAGE_KEY).slice(-30).map((idea) => ({ titre: idea.title, auteur: idea.author, texte: String(idea.description || idea.content || "").slice(0, 300) }));
            const siteContext = JSON.stringify({ histoiresPubliees: publicStories, sujetsForum: publicTopics, ideesProgramme: publicIdeas });
            const result = await requestStripeJson("/api/99/ai/chat", { method: "POST", body: JSON.stringify({ provider: activeAi.provider.id, model: activeAi.model.id, prompt, messages, siteContext }) });
            appendAiMessage("assistant", result.answer, `${activeAi.provider.name} · ${activeAi.model.name}`);
            if (aiStatus) aiStatus.textContent = "";
        } catch (error) {
            if (aiStatus) aiStatus.textContent = error.message;
        } finally {
            if (aiSubmit) aiSubmit.disabled = false;
        }
    });

    requestStripeJson("/api/99/ai/catalog")
        .then((payload) => { aiCatalog = payload.providers || []; renderAiProviders(); })
        .catch((error) => { if (providerHost) providerHost.innerHTML = `<p class="empty-community-state">${error.message}</p>`; });

    readAiHistory().forEach((message) => appendAiMessage(message.role, message.text, message.heading, false));
}

window.addEventListener("scroll", () => {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 10);
});
