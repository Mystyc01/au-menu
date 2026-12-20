// Stockage local d'abord (l'appli marche hors ligne), puis synchronisation
// avec Supabase quand un compte est configuré. Dernière modification gagnante.
import { CONFIG } from './config.js';

export const COLS = ['recipes','plan','shop','prefs','stock'];
const KEY = 'aumenu-data-v2', CFGKEY = 'aumenu-cfg';
const here = () => location.origin + location.pathname;
const SB_URL ='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';

export function createStore(onChange){
  let db = load();
  let sb = null, user = null, channel = null, pushT = 0, busy = false;
  const st = { status: 'local', at: db.lastSync || 0, error: '', email: '', recovery: false };

  function load(){
    try{ const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if(o && o.cols) return o }catch{}
    const o = { cols: Object.fromEntries(COLS.map(c=>[c,{}])), pending: [], lastPull: null, lastSync: 0, owner: null };
    // reprise des données de la première version (claude.ai) si présentes sur cet appareil
    try{ const old = JSON.parse(localStorage.getItem('aumenu-v1') || 'null');
      if(old) COLS.forEach(c=>Object.entries(old[c]||{}).forEach(([id,v])=>{ o.cols[c][id] = { data:v, u:Date.now(), d:false }; o.pending.push(c+'/'+id) })) }catch{}
    return o;
  }
  function save(){ try{ localStorage.setItem(KEY, JSON.stringify(db)) }catch(e){ console.warn(e) } }
  const emit = () => onChange && onChange();

  function view(c){ const o = {}; for(const [id,v] of Object.entries(db.cols[c]||{})) if(!v.d) o[id] = v.data; return o }
  function write(c,id,data,del){
    db.cols[c] = db.cols[c] || {};
    db.cols[c][id] = { data: del ? null : data, u: Date.now(), d: !!del };
    const k = c+'/'+id; if(!db.pending.includes(k)) db.pending.push(k);
    save(); emit(); schedulePush();
  }

  // ---------- Supabase ----------
  function cfg(){ try{ const o = JSON.parse(localStorage.getItem(CFGKEY) || 'null'); if(o?.url && o?.key) return o }catch{}
    return CONFIG.supabaseUrl && CONFIG.supabaseKey ? { url: CONFIG.supabaseUrl, key: CONFIG.supabaseKey } : null }
  function loadLib(){ return window.supabase ? Promise.resolve() : new Promise((ok,ko)=>{ const s=document.createElement('script'); s.src=SB_URL; s.onload=ok; s.onerror=()=>ko(new Error('Bibliothèque Supabase introuvable (pas de réseau ?)')); document.head.appendChild(s) }) }

  async function connect(){
    const c = cfg(); if(!c){ st.status='local'; emit(); return }
    try{
      await loadLib();
      sb = window.supabase.createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
      sb.auth.onAuthStateChange((ev, session)=>{ if(ev === 'PASSWORD_RECOVERY'){ st.recovery = true; emit() } setUser(session?.user || null) });
      const { data } = await sb.auth.getSession();
      await setUser(data.session?.user || null);
    }catch(e){ st.status='erreur'; st.error=e.message||String(e); emit() }
  }
  async function setUser(u){
    if((u?.id||null) === (user?.id||null) && st.status !== 'local' && st.status !== 'erreur') return;
    user = u; st.email = u?.email || '';
    if(channel){ sb.removeChannel(channel); channel = null }
    if(!u){ st.status = 'deconnecte'; emit(); return }
    if(db.owner && db.owner !== u.id){ // un autre compte se connecte sur cet appareil : on repart de zéro
      db.cols = Object.fromEntries(COLS.map(c=>[c,{}])); db.pending = []; db.lastPull = null;
    }
    if(db.owner !== u.id){ // premier passage de ce compte sur cet appareil : tout envoyer, tout relire
      db.owner = u.id; db.lastPull = null;
      db.pending = [...new Set([...db.pending, ...COLS.flatMap(c=>Object.keys(db.cols[c]||{}).map(id=>c+'/'+id))])];
      save();
    }
    channel = sb.channel('items-'+u.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: 'user_id=eq.'+u.id }, p => { if(p.new && p.new.col) { merge([p.new]); save(); emit() } })
      .subscribe();
    await syncNow();
  }
  function merge(rows){
    let n = 0;
    for(const r of rows){
      if(!COLS.includes(r.col)) continue;
      const u = Date.parse(r.updated_at) || 0, cur = db.cols[r.col][r.id];
      if(!cur || u > cur.u){ db.cols[r.col][r.id] = { data: r.deleted ? null : r.data, u, d: !!r.deleted }; db.pending = db.pending.filter(k=>k !== r.col+'/'+r.id); n++ }
    }
    return n;
  }
  async function pull(){
    let from = 0; const size = 1000; let max = db.lastPull;
    for(;;){
      let q = sb.from('items').select('col,id,data,deleted,updated_at').order('updated_at', { ascending: true }).range(from, from+size-1);
      if(db.lastPull) q = q.gt('updated_at', db.lastPull);
      const { data, error } = await q; if(error) throw error;
      merge(data); data.forEach(r=>{ if(!max || r.updated_at > max) max = r.updated_at });
      if(data.length < size) break; from += size;
    }
    db.lastPull = max;
  }
  async function push(){
    const keys = [...db.pending]; if(!keys.length) return;
    for(let i=0;i<keys.length;i+=200){
      const rows = keys.slice(i,i+200).map(k=>{ const [c,...rest] = k.split('/'), id = rest.join('/'), v = db.cols[c]?.[id];
        return v && { user_id: user.id, col: c, id, data: v.d ? null : v.data, deleted: !!v.d, updated_at: new Date(v.u).toISOString() } }).filter(Boolean);
      const { error } = await sb.from('items').upsert(rows, { onConflict: 'user_id,col,id' });
      if(error) throw error;
      const done = new Set(keys.slice(i,i+200)); db.pending = db.pending.filter(k=>!done.has(k));
    }
  }
  async function syncNow(){
    if(!sb || !user || busy) return; if(!navigator.onLine){ st.status='horsligne'; emit(); return }
    busy = true; st.status = 'sync'; emit();
    try{ await push(); await pull(); st.status='ok'; st.error=''; st.at = db.lastSync = Date.now() }
    catch(e){ console.warn(e); st.status='erreur'; st.error = e.message || String(e) }
    busy = false; save(); emit();
  }
  function schedulePush(){ if(!sb || !user) return; clearTimeout(pushT); pushT = setTimeout(syncNow, 800) }

  addEventListener('online', ()=>syncNow());
  addEventListener('offline', ()=>{ if(user){ st.status='horsligne'; emit() } });
  document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='visible' && user) syncNow() });

  return {
    get(c){ return view(c) },
    set(c,id,o){ write(c,id,o,false) },
    del(c,id){ write(c,id,null,true) },
    status: st,
    pendingCount: () => db.pending.length,
    configured: () => !!cfg(),
    cfg,
    connect,
    syncNow,
    async saveCfg(url,key){ localStorage.setItem(CFGKEY, JSON.stringify({ url: url.trim().replace(/\/$/,''), key: key.trim() })); location.reload() },
    clearCfg(){ localStorage.removeItem(CFGKEY); location.reload() },
    ready: () => !!sb,
    hadUser: () => !!db.owner,
    async signIn(email, password){ const { error } = await sb.auth.signInWithPassword({ email, password }); if(error) throw error },
    // renvoie true si le compte est actif tout de suite, false s'il faut confirmer l'adresse par e-mail
    async signUp(email, password){ const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: here() } }); if(error) throw error;
      if(data.user && Array.isArray(data.user.identities) && !data.user.identities.length) throw new Error('User already registered');
      return !!data.session },
    async resetPassword(email){ const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: here() }); if(error) throw error },
    async sendLink(email){ const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: here(), shouldCreateUser: false } }); if(error) throw error },
    async setPassword(password){ const { error } = await sb.auth.updateUser({ password }); if(error) throw error; st.recovery = false; emit() },
    endRecovery(){ st.recovery = false; emit() },
    async logout(){ await sb.auth.signOut(); st.status='deconnecte'; st.email=''; emit() },
    exportAll(){ return Object.fromEntries(COLS.map(c=>[c,view(c)])) }
  };
}
