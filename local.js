// Runs the apps without an account: everything is kept in this browser, on this device.
(() => {
  const PRE = 'app:' + (document.documentElement.dataset.app || '') + ':';
  const subs = {};
  const read = p => { const v = localStorage.getItem(PRE + p); return v ? JSON.parse(v) : {}; };
  const write = (p, o) => { localStorage.setItem(PRE + p, JSON.stringify(o)); tell(p); };
  const snap = p => { const o = read(p); return { metadata: { fromCache: false }, docs: Object.keys(o).map(id => ({ id, exists: true, data: () => o[id] })) }; };
  const tell = p => (subs[p] || []).forEach(f => setTimeout(() => f(snap(p))));
  addEventListener('storage', e => { if (e.key?.startsWith(PRE)) tell(e.key.slice(PRE.length)); });
  const db = { collection: p => ({
    doc: id => ({
      get: async () => { const o = read(p); return { id, exists: id in o, data: () => o[id] }; },
      set: async v => { const o = read(p); o[id] = v; write(p, o); },
      delete: async () => { const o = read(p); delete o[id]; write(p, o); }
    }),
    get: async () => snap(p),
    onSnapshot: f => { (subs[p] ??= []).push(f); setTimeout(() => f(snap(p))); return () => { subs[p] = subs[p].filter(x => x !== f); }; }
  }) };
  const save = async ({ filename, data }) => {
    const a = document.createElement('a'), u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
    a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  };
  window.claude = { use: async n => ({ db, user: { id: async () => 'me' }, downloads: { save } })[n] || null };
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js').catch(() => {});

  // Diary backup: entries live only on this device, so let people keep a copy
  const box = document.getElementById('backup');
  if (box) {
    const P = 'data/users/me', msg = t => { box.querySelector('p').textContent = t; };
    box.querySelector('#bk-save').onclick = () => {
      save({ filename: 'diary-backup.json', data: new Blob([JSON.stringify({ app: 'my-daily-diary', entries: read(P) }, null, 1)], { type: 'application/json' }) });
      msg('Backup file saved. Keep it somewhere safe.');
    };
    box.querySelector('#bk-file').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try {
        const j = JSON.parse(await f.text()); if (j.app !== 'my-daily-diary') throw 0;
        const o = read(P); let n = 0;
        for (const [k, v] of Object.entries(j.entries)) {
          if (!/^\d{4}-\d\d-\d\d(_[a-z0-9]+)?$/.test(k) || typeof v?.text !== 'string') continue;
          if (!o[k] || String(v.updated || '') > String(o[k].updated || '')) { o[k] = v; n++; }
        }
        write(P, o); msg(n ? `Restored ${n} ${n === 1 ? 'entry' : 'entries'}.` : 'Everything in that backup is already here.');
      } catch { msg('That file is not a diary backup.'); }
    };
  }
})();
