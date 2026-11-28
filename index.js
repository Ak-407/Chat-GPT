import { calculate, checklist, summarize } from './writing.js';

const el = (id) => document.getElementById(id);
const prefix = 'amaan.enquire.thread.';
const threads = new Map();
const id = () => crypto.randomUUID();
let active,
  worker = null,
  ready = false,
  loading = false,
  request = null;
let storageOK = true;
function notice(message) {
  el('status').textContent = message;
}
function fresh() {
  return { id: id(), messages: [], updated: Date.now() };
}
function parse(value) {
  try {
    const t = JSON.parse(value);
    if (!t || typeof t.id !== 'string' || !Array.isArray(t.messages)) return null;
    t.messages = t.messages.filter(
      (m) =>
        typeof m.id === 'string' &&
        typeof m.text === 'string' &&
        ['user', 'assistant'].includes(m.role),
    );
    return t;
  } catch {
    return null;
  }
}
try {
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const entry = parse(localStorage.getItem(key));
    if (entry && key === prefix + entry.id) threads.set(entry.id, entry);
  }
} catch {
  storageOK = false;
}
function ordered() {
  return Array.from(threads.values()).sort((a, b) => b.updated - a.updated);
}
active = ordered()[0] || fresh();
function title(t) {
  const label =
    t.messages
      .find((m) => m.role === 'user')
      ?.text.trim()
      .replace(/\s+/gu, ' ') || 'New conversation';
  return Array.from(label).length > 48 ? Array.from(label).slice(0, 47).join('') + '…' : label;
}
function save(t) {
  t.updated = Date.now();
  try {
    const existing = parse(localStorage.getItem(prefix + t.id));
    if (existing) {
      const messages = new Map([...existing.messages, ...t.messages].map((m) => [m.id, m]));
      t.messages = Array.from(messages.values()).sort((a, b) => a.time - b.time);
    }
    localStorage.setItem(prefix + t.id, JSON.stringify(t));
    storageOK = true;
  } catch {
    storageOK = false;
  }
  threads.set(t.id, t);
}
function append(t, role, text) {
  t.messages.push({ id: id(), role, text, time: Date.now() });
  save(t);
}
function piece(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
function messageNode(role, text, partial = false) {
  const item = document.createElement('article');
  item.className = 'message';
  item.dataset.author = role;
  item.append(
    piece('strong', 'message-label', role === 'user' ? 'You' : 'Enquire'),
    piece('div', 'message-text', text),
  );
  if (partial) item.id = 'partial-answer';
  return item;
}
function controls() {
  const chat = el('mode').value === 'chat';
  el('model-info').hidden = !chat || ready;
  el('enable-ai').disabled = loading;
  el('stop').hidden = !(loading || request);
  const prompt = el('prompt').value.trim();
  el('send').disabled = !prompt || (chat && (!!request || (!ready && calculate(prompt) === null)));
  el('export').disabled = !active.messages.length;
  el('delete-chat').disabled = !active.messages.length;
  el('prompt').maxLength = chat ? 3000 : 16000;
}
function render() {
  el('thread-title').textContent = title(active);
  const history = el('threads');
  history.replaceChildren();
  for (const t of ordered()) {
    const b = piece('button', 'thread', title(t));
    b.type = 'button';
    if (active.id === t.id) b.setAttribute('aria-current', 'true');
    b.onclick = () => {
      active = t;
      render();
      if (!loading && !request) notice('');
    };
    history.append(b);
  }
  const log = el('messages');
  log.replaceChildren(...active.messages.map((m) => messageNode(m.role, m.text)));
  if (request?.thread.id === active.id && request.text)
    log.append(messageNode('assistant', request.text, true));
  el('welcome').hidden = active.messages.length > 0;
  log.scrollTop = log.scrollHeight;
  controls();
}
function terminate() {
  worker?.terminate();
  worker = null;
  loading = false;
  ready = false;
}
function workerFailed(stage) {
  terminate();
  request = null;
  render();
  notice(
    stage === 'load'
      ? 'The model could not load. Check your connection or device storage. Summary and Checklist still work.'
      : 'The local model stopped. You can enable it again or use the writing tools.',
  );
}
el('enable-ai').onclick = () => {
  if (worker || loading) return;
  loading = true;
  controls();
  notice('Loading the local model…');
  try {
    const current = (worker = new Worker(new URL('./model-worker.js', import.meta.url), {
      type: 'module',
    }));
    current.onerror = (e) => {
      e.preventDefault();
      if (worker === current) workerFailed(loading ? 'load' : 'generate');
    };
    current.onmessage = ({ data }) => {
      if (worker !== current) return;
      if (data.type === 'progress') notice('Downloading model · ' + data.percent + '%');
      if (data.type === 'ready') {
        ready = true;
        loading = false;
        controls();
        notice('Local AI is ready.');
      }
      if (data.type === 'failed') workerFailed(data.stage);
      if (data.type === 'token' && request) {
        request.text += data.text;
        if (request.thread.id === active.id) {
          const log = el('messages');
          let partial = el('partial-answer');
          if (!partial) {
            partial = messageNode('assistant', '', true);
            log.append(partial);
          }
          partial.querySelector('.message-text').textContent = request.text;
          log.scrollTop = log.scrollHeight;
        }
      }
      if (data.type === 'done' && request) {
        append(request.thread, 'assistant', data.text);
        request = null;
        render();
        notice(
          storageOK ? 'Response complete.' : 'Response complete. Export to keep it on this device.',
        );
      }
    };
    current.postMessage({ type: 'load' });
  } catch {
    workerFailed('load');
  }
};
el('stop').onclick = () => {
  if (request?.text) append(request.thread, 'assistant', request.text);
  terminate();
  request = null;
  render();
  notice('Stopped. Enable local AI to start it again.');
};
el('composer').onsubmit = (e) => {
  e.preventDefault();
  const input = el('prompt'),
    value = input.value.trim(),
    mode = el('mode').value;
  if (!value) return;
  if (value.length > input.maxLength) {
    notice('Shorten the text for this mode.');
    return;
  }
  const calculation = mode === 'chat' ? calculate(value) : null;
  if (mode === 'chat' && (request || (!ready && calculation === null))) {
    notice('Enable local AI and wait until it is ready.');
    return;
  }
  append(active, 'user', value);
  input.value = '';
  if (calculation !== null) {
    append(active, 'assistant', calculation);
    notice(storageOK ? 'Calculated on this device.' : 'Calculated. Export to keep a copy.');
  } else if (mode === 'chat') {
    request = { thread: active, text: '' };
    // Only replay complete exchanges. A cancelled answer can leave a user message behind.
    const messages = [];
    const previous = active.messages.slice(0, -1);
    for (let i = previous.length - 1; i > 0 && messages.length < 4; i--) {
      if (previous[i].role === 'assistant' && previous[i - 1].role === 'user') {
        messages.unshift(
          { role: 'user', content: previous[i - 1].text.slice(-750) },
          { role: 'assistant', content: previous[i].text.slice(-750) },
        );
        i--;
      }
    }
    messages.push({ role: 'user', content: value });
    worker.postMessage({ type: 'generate', messages });
    notice('Generating on this device…');
  } else {
    const reply = mode === 'summary' ? summarize(value) : checklist(value);
    append(active, 'assistant', reply || 'Add at least one line of text.');
    notice(
      storageOK
        ? mode === 'summary'
          ? 'Summary extracted from your text.'
          : 'Checklist created.'
        : 'Export this conversation to keep a copy.',
    );
  }
  render();
  input.focus();
};
el('prompt').addEventListener('input', controls);
el('prompt').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) {
    e.preventDefault();
    el('composer').requestSubmit();
  }
});
el('mode').onchange = () => {
  controls();
  if (!request && !loading) notice('');
};
el('new-chat').onclick = () => {
  if (active.messages.length) active = fresh();
  el('prompt').value = '';
  render();
  el('prompt').focus();
};
el('export').onclick = () => {
  const data = active.messages
    .map((m) => (m.role === 'user' ? 'You' : 'Enquire') + '\n' + m.text)
    .join('\n\n');
  const url = URL.createObjectURL(
    new Blob([title(active) + '\n\n' + data], { type: 'text/plain;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'enquire-conversation.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
el('delete-chat').onclick = () => {
  if (!active.messages.length || !window.confirm('Delete this conversation from this device?'))
    return;
  if (request?.thread.id === active.id) {
    terminate();
    request = null;
  }
  try {
    localStorage.removeItem(prefix + active.id);
  } catch {
    if (storageOK) {
      notice('This conversation could not be deleted from storage.');
      return;
    }
  }
  threads.delete(active.id);
  active = ordered()[0] || fresh();
  render();
  notice('Conversation deleted.');
};
window.addEventListener('storage', (event) => {
  if (event.key === null) {
    if (request) {
      terminate();
      request = null;
    }
    threads.clear();
    active = fresh();
    render();
    return;
  }
  if (!event.key?.startsWith(prefix)) return;
  const key = event.key.slice(prefix.length),
    updated = parse(event.newValue);
  if (updated) threads.set(key, updated);
  else threads.delete(key);
  if (request?.thread.id === key) {
    if (updated) request.thread = updated;
    else {
      terminate();
      request = null;
    }
  }
  if (active.id === key) active = updated || ordered()[0] || fresh();
  render();
});
el('model-size').textContent = 'about 184 MB plus runtime';
render();
