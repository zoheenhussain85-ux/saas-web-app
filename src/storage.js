/**
 * storage.js — Safe localStorage wrapper +session-scoped AI key handling.
 * All access is guarded: private mode, full quotas and corrupt JSON never crash the app.
 */

const PROJECTS_KEY = 'quotecraft.projects.v1';
const DRAFT_KEY = 'quotecraft.draft.v1';
const SETTINGS_KEY = 'quotecraft.settings.v1';
const AI_KEY_SESSION = 'quotecraft.aikey.v1';

function safeParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    const value = JSON.parse(raw);
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function read(store, key, fallback) {
  try {
    return safeParse(store.getItem(key), fallback);
  } catch {
    return fallback;
  }
}

function write(store, key, value) {
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function remove(store, key) {
  try {
    store.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

const ls = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const ss = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

function normalizeProject(project) {
  if (!project || typeof project !== 'object') return null;
  return {
    id: String(project.id || `project-${Date.now()}`),
    title: String(project.title || 'Untitled Project').slice(0, 80),
    date: String(project.date || new Date().toISOString()),
    brief: String(project.brief || ''),
    type: String(project.type || 'website'),
    complexity: String(project.complexity || 'standard'),
    currency: String(project.currency || 'GBP'),
    rate: Number(project.rate) || 0,
    analysis: project.analysis && typeof project.analysis === 'object' ? project.analysis : null,
    proposal: String(project.proposal || ''),
    quote: Number(project.quote) || 0,
  };
}

/* ---------------------------- Projects ---------------------------- */

export function getProjects() {
  const store = ls();
  const projects = read(store, PROJECTS_KEY, []);
  if (!Array.isArray(projects)) return [];
  return projects.map(normalizeProject).filter(Boolean).sort((a, b) => new Date(b.date) - new Date(a.date));
}

export function saveProject(project) {
  const normalized = normalizeProject(project);
  if (!normalized) return null;
  const projects = getProjects();
  const index = projects.findIndex((item) => item.id === normalized.id);
  if (index >= 0) projects[index] = { ...projects[index], ...normalized, date: projects[index].date || normalized.date };
  else projects.unshift(normalized);

  const ok = write(ls(), PROJECTS_KEY, projects.slice(0, 100));
  return ok ? normalized : null;
}

export function getProject(id) {
  return getProjects().find((project) => project.id === id) || null;
}

export function deleteProject(id) {
  const projects = getProjects().filter((project) => project.id !== id);
  return write(ls(), PROJECTS_KEY, projects);
}

/* ------------------------- Draft & settings ------------------------ */

export function saveDraft(draft) {
  return write(ls(), DRAFT_KEY, draft);
}

export function getDraft() {
  const draft = read(ls(), DRAFT_KEY, null);
  return draft && typeof draft === 'object' ? draft : null;
}

export function getSettings() {
  const settings = read(ls(), SETTINGS_KEY, {});
  return settings && typeof settings === 'object' ? settings : {};
}

export function saveSettings(settings) {
  return write(ls(), SETTINGS_KEY, { ...getSettings(), ...settings });
}

/* --------------------------- AI key -------------------------------- */

export function getAIKey() {
  const store = ss();
  return store ? String(store.getItem(AI_KEY_SESSION) || '') : '';
}

export function setAIKey(key) {
  const store = ss();
  if (!store) return false;
  try {
    if (key) store.setItem(AI_KEY_SESSION, key);
    else store.removeItem(AI_KEY_SESSION);
    return true;
  } catch {
    return false;
  }
}

export function clearAIKey() {
  return setAIKey('');
}

export function storageAvailable() {
  return Boolean(ls());
}
