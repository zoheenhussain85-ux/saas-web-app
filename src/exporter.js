/**
 * exporter.js — Markdown / JSON downloads, clipboard and print-ready PDF layout.
 * All dynamic values are HTML-escaped before entering the print document.
 */

import { CURRENCIES, PROJECT_TYPES, COMPLEXITY, calculateTotals, formatMoney, formatHours, formatDate } from './analyzer.js';

function download(filename, content, mime) {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slug(value) {
  return String(value || 'project')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'project';
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function mdCell(value) {
  return String(value ?? '').replace(/\s*\n+\s*/g, ' ').replace(/\|/g, '\\|').trim();
}

function meta(project) {
  const totals = calculateTotals(project.analysis, project.rate);
  return {
    totals,
    currency: project.currency || 'GBP',
    typeLabel: PROJECT_TYPES[project.type]?.label || project.type || 'Project',
    complexityLabel: COMPLEXITY[project.complexity]?.label || project.complexity || 'Standard',
    symbol: CURRENCIES[project.currency]?.symbol || project.currency || '£',
    weeks: Math.max(1, Math.ceil(totals.hours / 20)),
  };
}

/* ---------------------------- Markdown ---------------------------- */

export function buildMarkdown(project) {
  const { totals, currency, typeLabel, complexityLabel, weeks } = meta(project);
  const analysis = project.analysis || {};
  const risks = Array.isArray(analysis.risks) ? analysis.risks : [];
  const questions = Array.isArray(analysis.questions) ? analysis.questions : [];
  const milestones = Array.isArray(analysis.milestones) ? analysis.milestones : [];
  const assumptions = Array.isArray(analysis.assumptions) ? analysis.assumptions : [];

  const lines = [
    `# ${analysis.title || project.title || 'Project Quote'}`,
    '',
    `**Project type:** ${typeLabel}  `,
    `**Complexity:** ${complexityLabel}  `,
    `**Hourly rate:** ${formatMoney(project.rate, currency)}  `,
    `**Prepared:** ${formatDate(project.date)}  `,
    `**Confidence:** ${analysis.confidence ?? '—'}%  `,
    `**Analysis source:** ${analysis.source === 'rules' ? 'Rule-based engine' : `Live AI (${analysis.source})`}`,
    '',
    '## Executive Summary',
    '',
    analysis.summary || 'No summary available.',
    '',
    '## Scope & Risk Analysis',
    '',
    '| Severity | Risk | Detail |',
    '| --- | --- | --- |',
    ...(risks.length ? risks.map((risk) => `| ${risk.severity} | ${mdCell(risk.title)} | ${mdCell(risk.detail)} |`) : ['| — | No risks recorded | — |']),
    '',
    '### Clarifying Questions',
    '',
    ...(questions.length ? questions.map((q, i) => `${i + 1}. ${q}`) : ['—']),
    '',
    '## Milestones & Cost Breakdown',
    '',
    '| # | Phase | Hours | Deliverables | Cost |',
    '| --- | --- | ---: | --- | ---: |',
    ...milestones.map((phase, i) => `| ${i + 1} | ${mdCell(phase.name)} | ${formatHours(phase.hours)} | ${mdCell((phase.deliverables || []).join('; ')) || '—'} | ${formatMoney((Number(phase.hours) || 0) * (Number(project.rate) || 0), currency)} |`),
    '',
    `**Total:** ${formatHours(totals.hours)} · ${formatMoney(totals.cost, currency)} · ${totals.phaseCount} phases · ~${weeks} weeks at 20h/week`,
    '',
    '## Assumptions',
    '',
    ...(assumptions.length ? assumptions.map((item) => `- ${item}`) : ['- None recorded.']),
    '',
    '## Client Proposal',
    '',
    project.proposal || 'No proposal generated yet.',
    '',
    '---',
    '',
    '## Original Client Brief',
    '',
    '```text',
    String(project.brief || '').slice(0, MAX_BRIEF_IN_EXPORT),
    '```',
    '',
  ];
  return lines.join('\n');
}

const MAX_BRIEF_IN_EXPORT = 60000;

export function exportMarkdown(project) {
  download(`${slug(project.title)}—quote.md`, buildMarkdown(project), 'text/markdown');
}

export function exportJSON(project) {
  const payload = {
    schema: 'quotecraft.project.v1',
    exportedAt: new Date().toISOString(),
    ...project,
    totals: calculateTotals(project.analysis, project.rate),
  };
  download(`${slug(project.title)}—quote.json`, JSON.stringify(payload, null, 2), 'application/json');
}

/* ---------------------------- Clipboard ---------------------------- */

export async function copyText(text) {
  const value = String(text || '');
  if (!value) return false;
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = value;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/* -------------------------- Print / PDF ---------------------------- */

function riskRows(risks) {
  if (!risks.length) return '<tr><td colspan="3">No risks recorded.</td></tr>';
  return risks.map((risk) => `<tr><td><span class="pill ${esc(risk.severity)}">${esc(risk.severity)}</span></td><td><strong>${esc(risk.title)}</strong></td><td>${esc(risk.detail)}</td></tr>`).join('');
}

function milestoneRows(project) {
  const milestones = Array.isArray(project.analysis?.milestones) ? project.analysis.milestones : [];
  if (!milestones.length) return '<tr><td colspan="5">No milestones recorded.</td></tr>';
  return milestones.map((phase, i) => `<tr>
    <td class="num">${i + 1}</td>
    <td><strong>${esc(phase.name)}</strong><div class="sub">${esc((phase.deliverables || []).join(' · '))}</div></td>
    <td class="num">${esc(formatHours(phase.hours))}</td>
    <td class="num">${esc(formatMoney(project.rate, project.currency))}</td>
    <td class="num strong">${esc(formatMoney((Number(phase.hours) || 0) * (Number(project.rate) || 0), project.currency))}</td>
  </tr>`).join('');
}

export function buildPrintDocument(project) {
  const { totals, typeLabel, complexityLabel, weeks, symbol } = meta(project);
  const analysis = project.analysis || {};
  const risks = Array.isArray(analysis.risks) ? analysis.risks : [];
  const questions = Array.isArray(analysis.questions) ? analysis.questions : [];
  const assumptions = Array.isArray(analysis.assumptions) ? analysis.assumptions : [];
  const reference = `${(PROJECT_TYPES[project.type]?.prefix || 'PRJ')}-${String(project.id || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || new Date(project.date).getFullYear()}`;

  return `
  <div class="quote-sheet">
    <header class="sheet-head">
      <div class="sheet-brand"><span class="sheet-mark">Q</span><div><strong>QuoteCraft</strong><small>Project estimate &amp; proposal</small></div></div>
      <div class="sheet-ref"><span>QUOTE</span><strong>${esc(reference)}</strong><small>${esc(formatDate(project.date))}</small></div>
    </header>

    <section class="sheet-title">
      <p class="eyebrow">${esc(typeLabel)} · ${esc(complexityLabel)}</p>
      <h1>${esc(analysis.title || project.title)}</h1>
      <p class="sheet-summary">${esc(analysis.summary || '')}</p>
    </section>

    <section class="sheet-meta">
      <div><span>Prepared for</span><strong>${esc(project.clientName || '[Client Name]')}</strong></div>
      <div><span>Prepared by</span><strong>${esc(project.freelancerName || '[Your Name / Agency]')}</strong></div>
      <div><span>Valid until</span><strong>${esc(project.validUntil || '14 days from issue')}</strong></div>
      <div><span>Estimate confidence</span><strong>${esc(analysis.confidence ?? '—')}%</strong></div>
    </section>

    <section class="sheet-section">
      <h2>Scope &amp; Risk Analysis</h2>
      <table class="sheet-table risk-table"><thead><tr><th>Level</th><th>Finding</th><th>Notes</th></tr></thead><tbody>${riskRows(risks)}</tbody></table>
      ${questions.length ? `<div class="sheet-callout"><strong>Clarifying questions</strong><ol>${questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ol></div>` : ''}
    </section>

    <section class="sheet-section">
      <h2>Milestones &amp; Cost Breakdown</h2>
      <table class="sheet-table"><thead><tr><th>#</th><th>Phase &amp; deliverables</th><th>Effort</th><th>Rate</th><th>Amount</th></tr></thead><tbody>${milestoneRows(project)}</tbody></table>
      <div class="sheet-total">
        <div class="total-meta"><strong>Total investment</strong><span>${esc(totals.phaseCount)} phases · ~${esc(weeks)} weeks · ${esc(formatHours(totals.hours))} total effort</span></div>
        <div class="total-amount">${esc(formatMoney(totals.cost, project.currency))}</div>
      </div>
    </section>

    ${assumptions.length ? `<section class="sheet-section"><h2>Assumptions</h2><ul class="sheet-list">${assumptions.map((item) => `<li>${esc(item)}</li>`).join('')}</ul></section>` : ''}

    ${project.proposal ? `<section class="sheet-section"><h2>Proposal</h2><div class="sheet-proposal">${esc(project.proposal).replace(/\n/g, '<br>')}</div></section>` : ''}

    <footer class="sheet-footer">
      <p>This estimate is based on the information provided in the client brief and is subject to discovery. Third-party fees, licences and hosting are excluded unless stated. ${esc(symbol)} rates shown in ${esc(project.currency || 'GBP')}.</p>
      <div class="sheet-sign"><span>Client signature</span><span>Date</span></div>
    </footer>
  </div>`;
}

export function printQuote(project, printRoot) {
  if (!printRoot) return false;
  printRoot.innerHTML = buildPrintDocument(project);
  const previousTitle = document.title;
  document.title = `${project.title || 'Project'} — Quote`;
  window.addEventListener('afterprint', () => { document.title = previousTitle; }, { once: true });
  window.print();
  return true;
}
