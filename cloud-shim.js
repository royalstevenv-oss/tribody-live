/* Browser-native decryptor for the encrypted, read-only static mirror. */
(function () {
  'use strict';
  const originalFetch = window.fetch.bind(window);
  const strings = {
    zh: { title: 'TriBody 云端加密看板', unlock: '解锁查看', hint: '输入看板口令', wrong: '口令错误或镜像暂不可用', pill: '☁️ 云端镜像', clear: '🔒 清除本机缓存口令' },
    en: { title: 'TriBody Encrypted Cloud Dashboard', unlock: 'Unlock dashboard', hint: 'Enter dashboard passcode', wrong: 'Wrong passcode or mirror unavailable', pill: '☁️ Cloud mirror', clear: '🔒 Clear saved passcode' }
  };
  let cache = null, cloudDemoMode = false, unlockPromise, resolveUnlock;
  const ready = new Promise(resolve => { resolveUnlock = resolve; });
  const lang = () => (navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en';
  const t = key => strings[lang()][key];

  function overlay() {
    if (!document.body || document.getElementById('tribody-cloud-lock')) return;
    const style = document.createElement('style');
    style.textContent = '#tribody-cloud-lock{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:22px;background:rgba(3,12,18,.94);backdrop-filter:blur(18px);font:15px system-ui,-apple-system,sans-serif;color:#e9f4f5}#tribody-cloud-lock .box{width:min(410px,100%);box-sizing:border-box;padding:30px;border:1px solid rgba(129,208,207,.25);border-radius:22px;background:linear-gradient(145deg,#10232b,#09151c);box-shadow:0 24px 90px #0008}#tribody-cloud-lock h1{font-size:21px;margin:0 0 22px}#tribody-cloud-lock input,#tribody-cloud-lock button{width:100%;box-sizing:border-box;border-radius:12px;padding:13px 14px;font:inherit}#tribody-cloud-lock input{border:1px solid #45616a;background:#07141b;color:inherit;margin-bottom:12px}#tribody-cloud-lock button{border:0;background:#60d4c0;color:#062322;font-weight:700;cursor:pointer}#tribody-cloud-lock .error{min-height:1.4em;color:#ff9c91;margin:12px 0 0}#tribody-cloud-pill{position:fixed;z-index:10000;right:12px;bottom:12px;max-width:calc(100vw - 24px);padding:8px 11px;border:1px solid #ffffff22;border-radius:999px;background:#0b1820eF;color:#d8eeee;font:12px system-ui;box-shadow:0 4px 18px #0004}#tribody-cloud-pill button{margin-left:8px;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer}@media(prefers-color-scheme:light){#tribody-cloud-lock{background:#edf4f4ee;color:#10272a}#tribody-cloud-lock .box{background:#fff;border-color:#c6d9d9}#tribody-cloud-lock input{background:#f5fafa;color:#10272a}#tribody-cloud-pill{background:#fff;color:#10272a;border-color:#ccd}}';
    document.head.appendChild(style);
    const wrap = document.createElement('div'); wrap.id = 'tribody-cloud-lock';
    wrap.innerHTML = '<form class="box"><h1></h1><input type="password" autocomplete="current-password" required><button type="submit"></button><p class="error" role="alert"></p></form>';
    wrap.querySelector('h1').textContent = t('title'); wrap.querySelector('input').placeholder = t('hint'); wrap.querySelector('button').textContent = t('unlock');
    wrap.querySelector('form').addEventListener('submit', async event => {
      event.preventDefault(); const input = wrap.querySelector('input');
      try { await load(input.value); localStorage.setItem('tribody-cloud-key', input.value); unlockPromise = null; wrap.remove(); showPill(); resolveUnlock(); }
      catch { wrap.querySelector('.error').textContent = t('wrong'); input.select(); }
    });
    document.body.appendChild(wrap);
  }

  async function load(passcode) {
    const res = await originalFetch('./state.enc.json?t=' + Math.floor(Date.now() / 20000), { cache: 'no-store' });
    if (!res.ok) throw Error('mirror_fetch'); const env = await res.json();
    const decode = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passcode), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: decode(env.salt), iterations: env.iter, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const packed = decode(env.ct); const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(env.iv), tagLength: 128 }, key, packed);
    cache = JSON.parse(new TextDecoder().decode(plain)); return cache;
  }

  function showPill() {
    let pill = document.getElementById('tribody-cloud-pill'); if (!pill) { pill = document.createElement('div'); pill.id = 'tribody-cloud-pill'; document.body.appendChild(pill); }
    const stamp = new Date(cache.exported_at); const age = Math.max(0, Math.floor((Date.now() - stamp.getTime()) / 60000));
    const when = age < 1 ? (lang() === 'zh' ? '刚刚' : 'just now') : (lang() === 'zh' ? age + ' 分钟前' : age + 'm ago');
    pill.replaceChildren(document.createTextNode(t('pill') + ' · ' + when)); const button = document.createElement('button'); button.textContent = t('clear');
    button.onclick = () => { localStorage.removeItem('tribody-cloud-key'); location.reload(); }; pill.appendChild(button);
  }
  function selected(obj) { return cloudDemoMode ? (obj.demo_state || obj) : (obj.state || obj); }
  function response(value, status) { return new Response(JSON.stringify(value), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }); }

  window.fetch = async function (input, init) {
    const reqUrl = typeof input === 'string' || input instanceof URL ? String(input) : input.url;
    const url = new URL(reqUrl, location.href); const path = url.pathname;
    if (!path.includes('/api/')) return originalFetch(input, init);
    const method = ((init && init.method) || (input instanceof Request && input.method) || 'GET').toUpperCase();
    if (method !== 'GET' && path.endsWith('/api/demo/toggle')) { cloudDemoMode = !cloudDemoMode; return response({ ok: true, demo_mode: cloudDemoMode }); }
    if (method !== 'GET') return response({ ok: false, error: 'read_only_cloud_mirror' }, 403);
    await ready; const data = cache || {}; const q = url.searchParams;
    const useDemo = q.has('demo') ? q.get('demo') === '1' : cloudDemoMode;
    const state = useDemo ? (data.demo_state || data.state || {}) : (data.state || {});
    if (path.endsWith('/api/health')) return response({ ok: true, demo_mode: cloudDemoMode, read_only_client: true, server_time: data.exported_at });
    if (path.endsWith('/api/state')) return response(state);
    if (path.endsWith('/api/orbit')) return response(state.orbit || {});
    if (path.endsWith('/api/tokens')) return response((useDemo ? data.demo_tokens_by_days : data.tokens_by_days)?.[q.get('days') || '7'] || {});
    if (path.endsWith('/api/tasks/detail')) {
      const rows = useDemo ? data.demo_task_details : data.task_details; const id = q.get('task_id');
      const row = (rows || []).find(item => item && (item.task?.task_id === id || item.task_id === id));
      return row ? response(row) : response({ ok: false, error: 'task_not_found' }, 404);
    }
    if (path.endsWith('/api/remote-info')) return response({ lan_enabled: false, read_only_client: true, host: 'github-pages', port: 443, local_url: location.origin, lan_ips: [], urls: [], orbit_urls: [] });
    return response({ error: 'not_found' }, 404);
  };

  function start() {
    overlay(); let key = '';
    if (location.hash.startsWith('#key=')) { key = decodeURIComponent(location.hash.slice(5)); history.replaceState(null, '', location.pathname + location.search); }
    else key = localStorage.getItem('tribody-cloud-key') || '';
    if (key) load(key).then(() => { localStorage.setItem('tribody-cloud-key', key); document.getElementById('tribody-cloud-lock')?.remove(); showPill(); resolveUnlock(); }).catch(() => { localStorage.removeItem('tribody-cloud-key'); overlay(); });
    document.addEventListener('visibilitychange', async () => { if (!document.hidden && cache) { try { await load(localStorage.getItem('tribody-cloud-key') || key); showPill(); } catch {} } });
    setInterval(async () => { if (!document.hidden && cache) { try { await load(localStorage.getItem('tribody-cloud-key') || key); showPill(); } catch {} } }, 20000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
