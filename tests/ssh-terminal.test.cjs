const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

function openTerminal() {
  const messages = [];
  const attributes = new Map();
  let beforeInput;
  let onKey;
  let onData;
  const window = { ReactNativeWebView: { postMessage: value => messages.push(JSON.parse(value)) } };
  class Terminal {
    cols = 80;
    rows = 24;
    textarea = {
      setAttribute: (name, value) => attributes.set(name, value),
      addEventListener: (name, callback) => {
        assert.equal(name, 'beforeinput');
        beforeInput = callback;
      },
    };
    loadAddon() {}
    open() {}
    onResize() {}
    onSelectionChange() {}
    attachCustomKeyEventHandler(callback) { onKey = callback; }
    onData(callback) { onData = callback; }
    paste(data) { onData(data); }
  }
  const html = readFileSync(require.resolve('../src/components/ssh.terminal'), 'utf8');
  const [, script] = html.match(/<script>([\s\S]*?)<\/script>/);
  runInNewContext(script, {
    window,
    Terminal,
    document: { getElementById: () => ({}) },
    FitAddon: { FitAddon: class { fit() {} } },
    ResizeObserver: class { observe() {} },
  });
  return { attributes, beforeInput, onData, onKey, messages, terminal: window.nexo };
}

test('la terminal pide un teclado sin sugerencias y conserva la escritura normal', () => {
  const { attributes, onData, messages } = openTerminal();
  assert.equal(attributes.get('autocomplete'), 'off');
  assert.equal(attributes.get('enterkeyhint'), 'enter');
  onData('ñ🙂');
  assert.deepEqual(messages.at(-1), { type: 'input', data: 'ñ🙂' });
});

test('la entrada directa del IME se envía al escribir y las teclas físicas siguen en xterm', () => {
  const { beforeInput, onKey, messages } = openTerminal();
  assert.equal(onKey({ type: 'keydown', keyCode: 229, isComposing: false }), false);
  assert.equal(onKey({ type: 'keydown', keyCode: 229, isComposing: true }), true);
  assert.equal(onKey({ type: 'keydown', keyCode: 13, isComposing: false }), true);
  let cancelled = 0;
  beforeInput({ inputType: 'insertText', data: 'ñ🙂', cancelable: true, preventDefault: () => cancelled++ });
  assert.equal(cancelled, 1);
  assert.deepEqual(messages.at(-1), { type: 'input', data: 'ñ🙂' });
});

test('Intro y Retroceso por beforeinput se envían una vez sin intervenir en la composición', () => {
  const { beforeInput, messages } = openTerminal();
  const expected = [
    ['deleteContentBackward', '\x7f'],
    ['insertParagraph', '\r'],
    ['insertLineBreak', '\r'],
  ];
  let cancelled = 0;
  const preventDefault = () => cancelled++;
  for (const [inputType, data] of expected) {
    beforeInput({ inputType, cancelable: true, isComposing: false, preventDefault });
    assert.deepEqual(messages.at(-1), { type: 'input', data });
    beforeInput({ inputType, cancelable: true, isComposing: true, preventDefault });
    beforeInput({ inputType, cancelable: false, isComposing: false, preventDefault });
  }
  assert.equal(cancelled, expected.length);
  assert.deepEqual(messages.filter(m => m.type === 'input').map(m => m.data), expected.map(([, data]) => data));
});

test('el pegado de la barra se distingue de la entrada de teclado', () => {
  const { terminal, onData, messages } = openTerminal();
  terminal.paste('c');
  onData('c');
  assert.deepEqual(messages.slice(-2), [
    { type: 'paste', data: 'c' },
    { type: 'input', data: 'c' },
  ]);
});
