/**
 * ui.js — Application shell, state orchestration and event wiring.
 * Depends on: analyzer.js, storage.js, exporter.js
 */

import {
  AI_PROVIDERS,
  CURRENCIES,
  COMPLEXITY,
  PROJECT_TYPES,
  AnalysisError,
  analyzeWithAI,
  analyzeWithRules,
  buildProposal,
  calculateTotals,
  cleanInput,
  formatDate,
  formatHours,
  formatMoney,
  wordCount,
} from './analyzer.js';
import {
  clearAIKey,
  deleteProject,
  getAIKey,
  getDraft,
  getProject,
  getProjects,
  getSettings,
  saveDraft,
  saveProject,
  saveSettings,
  setAIKey,
} from './storage.js';
import { copyText, exportJSON, exportMarkdown, printQuote } from './exporter.js';

const $ = (id) => document.getElementById(id);

const el = {
  brief: $('brief'),
  briefStats: $('brief-stats'),
  projectType: $('project-type'),
  complexity: $('complexity'),
  currency: $('currency'),
  currencySymbol: $('currency-symbol'),
  rate: $('rate'),
  modeFallback: $('mode-fallback'),
  modeAI: $('mode-ai'),
  fallbackNote: $('fallback-note'),
  aiSettings: $('ai-settings'),
  aiProvider: $('ai-provider'),
  aiModel: $('ai-model'),
  apiKey: $('api-key'),
  toggleKey: $('toggle-key'),
  clearKey: $('clear-key'),
  aiStatus: $('ai-status'),
  keyHint: $('key-provider-hint'),
  engineStatus: $('engine-status'),
  analyzeBtn: $('analyze-btn'),
  analyzeLabel: $('analyze-btn-label'),
  clearBtn: $('clear-btn'),
  editBanner: $('edit-banner'),
  cancelEdit: $('cancel-edit'),

  outputEmpty: $('output-empty'),
  tabPanels: $('tab-panels'),
  loadingOverlay: $('loading-overlay'),
  loadingTitle: $('loading-title'),
  loadingSub: $('loading-sub'),
  tabs: Array.from(document.querySelectorAll('.tab')),
  panels: {
    scope: $('panel-scope'),
    milestones: $('panel-milestones'),
    proposal: $('panel-proposal'),
  },
  statHours: $('stat-hours'),
  statPhases: $('stat-phases'),
  statConfidence: $('stat-confidence'),
  sourceBadge: $('source-badge'),
  statCostTop: $('stat-cost-top'),

  summaryText: $('summary-text'),
  riskCount: $('risk-count'),
  riskList: $('risk-list'),
  questionCount: $('question-count'),
  questionList: $('question-list'),
  assumptionList: $('assumption-list'),

  milestoneBody: $('milestone-body'),
  totalHours: $('total-hours'),
  totalCost: $('total-cost'),
  addPhase: $('add-phase'),

  clientName: $('client-name'),
  preparedBy: $('prepared-by'),
  validUntil: $('valid-until'),
  proposalEditor: $('proposal-editor'),
  copyProposal: $('copy-proposal'),

  saveBtn: $('save-btn'),
  exportPdf: $('export-pdf'),
  exportMd: $('export-md'),
  exportJson: $('export-json'),

  historyToggle: $('history-toggle'),
  historyCount: $('history-count'),
  historyDrawer: $('history-drawer'),
  historyBackdrop: $('drawer-backdrop'),
  historyClose: $('history-close'),
  historyList: $('history-list'),
  historyEmpty: $('history-empty'),
  deleteAll: $('delete-all'),
  toastRegion: $('toast-region'),
  printRoot: $('print-root'),
};

const state = {
  brief: '',
  type: 'website',
  complexity: 'standard',
  currency: 'GBP',
  rate: 75,
  mode: 'rules',
  provider: 'openai',
  model: AI_PROVIDERS.openai.defaultModel,
  apiKey: '',
  analysis: null,
  proposal: '',
  clientName: '',
  preparedBy: '',
  validUntil: '',
  activeTab: 'scope',
  editingId: null,
  currentId: null,
  loading: false,
};

let draftTimer = null;

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

function toast(message, hint = '', kind = 'info', duration = 4800) {
  const node = document.createElement('div');
  node.className = `toast ${kind}`;
  const icon = document.createElement('span');
  icon.className = 'toast-icon';
  icon.textContent = kind === 'success' ? '✓' : kind === 'error' ? '!' : 'i';
  const body = document.createElement('div');
  const strong = document.createElement('strong');
  strong.textContent = message;
  body.appendChild(strong);
  if (hint) {
    const small = document.createElement('small');
    small.textContent = hint;
    body.appendChild(small);
  }
  node.append(icon, body);
  el.toastRegion.appendChild(node);
  setTimeout(() => {
    node.classList.add('is-out');
    setTimeout(() => node.remove(), 220);
  }, duration);
}

function fail(error, fallbackMessage = 'Something went wrong.') {
  const message = error instanceof AnalysisError ? error.message : fallbackMessage;
  const hint = error instanceof AnalysisError ? error.hint : String(error?.message || '').slice(0, 160);
  console.warn('[QuoteCraft]', error);
  toast(message, hint, 'error', 7000);
}

function scheduleDraft() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    saveDraft({
      brief: state.brief,
      type: state.type,
      complexity: state.complexity,
      currency: state.currency,
      rate: state.rate,
      mode: state.mode,
      provider: state.provider,
      model: state.model,
      analysis: state.analysis,
      proposal: state.proposal,
      clientName: state.clientName,
      preparedBy: state.preparedBy,
      validUntil: state.validUntil,
      editingId: state.editingId,
      currentId: state.currentId,
      activeTab: state.activeTab,
      savedAt: new Date().toISOString(),
    });
  }, 450);
}

function makeId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID().slice(0, 12);
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function currentProject() {
  if (!state.analysis) return null;
  return {
    id: state.currentId || state.editingId || makeId(),
    title: state.analysis.title || 'Untitled Project',
    date: new Date().toISOString(),
    brief: state.brief,
    type: state.type,
    complexity: state.complexity,
    currency: state.currency,
    rate: Number(state.rate) || 0,
    analysis: clone(state.analysis),
    proposal: state.proposal,
    quote: calculateTotals(state.analysis, state.rate).cost,
    clientName: state.clientName,
    preparedBy: state.preparedBy,
    validUntil: state.validUntil,
  };
}

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

function updateBriefStats() {
  const count = wordCount(state.brief);
  el.briefStats.textContent = `${count.toLocaleString()} word${count === 1 ? '' : 's'} · ${state.brief.length.toLocaleString()} characters`;
}

function populateModels(keepCurrent = true) {
  const provider = AI_PROVIDERS[state.provider] || AI_PROVIDERS.openai;
  const current = keepCurrent ? state.model : provider.defaultModel;
  el.aiModel.innerHTML = '';
  const models = provider.models.includes(current) ? provider.models : [current, ...provider.models];
  models.forEach((model) => {
    const option = document.createElement('option');
    option.value = model;
    option.textContent = model;
    el.aiModel.appendChild(option);
  });
  el.aiModel.value = models.includes(current) ? current : provider.defaultModel;
  state.model = el.aiModel.value;
}

function renderEngine() {
  const isAI = state.mode === 'ai';
  el.fallbackNote.classList.toggle('is-hidden', isAI);
  el.aiSettings.classList.toggle('is-hidden', !isAI);
  el.engineStatus.textContent = isAI
    ? `Live AI · ${AI_PROVIDERS[state.provider].label}`
    : 'Fallback engine ready';
  el.keyHint.textContent = AI_PROVIDERS[state.provider].keyHelp;
  el.aiStatus.textContent = state.apiKey ? 'Key stored for this browser session.' : 'No key stored yet.';
  el.apiKey.value = state.apiKey;
  el.apiKey.type = 'password';
  el.toggleKey.textContent = 'Show';
}

function updateTotals() {
  if (!state.analysis) return;
  const totals = calculateTotals(state.analysis, state.rate);
  el.statHours.textContent = formatHours(totals.hours);
  el.statPhases.textContent = String(totals.phaseCount);
  el.statConfidence.textContent = `${state.analysis.confidence ?? '—'}%`;
  el.sourceBadge.textContent = state.analysis.source === 'rules' ? 'Rules' : state.analysis.source === 'gemini' ? 'Gemini' : 'OpenAI';
  el.statCostTop.textContent = formatMoney(totals.cost, state.currency);
  el.totalHours.textContent = formatHours(totals.hours);
  el.totalCost.textContent = formatMoney(totals.cost, state.currency);
}

function renderRiskList() {
  el.riskList.innerHTML = '';
  const risks = Array.isArray(state.analysis?.risks) ? state.analysis.risks : [];
  el.riskCount.textContent = String(risks.length);
  if (!risks.length) {
    const empty = document.createElement('p');
    empty.className = 'risk-detail';
    empty.textContent = 'No risks recorded.';
    el.riskList.appendChild(empty);
  }
  risks.forEach((risk) => {
    const item = document.createElement('div');
    item.className = `risk-item ${['high', 'medium', 'low'].includes(risk.severity) ? risk.severity : 'medium'}`;
    const title = document.createElement('div');
    title.className = 'risk-title';
    const tag = document.createElement('span');
    tag.className = 'sev-tag';
    tag.textContent = risk.severity;
    const label = document.createElement('span');
    label.textContent = risk.title;
    title.append(tag, label);
    const detail = document.createElement('p');
    detail.className = 'risk-detail';
    detail.textContent = risk.detail;
    item.append(title, detail);
    el.riskList.appendChild(item);
  });
}

function renderQuestionList() {
  el.questionList.innerHTML = '';
  const questions = Array.isArray(state.analysis?.questions) ? state.analysis.questions : [];
  el.questionCount.textContent = String(questions.length);
  if (!questions.length) {
    const li = document.createElement('li');
    li.textContent = 'No clarifying questions recorded.';
    el.questionList.appendChild(li);
  }
  questions.forEach((question) => {
    const li = document.createElement('li');
    li.textContent = question;
    el.questionList.appendChild(li);
  });
}

function renderAssumptions() {
  el.assumptionList.innerHTML = '';
  const assumptions = Array.isArray(state.analysis?.assumptions) ? state.analysis.assumptions : [];
  if (!assumptions.length) {
    const item = document.createElement('div');
    item.className = 'assumption';
    item.textContent = 'No assumptions recorded — add them to the proposal if needed.';
    el.assumptionList.appendChild(item);
    return;
  }
  assumptions.forEach((assumption) => {
    const item = document.createElement('div');
    item.className = 'assumption';
    item.textContent = assumption;
    el.assumptionList.appendChild(item);
  });
}

function renderMilestones() {
  el.milestoneBody.innerHTML = '';
  const milestones = Array.isArray(state.analysis?.milestones) ? state.analysis.milestones : [];
  milestones.forEach((phase, index) => {
    const row = document.createElement('tr');

    const numCell = document.createElement('td');
    numCell.className = 'cell-row';
    numCell.textContent = String(index + 1).padStart(2, '0');

    const nameCell = document.createElement('td');
    const nameInput = document.createElement('input');
    nameInput.className = 'phase-input';
    nameInput.type = 'text';
    nameInput.value = phase.name || '';
    nameInput.dataset.index = String(index);
    nameInput.dataset.field = 'name';
    nameInput.setAttribute('aria-label', `Phase ${index + 1} name`);
    const deliverables = document.createElement('textarea');
    deliverables.className = 'deliverables-input';
    deliverables.rows = 2;
    deliverables.value = (phase.deliverables || []).join(', ');
    deliverables.dataset.index = String(index);
    deliverables.dataset.field = 'deliverables';
    deliverables.setAttribute('aria-label', `Phase ${index + 1} deliverables`);
    nameCell.append(nameInput, deliverables);

    const hoursCell = document.createElement('td');
    hoursCell.className = 'num';
    const hoursInput = document.createElement('input');
    hoursInput.className = 'hours-input';
    hoursInput.type = 'number';
    hoursInput.min = '0.5';
    hoursInput.step = '0.5';
    hoursInput.value = String(phase.hours || 0);
    hoursInput.dataset.index = String(index);
    hoursInput.dataset.field = 'hours';
    hoursInput.setAttribute('aria-label', `Phase ${index + 1} hours`);
    hoursCell.appendChild(hoursInput);

    const rateCell = document.createElement('td');
    rateCell.className = 'num row-rate';
    rateCell.textContent = formatMoney(state.rate, state.currency);

    const amountCell = document.createElement('td');
    amountCell.className = 'num row-amount';
    amountCell.textContent = formatMoney((Number(phase.hours) || 0) * (Number(state.rate) || 0), state.currency);

    const actionCell = document.createElement('td');
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'row-delete';
    remove.dataset.index = String(index);
    remove.dataset.action = 'delete-phase';
    remove.setAttribute('aria-label', `Delete phase ${index + 1}`);
    remove.textContent = '×';
    actionCell.appendChild(remove);

    row.append(numCell, nameCell, hoursCell, rateCell, amountCell, actionCell);
    el.milestoneBody.appendChild(row);
  });
  if (!milestones.length) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 6;
    cell.textContent = 'No phases yet. Add one to start costing the project.';
    row.appendChild(cell);
    el.milestoneBody.appendChild(row);
  }
  updateTotals();
}

function refreshAmounts() {
  const rows = Array.from(el.milestoneBody.querySelectorAll('tr'));
  rows.forEach((row, index) => {
    const phase = state.analysis?.milestones?.[index];
    if (!phase) return;
    const rateCell = row.querySelector('.row-rate');
    const amountCell = row.querySelector('.row-amount');
    if (rateCell) rateCell.textContent = formatMoney(state.rate, state.currency);
    if (amountCell) amountCell.textContent = formatMoney((Number(phase.hours) || 0) * (Number(state.rate) || 0), state.currency);
  });
  updateTotals();
}

function setTab(name) {
  state.activeTab = name;
  el.tabs.forEach((tab) => {
    const active = tab.dataset.tab === name;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  Object.entries(el.panels).forEach(([key, panel]) => panel.classList.toggle('is-active', key === name));
  saveSettings({ activeTab: name });
}

function renderAnalysis() {
  if (!state.analysis) return;
  el.outputEmpty.classList.add('is-hidden');
  el.tabPanels.classList.remove('is-hidden');
  [el.saveBtn, el.exportPdf, el.exportMd, el.exportJson].forEach((btn) => { btn.disabled = false; });

  el.summaryText.textContent = state.analysis.summary || 'No summary provided.';
  renderRiskList();
  renderQuestionList();
  renderAssumptions();
  renderMilestones();

  el.proposalEditor.value = state.proposal || '';
  el.clientName.value = state.clientName || '';
  el.preparedBy.value = state.preparedBy || '';
  el.validUntil.value = state.validUntil || '';
  el.editBanner.hidden = !state.editingId;
  updateTotals();
  setTab(state.activeTab);
}

function renderHistory() {
  const projects = getProjects();
  el.historyCount.textContent = String(projects.length);
  el.historyEmpty.classList.toggle('is-hidden', projects.length > 0);
  el.historyList.innerHTML = '';

  projects.forEach((project) => {
    const card = document.createElement('div');
    card.className = 'history-item';
    if (project.id === state.currentId || project.id === state.editingId) card.classList.add('is-current');

    const top = document.createElement('div');
    top.className = 'history-item-top';
    const title = document.createElement('h3');
    title.textContent = project.title || 'Untitled Project';
    const quote = document.createElement('span');
    quote.className = 'h-quote';
    quote.textContent = formatMoney(project.quote, project.currency);
    top.append(title, quote);

    const meta = document.createElement('div');
    meta.className = 'history-item-meta';
    [formatDate(project.date), PROJECT_TYPES[project.type]?.label || project.type, COMPLEXITY[project.complexity]?.label || project.complexity].forEach((text) => {
      const chip = document.createElement('span');
      chip.textContent = text;
      meta.appendChild(chip);
    });

    const actions = document.createElement('div');
    actions.className = 'history-item-actions';
    [['load', 'Load'], ['edit', 'Edit'], ['delete', 'Delete']].forEach(([action, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `btn btn-mini${action === 'delete' ? ' btn-danger' : ''}`;
      button.dataset.action = action;
      button.dataset.id = project.id;
      button.textContent = label;
      actions.appendChild(button);
    });

    card.append(top, meta, actions);
    el.historyList.appendChild(card);
  });
}

function openDrawer(open) {
  el.historyDrawer.classList.toggle('is-open', open);
  el.historyDrawer.setAttribute('aria-hidden', String(!open));
  el.historyToggle.setAttribute('aria-expanded', String(open));
  el.historyBackdrop.classList.toggle('is-hidden', !open);
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

function setLoading(loading, title = 'Analysing brief…', sub = 'Extracting scope signals and building milestones') {
  state.loading = loading;
  el.analyzeBtn.disabled = loading;
  el.analyzeBtn.classList.toggle('is-loading', loading);
  el.analyzeLabel.textContent = loading ? 'Analysing…' : 'Analyse project';
  el.loadingOverlay.classList.toggle('is-hidden', !loading);
  el.loadingTitle.textContent = title;
  el.loadingSub.textContent = sub;
}

async function runAnalysis() {
  if (state.loading) return;
  const clean = cleanInput(state.brief);
  state.brief = clean;
  el.brief.value = clean;
  updateBriefStats();

  if (!clean) {
    toast('Paste a client brief first.', 'The description field is empty.', 'error');
    el.brief.focus();
    return;
  }

  const wantsAI = state.mode === 'ai';
  if (wantsAI && !state.apiKey) {
    toast('No API key stored.', 'Using the fallback engine so you can keep working.', 'info');
  }

  setLoading(true,
    wantsAI && state.apiKey ? `${AI_PROVIDERS[state.provider].label} is analysing…` : 'Analysing brief…',
    wantsAI && state.apiKey ? 'Requesting structured JSON from your model' : 'Scanning keywords, gaps and complexity signals');

  try {
    let result;
    if (wantsAI && state.apiKey) {
      try {
        result = await analyzeWithAI({
          text: clean,
          type: state.type,
          complexity: state.complexity,
          provider: state.provider,
          apiKey: state.apiKey,
          model: state.model,
          currency: state.currency,
        });
      } catch (error) {
        fail(error, 'AI request failed.');
        toast('Falling back to the local engine.', 'Your brief was analysed without a network call.', 'info');
        result = analyzeWithRules({ text: clean, type: state.type, complexity: state.complexity });
      }
    } else {
      await new Promise((resolve) => setTimeout(resolve, 260));
      result = analyzeWithRules({ text: clean, type: state.type, complexity: state.complexity });
    }

    state.analysis = result;
    state.proposal = buildProposal(result, {
      type: state.type,
      complexity: state.complexity,
      currency: state.currency,
      rate: Number(state.rate) || 0,
    });
    renderAnalysis();
    scheduleDraft();
    const sourceName = result.source === 'rules' ? 'Fallback engine' : AI_PROVIDERS[result.source]?.label || 'AI';
    toast('Analysis complete.', `${sourceName} produced ${result.milestones.length} milestones and ${result.risks.length} risk findings.`, 'success');
  } catch (error) {
    fail(error, 'Analysis failed. Please try again.');
  } finally {
    setLoading(false);
  }
}

function saveCurrent() {
  if (!state.analysis) {
    toast('Nothing to save yet.', 'Run an analysis first.', 'info');
    return;
  }
  const existing = state.editingId ? getProject(state.editingId) : null;
  const project = currentProject();
  project.id = existing?.id || project.id;
  project.date = existing?.date || project.date;
  const result = saveProject(project);
  if (!result) {
    toast('Could not save project.', 'Browser storage is unavailable or full.', 'error');
    return;
  }
  state.currentId = project.id;
  state.editingId = null;
  renderAnalysis();
  renderHistory();
  scheduleDraft();
  toast('Project saved.', 'Open History to load, edit or export it again.', 'success');
}

function loadProject(project, asEdit = false) {
  state.brief = project.brief || '';
  el.brief.value = state.brief;
  state.type = project.type || 'website';
  state.complexity = project.complexity || 'standard';
  state.currency = project.currency || 'GBP';
  state.rate = Number(project.rate) || 0;
  state.analysis = clone(project.analysis || null);
  state.proposal = project.proposal || '';
  state.clientName = project.clientName || '';
  state.preparedBy = project.preparedBy || '';
  state.validUntil = project.validUntil || '';
  state.currentId = project.id;
  state.editingId = asEdit ? project.id : null;
  state.activeTab = 'scope';

  el.projectType.value = state.type;
  el.complexity.value = state.complexity;
  el.currency.value = state.currency;
  el.currencySymbol.textContent = CURRENCIES[state.currency]?.symbol || state.currency;
  el.rate.value = String(state.rate);
  updateBriefStats();
  renderAnalysis();
  renderHistory();
  scheduleDraft();
  openDrawer(false);
  toast(asEdit ? 'Editing saved project.' : 'Project loaded.', 'Changes are saved when you press Save project.', 'success');
}

function clearWorkspace() {
  state.brief = '';
  el.brief.value = '';
  state.analysis = null;
  state.proposal = '';
  state.clientName = '';
  state.preparedBy = '';
  state.validUntil = '';
  state.editingId = null;
  state.currentId = null;
  el.outputEmpty.classList.remove('is-hidden');
  el.tabPanels.classList.add('is-hidden');
  [el.saveBtn, el.exportPdf, el.exportMd, el.exportJson].forEach((btn) => { btn.disabled = true; });
  updateBriefStats();
  renderHistory();
  scheduleDraft();
  toast('Workspace cleared.', 'Saved projects are untouched.', 'info');
}

function exportCurrent(kind) {
  const project = currentProject();
  if (!project) {
    toast('Nothing to export.', 'Run an analysis first.', 'error');
    return;
  }
  if (kind === 'pdf') printQuote(project, el.printRoot);
  if (kind === 'md') exportMarkdown(project);
  if (kind === 'json') exportJSON(project);
  toast('Export ready.', kind === 'pdf' ? 'Use “Save as PDF” in the print dialog.' : 'File downloaded.', 'success', 3600);
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

function wireEvents() {
  el.brief.addEventListener('input', () => {
    state.brief = el.brief.value;
    updateBriefStats();
    scheduleDraft();
  });

  el.projectType.addEventListener('change', () => { state.type = el.projectType.value; saveSettings({ type: state.type }); scheduleDraft(); });
  el.complexity.addEventListener('change', () => { state.complexity = el.complexity.value; saveSettings({ complexity: state.complexity }); scheduleDraft(); });
  el.currency.addEventListener('change', () => {
    state.currency = el.currency.value;
    el.currencySymbol.textContent = CURRENCIES[state.currency]?.symbol || state.currency;
    saveSettings({ currency: state.currency });
    refreshAmounts();
    renderHistory();
    scheduleDraft();
  });
  el.rate.addEventListener('input', () => {
    state.rate = Math.max(0, Number(el.rate.value) || 0);
    saveSettings({ rate: state.rate });
    refreshAmounts();
    scheduleDraft();
  });

  [el.modeFallback, el.modeAI].forEach((radio) => radio.addEventListener('change', () => {
    state.mode = el.modeFallback.checked ? 'rules' : 'ai';
    renderEngine();
    saveSettings({ mode: state.mode });
    scheduleDraft();
  }));

  el.aiProvider.addEventListener('change', () => {
    state.provider = el.aiProvider.value;
    state.model = AI_PROVIDERS[state.provider].defaultModel;
    populateModels(false);
    saveSettings({ provider: state.provider, model: state.model });
    renderEngine();
    scheduleDraft();
  });
  el.aiModel.addEventListener('change', () => {
    state.model = el.aiModel.value;
    saveSettings({ model: state.model });
    scheduleDraft();
  });
  el.apiKey.addEventListener('input', () => {
    state.apiKey = el.apiKey.value.trim();
    setAIKey(state.apiKey);
    el.aiStatus.textContent = state.apiKey ? 'Key stored for this browser session.' : 'No key stored yet.';
  });
  el.toggleKey.addEventListener('click', () => {
    const show = el.apiKey.type === 'password';
    el.apiKey.type = show ? 'text' : 'password';
    el.toggleKey.textContent = show ? 'Hide' : 'Show';
  });
  el.clearKey.addEventListener('click', () => {
    state.apiKey = '';
    clearAIKey();
    el.apiKey.value = '';
    el.aiStatus.textContent = 'Key removed from this session.';
    toast('API key cleared.', 'It was never written to localStorage.', 'info');
  });

  el.analyzeBtn.addEventListener('click', runAnalysis);
  el.clearBtn.addEventListener('click', clearWorkspace);
  el.cancelEdit.addEventListener('click', () => {
    state.editingId = null;
    renderAnalysis();
    renderHistory();
    scheduleDraft();
    toast('Edit mode cancelled.', 'The next save creates a new project.', 'info');
  });

  el.tabs.forEach((tab) => tab.addEventListener('click', () => setTab(tab.dataset.tab)));

  el.milestoneBody.addEventListener('input', (event) => {
    const target = event.target;
    if (!target.dataset?.index || !state.analysis?.milestones) return;
    const index = Number(target.dataset.index);
    const phase = state.analysis.milestones[index];
    if (!phase) return;
    if (target.dataset.field === 'name') phase.name = target.value;
    if (target.dataset.field === 'deliverables') phase.deliverables = target.value.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
    if (target.dataset.field === 'hours') {
      phase.hours = Math.max(0.5, Math.min(2000, Number(target.value) || 0.5));
      refreshAmounts();
    }
    updateTotals();
    scheduleDraft();
  });
  el.milestoneBody.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="delete-phase"]');
    if (!button || !state.analysis?.milestones) return;
    const index = Number(button.dataset.index);
    state.analysis.milestones.splice(index, 1);
    renderMilestones();
    scheduleDraft();
    toast('Phase removed.', 'Totals were recalculated.', 'info', 3000);
  });
  el.addPhase.addEventListener('click', () => {
    if (!state.analysis?.milestones) return;
    state.analysis.milestones.push({ id: `phase-${Date.now()}`, name: 'New phase', hours: 4, deliverables: ['Describe the deliverable'] });
    renderMilestones();
    scheduleDraft();
  });

  [el.clientName, el.preparedBy, el.validUntil].forEach((input) => input.addEventListener('input', () => {
    if (input === el.clientName) state.clientName = input.value;
    if (input === el.preparedBy) state.preparedBy = input.value;
    if (input === el.validUntil) state.validUntil = input.value;
    scheduleDraft();
  }));
  el.proposalEditor.addEventListener('input', () => { state.proposal = el.proposalEditor.value; scheduleDraft(); });
  el.copyProposal.addEventListener('click', async () => {
    const ok = await copyText(el.proposalEditor.value);
    toast(ok ? 'Proposal copied.' : 'Copy failed.', ok ? 'Paste it straight into your email or CRM.' : 'Select the text and copy manually.', ok ? 'success' : 'error');
  });

  el.saveBtn.addEventListener('click', saveCurrent);
  el.exportPdf.addEventListener('click', () => exportCurrent('pdf'));
  el.exportMd.addEventListener('click', () => exportCurrent('md'));
  el.exportJson.addEventListener('click', () => exportCurrent('json'));

  el.historyToggle.addEventListener('click', () => { renderHistory(); openDrawer(!el.historyDrawer.classList.contains('is-open')); });
  el.historyClose.addEventListener('click', () => openDrawer(false));
  el.historyBackdrop.addEventListener('click', () => openDrawer(false));
  el.historyList.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const project = getProject(button.dataset.id);
    if (!project) { toast('Project not found.', 'It may have been removed elsewhere.', 'error'); renderHistory(); return; }
    if (button.dataset.action === 'load') loadProject(project, false);
    if (button.dataset.action === 'edit') loadProject(project, true);
    if (button.dataset.action === 'delete') {
      if (!window.confirm(`Delete “${project.title}”? This cannot be undone.`)) return;
      deleteProject(project.id);
      if (state.currentId === project.id || state.editingId === project.id) {
        state.currentId = null;
        state.editingId = null;
      }
      renderHistory();
      scheduleDraft();
      toast('Project deleted.', 'History has been updated.', 'success');
    }
  });
  el.deleteAll.addEventListener('click', () => {
    const projects = getProjects();
    if (!projects.length) { toast('History is already empty.', '', 'info'); return; }
    if (!window.confirm(`Delete all ${projects.length} saved projects? This cannot be undone.`)) return;
    projects.forEach((project) => deleteProject(project.id));
    state.currentId = null;
    state.editingId = null;
    renderHistory();
    scheduleDraft();
    toast('History cleared.', '', 'success');
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && el.historyDrawer.classList.contains('is-open')) openDrawer(false);
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      runAnalysis();
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      saveCurrent();
    }
  });
}

/* ------------------------------------------------------------------ */
/* Bootstrap                                                           */
/* ------------------------------------------------------------------ */

function bootstrap() {
  const settings = getSettings();
  state.provider = AI_PROVIDERS[settings.provider] ? settings.provider : 'openai';
  state.model = settings.model || AI_PROVIDERS[state.provider].defaultModel;
  state.mode = settings.mode === 'ai' ? 'ai' : 'rules';
  state.type = PROJECT_TYPES[settings.type] ? settings.type : 'website';
  state.complexity = COMPLEXITY[settings.complexity] ? settings.complexity : 'standard';
  state.currency = CURRENCIES[settings.currency] ? settings.currency : 'GBP';
  state.rate = Math.max(0, Number(settings.rate) || 75);
  state.activeTab = ['scope', 'milestones', 'proposal'].includes(settings.activeTab) ? settings.activeTab : 'scope';
  state.apiKey = getAIKey();

  el.aiProvider.value = state.provider;
  el.projectType.value = state.type;
  el.complexity.value = state.complexity;
  el.currency.value = state.currency;
  el.currencySymbol.textContent = CURRENCIES[state.currency].symbol;
  el.rate.value = String(state.rate);
  el.modeFallback.checked = state.mode === 'rules';
  el.modeAI.checked = state.mode === 'ai';
  populateModels(true);
  renderEngine();

  const draft = getDraft();
  if (draft) {
    state.brief = String(draft.brief || '');
    state.type = PROJECT_TYPES[draft.type] ? draft.type : state.type;
    state.complexity = COMPLEXITY[draft.complexity] ? draft.complexity : state.complexity;
    state.currency = CURRENCIES[draft.currency] ? draft.currency : state.currency;
    state.rate = Math.max(0, Number(draft.rate) || state.rate);
    state.mode = draft.mode === 'ai' ? 'ai' : 'rules';
    state.provider = AI_PROVIDERS[draft.provider] ? draft.provider : state.provider;
    state.model = draft.model || state.model;
    state.analysis = draft.analysis && typeof draft.analysis === 'object' ? draft.analysis : null;
    state.proposal = String(draft.proposal || '');
    state.clientName = String(draft.clientName || '');
    state.preparedBy = String(draft.preparedBy || '');
    state.validUntil = String(draft.validUntil || '');
    state.editingId = draft.editingId || null;
    state.currentId = draft.currentId || null;
    state.activeTab = ['scope', 'milestones', 'proposal'].includes(draft.activeTab) ? draft.activeTab : state.activeTab;

    el.brief.value = state.brief;
    el.projectType.value = state.type;
    el.complexity.value = state.complexity;
    el.currency.value = state.currency;
    el.currencySymbol.textContent = CURRENCIES[state.currency].symbol;
    el.rate.value = String(state.rate);
    el.aiProvider.value = state.provider;
    el.modeFallback.checked = state.mode === 'rules';
    el.modeAI.checked = state.mode === 'ai';
    populateModels(true);
    renderEngine();
    if (state.analysis) renderAnalysis();
  }

  updateBriefStats();
  renderHistory();
  wireEvents();
}

bootstrap();
