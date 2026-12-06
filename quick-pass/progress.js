(() => {
  'use strict';

  const endpoint = 'https://api.github.com/repos/zyu-629/microeconomics-progress/contents/progress.json';
  const storageKey = 'microeconomics-quick-pass-progress-v2';
  const legacyKey = 'microeconomics-quick-pass-v1';
  const tokenKey = 'microeconomics-quick-pass-github-session';
  const get = id => document.getElementById(id);
  const validId = /^(?:202[456]|0|appendix)-[1-9][0-9]*$/;
  const validScope = /^(?:all|202[456]|0):(?:all|[1-9]|1[0-2])$/;
  const validToken = /^github_pat_[A-Za-z0-9_]{14,}$/;
  let onMerge = () => {};
  let token = '';
  let controller;
  let timeout;
  let syncing = false;
  let queued = false;
  let lastTime = 0;

  function read(storage, key) {
    try { return storage.getItem(key); } catch { return null; }
  }
  function store(storage, key, value) {
    try {
      if (value === null) storage.removeItem(key);
      else storage.setItem(key, value);
    } catch {}
  }
  function unpack(text) {
    try { return JSON.parse(text); } catch { return null; }
  }
  function empty() {
    return {version: 1, answers: {}, positions: {}};
  }
  function rows(input, pattern, max) {
    const records = {};
    for (const [key, entry] of Object.entries(input || {})) {
      if (!pattern.test(key) || !Array.isArray(entry)) continue;
      const [value, timestamp] = entry;
      if (!Number.isInteger(value) || value < 0 || value > max) continue;
      if (!Number.isSafeInteger(timestamp) || timestamp < 0) continue;
      records[key] = [value, timestamp];
    }
    return records;
  }
  function normalize(raw) {
    if (raw?.version !== 1) return empty();
    const state = {
      version: 1,
      answers: rows(raw.answers, validId, 3),
      positions: rows(raw.positions, validScope, 132),
    };
    if (Array.isArray(raw.active) && typeof raw.active[0] === 'string' &&
        validScope.test(raw.active[0]) && Number.isSafeInteger(raw.active[1]) && raw.active[1] >= 0) {
      state.active = [raw.active[0], raw.active[1]];
    }
    return state;
  }
  function migrate() {
    const previous = unpack(read(localStorage, legacyKey));
    return normalize({
      version: 1,
      answers: Object.fromEntries(Object.entries(previous?.answers || {}).map(([key, value]) => [key, [value, 0]])),
      positions: Object.fromEntries(Object.entries(previous?.position || {}).map(([key, value]) => [key, [value, 0]])),
    });
  }
  function newer(a, b) {
    return a[1] > b[1] || (a[1] === b[1] && a[0] > b[0]);
  }
  function mergeRows(local, remote) {
    const merged = {...remote};
    for (const [key, record] of Object.entries(local)) {
      if (!merged[key] || newer(record, merged[key])) merged[key] = record;
    }
    return merged;
  }
  function merge(local, remote) {
    const result = {
      version: 1,
      answers: mergeRows(local.answers, remote.answers),
      positions: mergeRows(local.positions, remote.positions),
    };
    if (local.active && (!remote.active || newer(local.active, remote.active))) result.active = local.active;
    else if (remote.active) result.active = remote.active;
    return result;
  }
  function sorted(records) {
    return Object.fromEntries(Object.entries(records).sort(([a], [b]) => a.localeCompare(b)));
  }
  function serialize(state) {
    return JSON.stringify({...state, answers: sorted(state.answers), positions: sorted(state.positions)});
  }
  function nextTime() {
    const timestamps = Object.values(state.answers).concat(Object.values(state.positions));
    if (state.active) timestamps.push(state.active);
    lastTime = Math.max(Date.now(), lastTime + 1, ...timestamps.map(([, t]) => t + 1));
    return lastTime;
  }
  function save() {
    store(localStorage, storageKey, serialize(state));
  }
  let state = normalize(unpack(read(localStorage, storageKey)) || migrate());

  function status(message, error = false) {
    const element = get('sync-status');
    element.textContent = message;
    element.toggleAttribute('data-error', error);
  }
  function updateConnection() {
    get('sync-form').hidden = Boolean(token);
    get('sync-connected').hidden = !token;
    get('sync-nav-label').textContent = token ? '同步已连接' : '设备同步';
  }
  function formatError(error) {
    if (error.status === 401) return '令牌失效或已过期，请退出连接后重新输入。';
    if (error.status === 403 || error.status === 404) return '无法访问进度仓库。请确认令牌只选中了 microeconomics-progress，并授予 Contents 读写权限。';
    if (error.status === 409 || error.status === 422) return '两台设备同时保存，稍后会重试。';
    return '暂时无法连接 GitHub。本机已保留进度，网络恢复后可继续同步。';
  }
  async function request(credential, signal, method = 'GET', body) {
    const headers = {
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + credential,
    };
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(endpoint, {method, headers, body: body && JSON.stringify(body), signal, cache: 'no-store'});
    if (!response.ok) throw Object.assign(new Error('GitHub API request failed'), {status: response.status});
    return response.json();
  }
  function decode(document) {
    const raw = unpack(new TextDecoder().decode(Uint8Array.from(atob(document.content.replace(/\s/g, '')), x => x.charCodeAt(0))));
    if (raw?.version !== 1) throw new Error('Unknown progress document');
    return normalize(raw);
  }
  function encode(value) {
    return btoa(String.fromCharCode(...new TextEncoder().encode(value)));
  }
  function schedule(delay = 1800) {
    if (!token) return;
    clearTimeout(timeout);
    timeout = setTimeout(() => sync(), delay);
  }
  async function sync(initial = false) {
    if (!token) return;
    if (syncing) {
      queued = true;
      return;
    }
    syncing = true;
    const credential = token;
    controller = new AbortController();
    const signal = controller.signal;
    const requestTimeout = setTimeout(() => controller?.abort(), 17000);
    status('正在合并两端的刷题进度…');
    try {
      for (let attempt = 0; ; attempt++) {
        const file = await request(credential, signal);
        if (token !== credential || signal.aborted) return;
        const remote = decode(file);
        const previous = serialize(state);
        const combined = merge(state, remote);
        const next = serialize(combined);
        state = combined;
        save();
        if (previous !== next || initial) onMerge(initial);
        try {
          if (next !== serialize(remote)) {
            await request(credential, signal, 'PUT', {message: 'Sync quick-pass progress', content: encode(next), sha: file.sha});
          }
          break;
        } catch (error) {
          if (![409, 422].includes(error.status) || attempt >= 2) throw error;
        }
      }
      if (credential !== token || signal.aborted) return;
      if (initial) store(sessionStorage, tokenKey, credential);
      status('已同步 ' + new Date().toLocaleTimeString('zh-CN', {hour: '2-digit', minute: '2-digit'}));
    } catch (error) {
      if (credential !== token) return;
      status(formatError(error), true);
      if (initial) {
        token = '';
        store(sessionStorage, tokenKey, null);
        updateConnection();
      }
    } finally {
      clearTimeout(requestTimeout);
      syncing = false;
      controller = undefined;
      if (queued) {
        queued = false;
        schedule();
      }
    }
  }
  function changed() {
    save();
    schedule();
  }
  window.studyProgress = {
    answers: () => Object.fromEntries(Object.entries(state.answers).map(([id, [val]]) => [id, val])),
    position: scope => state.positions[scope]?.[0] ?? 0,
    scope: () => state.active?.[0],
    recordAnswer(id, pick) {
      state.answers[id] = [pick, nextTime()];
      changed();
    },
    recordPosition(scope, index) {
      const stamp = nextTime();
      state.positions[scope] = [index, stamp];
      state.active = [scope, stamp];
      changed();
    },
    start(onChange) {
      onMerge = onChange;
      const dialog = get('sync-dialog');
      get('open-sync').onclick = () => dialog.showModal();
      get('close-sync').onclick = () => dialog.close();
      get('sync-now').onclick = () => sync(true);
      get('sync-disconnect').onclick = () => {
        token = '';
        controller?.abort();
        clearTimeout(timeout);
        store(sessionStorage, tokenKey, null);
        updateConnection();
        status('已退出连接。本机进度仍可使用。');
      };
      get('sync-form').addEventListener('submit', event => {
        event.preventDefault();
        const input = get('sync-token');
        const entered = input.value.trim();
        if (!validToken.test(entered)) {
          status('请输入以 github_pat_ 开头的细粒度令牌。', true);
          return;
        }
        token = entered;
        input.value = '';
        updateConnection();
        sync(true);
      });
      const saved = read(sessionStorage, tokenKey);
      if (saved && validToken.test(saved)) {
        token = saved;
        updateConnection();
        sync(true);
      }
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && token) schedule(150);
      });
      window.addEventListener('online', () => schedule(150));
      setInterval(() => {
        if (token && !document.hidden) sync();
      }, 30000);
    },
  };
})();
