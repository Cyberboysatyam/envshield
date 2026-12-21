'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { check, EXAMPLE } = require('./checker.js');

test('example returns duplicate, public secret, placeholder, and template drift', () => {
  assert.equal(check(EXAMPLE.env, EXAMPLE.template).count, 3);
  assert.deepEqual(new Set(check(EXAMPLE.env, EXAMPLE.template).findings.map(x => x.code)),
    new Set(['duplicate', 'public-sensitive', 'placeholder', 'missing', 'extra']));
});
test('reports never include values or raw invalid lines', () => {
  const input = 'VITE_API_KEY=DO_NOT_PRINT_A1\nBAD-RAW-SECRET!\nPRIVATE_KEY="DO_NOT_PRINT_B2';
  const out = check(input);
  assert.equal(out.findings.some(x => x.code === 'unclosed'), true);
  assert.doesNotMatch(JSON.stringify(out), /DO_NOT_PRINT|BAD-RAW-SECRET/);
});
test('supports BOM, CRLF, export, and comments', () => {
  assert.deepEqual(check('\uFEFFexport PORT=3000 # local\r\nTITLE="A # B"\r\n# ignored'), { count: 2, findings: [] });
});
test('supports quoted multiline assignments and escaped double quotes', () => {
  assert.deepEqual(check('TITLE="App \\"demo\\""\nBANNER="First\nSecond"\nOK=true'), {count:3, findings:[]});
});
test('checks template syntax and line numbers', () => {
  const {findings} = check('OK=\nOK=true', 'OK=\nINVALID LINE\nNEEDED=');
  assert.ok(findings.some(x => x.code === 'duplicate' && x.line === 2));
  assert.ok(findings.some(x => x.code === 'template-invalid' && x.line === 2));
  assert.ok(findings.some(x => x.code === 'missing' && x.key === 'NEEDED'));
});
test('uses the final effective assignment for empty values', () => {
  const {findings} = check('APP=\nAPP=live');
  assert.deepEqual(findings.map(x => x.code), ['duplicate']);
});
test('reports invalid quote tails and genuinely empty keys', () => {
  assert.deepEqual(check('ENV="good" unexpected\nEMPTY=\n').findings.map(x => x.code), ['trailing', 'blank']);
});
test('browser entry script wires example, checks, and clearing without echoing values', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  function node() {
    return {
      value: '', textContent: '', children: [], handlers: {}, dataset: {},
      addEventListener(k, f) { this.handlers[k] = f; },
      append(...items) { this.children.push(...items); },
      replaceChildren() { this.children.length = 0; },
      focus() {}
    };
  }
  const ids = ['#env', '#sample', '#findings', '#summary', '#check', '#example', '#clear'];
  const elements = Object.fromEntries(ids.map(id => [id, node()]));
  const html = fs.readFileSync('index.html', 'utf8');
  for (const id of ids) assert.ok(html.includes('id="' + id.slice(1) + '"'));
  assert.match(html, /<script src="checker\.js" defer><\/script>/);
  vm.runInNewContext(fs.readFileSync('checker.js', 'utf8'), {
    document: { querySelector: id => elements[id], createElement: node, createTextNode: String },
    window: { addEventListener() {} }
  });
  elements['#example'].handlers.click();
  assert.match(elements['#summary'].textContent, /3 unique keys · 5 findings/);
  assert.equal(elements['#findings'].children.length, 5);
  elements['#env'].value = 'NEXT_PUBLIC_API_KEY=SHOULD_NEVER_SHOW';
  elements['#sample'].value = '';
  elements['#check'].handlers.click();
  assert.match(elements['#findings'].children[0].children[1], /NEXT_PUBLIC_API_KEY/);
  assert.doesNotMatch(JSON.stringify(elements['#findings']), /SHOULD_NEVER_SHOW/);
  elements['#clear'].handlers.click();
  assert.equal(elements['#env'].value, '');
  assert.equal(elements['#findings'].children.length, 0);
});
