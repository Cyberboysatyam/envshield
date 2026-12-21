'use strict';

const ASSIGNMENT = /^(?:export[ \t]+)?([A-Za-z_][A-Za-z0-9_.-]*)[ \t]*=[ \t]*(.*)$/;
const KEYWORDS = /(?:^|_)(?:PASSWORD|PASSWD|PRIVATE_KEY|API_KEY|SECRET|TOKEN|CREDENTIALS?)(?:_|$)/i;
const FRONTEND = /^(?:VITE_|NEXT_PUBLIC_|PUBLIC_|REACT_APP_|NUXT_PUBLIC_|GATSBY_)/i;
const PLACEHOLDER = /^(?:change[-_ ]?me|replace[-_ ]?me|your[-_ ].+|example[-_ ].+|dummy|placeholder|<[^<>]+>)$/i;
const EXAMPLE = {
  env: 'APP_PORT=3000\nAPP_PORT=4000\nVITE_DEMO_API_KEY=replace_me\nSITE_NAME="Offline demo"\n',
  template: 'APP_PORT=\nSITE_NAME=\nAPI_ENDPOINT=\n'
};
const note = (level, code, key, line, message) => ({ level, code, key, line, message });

function endingQuote(text, quote, from = 0) {
  for (let i = from; i < text.length; i++) {
    if (text[i] === '\\' && quote === '"') { i++; continue; }
    if (text[i] === quote) return i;
  }
  return -1;
}

function parse(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  const keys = new Map();
  const findings = [];
  for (let i = 0; i < lines.length; i++) {
    const line = i + 1;
    const raw = lines[i].trimStart();
    if (!raw.trim() || raw.startsWith('#')) continue;
    const match = raw.match(ASSIGNMENT);
    if (!match) {
      findings.push(note('review', 'invalid', null, line, 'Expected a KEY=value assignment.'));
      continue;
    }
    const [, key, starts] = match;
    let value = starts;
    const quote = value[0];
    if (quote === '"' || quote === "'") {
      let end = endingQuote(value, quote, 1);
      while (end < 0 && i + 1 < lines.length) {
        const continuation = lines[++i];
        end = endingQuote(continuation, quote);
        const start = value.length + 1;
        value += '\n' + continuation;
        if (end >= 0) end += start;
      }
      if (end < 0) {
        findings.push(note('review', 'unclosed', key, line, 'Quoted value is not closed.'));
        continue;
      }
      if (!/^[ \t]*(?:#.*)?$/.test(value.slice(end + 1))) {
        findings.push(note('review', 'trailing', key, line, 'Unexpected text after closing quote.'));
        continue;
      }
      value = value.slice(1, end);
    } else {
      value = value.split('#', 1)[0].trimEnd();
    }

    if (keys.has(key)) {
      findings.push(note('review', 'duplicate', key, line, 'Duplicate assignment; check which value your loader uses.'));
    }
    const sensitive = KEYWORDS.test(key.replace(/[.-]/g, '_'));
    keys.set(key, { line, blank: value.trim() === '', placeholder: sensitive && PLACEHOLDER.test(value.trim()) });
  }
  return { keys, findings };
}

function check(env, template = '') {
  const actual = parse(env);
  const findings = [...actual.findings];
  const expected = parse(template);
  const useTemplate = template.trim() !== '';
  if (useTemplate) {
    for (const item of expected.findings) {
      findings.push({ ...item, code: 'template-' + item.code, message: 'Template: ' + item.message });
    }
  }
  for (const [key, meta] of actual.keys) {
    const sensitive = KEYWORDS.test(key.replace(/[.-]/g, '_'));
    if (sensitive && FRONTEND.test(key)) {
      findings.push(note('high', 'public-sensitive', key, meta.line, 'Secret-like name uses a conventional public prefix. Do not put secrets into browser builds.'));
    }
    if (meta.blank) findings.push(note('review', 'blank', key, meta.line, 'Value is empty.'));
    if (meta.placeholder) findings.push(note('review', 'placeholder', key, meta.line, 'Secret-like setting appears to use a placeholder.'));
    if (useTemplate && expected.keys.size && !expected.keys.has(key)) {
      findings.push(note('info', 'extra', key, meta.line, 'Not listed in the template.'));
    }
  }
  if (useTemplate) for (const [key] of expected.keys) {
    if (!actual.keys.has(key)) findings.push(note('review', 'missing', key, null, 'Listed in the template but missing here.'));
  }
  const priority = { high: 0, review: 1, info: 2 };
  findings.sort((a, b) => priority[a.level] - priority[b.level] || (a.line ?? Infinity) - (b.line ?? Infinity));
  return { count: actual.keys.size, findings };
}

if (typeof module !== 'undefined') module.exports = { check, EXAMPLE };

if (typeof document !== 'undefined') {
  const env = document.querySelector('#env');
  const sample = document.querySelector('#sample');
  const results = document.querySelector('#findings');
  const summary = document.querySelector('#summary');
  function render() {
    results.replaceChildren();
    if (!env.value.trim() && !sample.value.trim()) {
      summary.textContent = 'Paste a configuration or load the fake example to get started.';
      return;
    }
    const { count, findings } = check(env.value, sample.value);
    summary.textContent = `${count} unique keys · ${findings.length} findings${findings.length ? '.' : ' for these checks.'}`;
    for (const item of findings) {
      const li = document.createElement('li');
      li.dataset.level = item.level;
      const badge = document.createElement('span');
      badge.textContent = { high: 'Potential exposure', review: 'Review', info: 'Info' }[item.level];
      li.append(badge, document.createTextNode(
        `${item.key ? item.key + ' · ' : ''}${item.line === null ? '' : 'Line ' + item.line + ' · '}${item.message}`));
      results.append(li);
    }
  }
  document.querySelector('#check').addEventListener('click', render);
  document.querySelector('#example').addEventListener('click', () => {
    env.value = EXAMPLE.env;
    sample.value = EXAMPLE.template;
    render();
  });
  document.querySelector('#clear').addEventListener('click', () => {
    env.value = sample.value = '';
    results.replaceChildren();
    summary.textContent = 'Cleared. Nothing checked yet.';
    env.focus();
  });
  window.addEventListener('pagehide', () => {
    env.value = sample.value = '';
    results.replaceChildren();
    summary.textContent = 'Nothing checked yet.';
  });
}
