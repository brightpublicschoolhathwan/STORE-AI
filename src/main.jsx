import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Gamepad2, Search, Upload, ShieldCheck, Download, Menu, X, Plus, Check, XCircle, LogIn, LogOut, ArrowUpRight } from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import './style.css';

const seed = [
  { id:'demo-1', title:'Neon Drift', category:'Racing', version:'1.0', description:'A sample arcade racing game. Demo listing only.', icon:'🏎️', downloads:1240, status:'approved', sample:true },
  { id:'demo-2', title:'Pixel Quest', category:'Adventure', version:'1.2', description:'Explore a colorful pixel world. Demo listing only.', icon:'🧙', downloads:860, status:'approved', sample:true },
  { id:'demo-3', title:'Galaxy Defender', category:'Arcade', version:'1.0', description:'Defend the galaxy in this sample listing.', icon:'🚀', downloads:520, status:'approved', sample:true }
];

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [games, setGames] = useState(seed);
  const [tab, setTab] = useState('discover');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('signin');
  const [auth, setAuth] = useState({ email:'', password:'', displayName:'' });
  const [form, setForm] = useState({ title:'', category:'Action', version:'1.0', description:'', icon:'🎮', url:'' });
  const [busy, setBusy] = useState(false);

  const ping = (message) => setNotice(message);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!isSupabaseConfigured) { setGames(seed); return; }
      const { data: authData } = await supabase.auth.getSession();
      const current = authData.session;
      if (current) {
        const { data: profileData } = await supabase.from('profiles').select('display_name,role').eq('id', current.user.id).maybeSingle();
        if (active) setProfile(profileData || null);
      } else if (active) setProfile(null);
      let request = supabase.from('games').select('*').order('created_at', { ascending:false });
      if (!current || profile?.role !== 'admin') request = request.eq('status', 'approved');
      const { data, error } = await request;
      if (!active) return;
      if (error) { ping('Could not load online games: ' + error.message); return; }
      setGames([ ...seed, ...(data || []).map(g => ({...g, sample:false})) ]);
    }
    load();
    return () => { active = false; };
  }, [session, profile?.role]);

  const approved = games.filter(g => g.status === 'approved');
  const filtered = useMemo(() => approved.filter(g => (category === 'All' || g.category === category) && g.title.toLowerCase().includes(query.toLowerCase())), [games, category, query]);
  const signIn = async (event) => {
    event.preventDefault();
    if (!isSupabaseConfigured) return ping('Supabase is not configured yet. Add the two VITE_SUPABASE values to your hosting settings.');
    setBusy(true);
    const result = authMode === 'signup'
      ? await supabase.auth.signUp({ email:auth.email, password:auth.password, options:{ data:{ display_name:auth.displayName || 'Player' } } })
      : await supabase.auth.signInWithPassword({ email:auth.email, password:auth.password });
    setBusy(false);
    if (result.error) return ping(result.error.message);
    if (authMode === 'signup' && !result.data.session) ping('Account created. Check your email to confirm, then sign in.');
    else ping('You are signed in.');
    setAuthOpen(false);
    setAuth({ email:'', password:'', displayName:'' });
  };
  const signOut = async () => {
    await supabase.auth.signOut();
    setProfile(null); setTab('discover'); setSelected(null); ping('Signed out.');
  };
  const submit = async (event) => {
    event.preventDefault();
    if (!session) { setAuthMode('signin'); setAuthOpen(true); return ping('Sign in first to submit a game.'); }
    if (!form.title.trim() || !form.url.trim()) return ping('Game name and download URL are required.');
    setBusy(true);
    const { error } = await supabase.from('games').insert({
      owner_id:session.user.id, title:form.title.trim(), category:form.category, version:form.version || '1.0',
      description:form.description, icon:form.icon || '🎮', external_download_url:form.url.trim(), status:'pending', downloads:0
    });
    setBusy(false);
    if (error) return ping(error.message);
    setForm({ title:'', category:'Action', version:'1.0', description:'', icon:'🎮', url:'' });
    ping('Submitted for admin review. It will appear after approval.');
    await refreshGames();
  };
  async function refreshGames() {
    if (!isSupabaseConfigured) return;
    const isAdmin = profile?.role === 'admin';
    let request = supabase.from('games').select('*').order('created_at', {ascending:false});
    if (!isAdmin) request = request.eq('status','approved');
    const { data, error } = await request;
    if (!error) setGames([...seed, ...(data || []).map(g => ({...g, sample:false}))]);
  }
  const decide = async (game, status) => {
    if (!session || profile?.role !== 'admin') return ping('Admin permission required.');
    const { error } = await supabase.from('games').update({status}).eq('id',game.id);
    if (error) return ping(error.message);
    ping(status === 'approved' ? 'Game approved and published.' : 'Submission rejected.');
    await refreshGames();
  };
  const download = async (game) => {
    if (game.sample) return ping('This sample listing has no download file attached.');
    let url = game.external_download_url;
    if (game.file_path) {
      const { data, error } = await supabase.storage.from('game-builds').createSignedUrl(game.file_path, 60);
      if (error) return ping(error.message);
      url = data.signedUrl;
    }
    if (!url) return ping('No download file is attached to this listing.');
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return <>
    <header>
      <div className="brand" onClick={() => {setTab('discover');setSelected(null)}}><span className="brandmark"><Gamepad2/></span><span>STORE <b>AI</b><small>GAMES, DISCOVERED.</small></span></div>
      <nav>
        <button className={tab==='discover'?'active':''} onClick={() => {setTab('discover');setSelected(null)}}>Discover</button>
        <button className={tab==='developer'?'active':''} onClick={() => setTab('developer')}>Publish a game</button>
        <button className={tab==='admin'?'active':''} onClick={() => {setTab('admin');if(!session){setAuthMode('signin');setAuthOpen(true)}}}>Admin</button>
      </nav>
      <div className="header-actions">
        {session ? <button onClick={signOut}><LogOut size={16}/> Sign out</button> : <button onClick={() => {setAuthMode('signin');setAuthOpen(true)}}><LogIn size={16}/> Sign in</button>}
        <button className="mobile-menu" onClick={() => setTab(tab==='discover'?'developer':'discover')}><Menu/></button>
      </div>
    </header>
    <main>
      {!isSupabaseConfigured && <div className="noticebar"><ShieldCheck/> Preview mode: add Supabase URL and publishable key in hosting environment settings to enable accounts and shared game listings.</div>}
      {selected ? <section className="detail"><button className="back" onClick={() => setSelected(null)}>← Back to store</button><div className="detailhero"><div className="bigicon">{selected.icon}</div><div><span className="eyebrow">{selected.category} · Version {selected.version}</span><h1>{selected.title}</h1><p>{selected.description}</p><button className="primary" onClick={() => download(selected)}><Download size={17}/> Download game</button></div></div><p className="muted">Only download games from developers you trust. STORE AI reviews submissions but cannot guarantee every file is safe.</p></section>
      : tab==='discover' ? <>
        <section className="hero"><div className="hero-copy"><span className="eyebrow"><span className="live-dot"></span> YOUR NEXT FAVORITE GAME</span><h1>Play beyond<br/><em>the ordinary.</em></h1><p>Discover independent games. Meet new creators. Your next adventure starts here.</p><button className="primary" onClick={() => setTab('developer')}>Publish your game <ArrowUpRight size={17}/></button></div><div className="hero-art"><div className="orb">🎮</div><span className="float f1">✦ NEW WORLDS</span><span className="float f2">LEVEL UP ↗</span></div></section>
        <section className="toolbar"><div><span className="eyebrow">THE COLLECTION</span><h2>Explore games</h2></div><div className="search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search games..."/></div></section>
        <div className="chips">{['All','Action','Adventure','Racing','Arcade','Puzzle','Strategy'].map(c=><button className={category===c?'chosen':''} onClick={()=>setCategory(c)} key={c}>{c}</button>)}</div>
        <div className="gamegrid">{filtered.map(g=><article className="gamecard" key={g.id}><div className="gameicon">{g.icon}</div><div className="gameinfo"><span className="eyebrow">{g.category}</span><h3>{g.title}</h3><p>{g.description}</p><div className="gamefoot"><span><Download size={13}/> {(g.downloads || 0).toLocaleString()}</span><button onClick={() => setSelected(g)}>View game <ArrowUpRight size={14}/></button></div></div></article>)}</div>
        {filtered.length===0 && <div className="empty">No games found. Try another search or category.</div>}
        <div className="noticebar"><ShieldCheck/> Every developer submission is reviewed by an admin before it is published.</div>
      </> : tab==='developer' ? <section className="formpage"><span className="eyebrow">CREATOR PORTAL</span><h1>Share your game<br/><em>with the world.</em></h1><p className="muted">Sign in and submit your game for review. Approved games appear in the public store.</p>
        <form className="submitform" onSubmit={submit}>
          <label>Game title<input value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="e.g. Shadow Runner" required/></label>
          <div className="two"><label>Category<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{['Action','Adventure','Racing','Arcade','Puzzle','Strategy','Simulation','Sports'].map(c=><option key={c}>{c}</option>)}</select></label><label>Version<input value={form.version} onChange={e=>setForm({...form,version:e.target.value})}/></label></div>
          <label>Game icon (emoji)<input value={form.icon} onChange={e=>setForm({...form,icon:e.target.value})}/></label>
          <label>Description<textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Tell players about your game..."/></label>
          <label>Download URL<input type="url" value={form.url} onChange={e=>setForm({...form,url:e.target.value})} placeholder="https://..." required/></label>
          <p className="hint">This version accepts a hosted download URL. Direct APK upload and malware scanning are not enabled yet.</p>
          <button className="primary" type="submit" disabled={busy}><Upload size={17}/> {busy?'Submitting...':'Submit for approval'}</button>
        </form>
        <div className="submissionlist"><h2>Your submissions</h2>{games.filter(g=>!g.sample && g.owner_id===session?.user?.id).map(g=><div className="submission" key={g.id}><span>{g.icon} {g.title}</span><b className={'status '+g.status}>{g.status}</b></div>)}</div>
      </section> : <section className="formpage"><span className="eyebrow">ADMIN CONSOLE</span><h1>Review <em>submissions.</em></h1><p className="muted">Only accounts with the admin role can approve or reject games.</p>
        {profile?.role==='admin' ? <><div className="adminstats"><div><b>{games.filter(g=>g.status==='pending').length}</b><span>Pending</span></div><div><b>{approved.length}</b><span>Published</span></div><div><b>{games.filter(g=>g.status==='rejected').length}</b><span>Rejected</span></div></div>
          {games.filter(g=>g.status==='pending'&&!g.sample).map(g=><div className="review" key={g.id}><div><b>{g.icon} {g.title}</b><p>{g.category} · v{g.version}</p><small>{g.description}</small>{g.external_download_url&&<p><a href={g.external_download_url} target="_blank" rel="noreferrer">Open submitted download URL</a></p>}</div><div className="reviewactions"><button className="approve" onClick={()=>decide(g,'approved')}><Check/> Approve</button><button className="reject" onClick={()=>decide(g,'rejected')}><XCircle/> Reject</button></div></div>)}
          {!games.some(g=>g.status==='pending'&&!g.sample)&&<div className="empty">No pending submissions right now.</div>}
        </> : <div className="empty">{session ? 'This account does not have admin permission.' : 'Sign in with your administrator account to continue.'}</div>}
      </section>}
    </main>
    <footer><div className="brand"><span className="brandmark"><Gamepad2/></span><span>STORE <b>AI</b><small>GAMES, DISCOVERED.</small></span></div><p>Discover independent games. Play responsibly.</p><small>© 2026 STORE AI · Community game marketplace</small></footer>
    {notice && <div className="toast">{notice}</div>}
    {authOpen && <div className="modal"><div className="modalbox"><button className="close" onClick={()=>setAuthOpen(false)}><X/></button><ShieldCheck size={30}/><h2>{authMode==='signup'?'Create account':'Welcome back'}</h2><p className="muted">Use your email to access the STORE AI creator portal.</p>
      <form onSubmit={signIn}>
        {authMode==='signup'&&<label>Display name<input value={auth.displayName} onChange={e=>setAuth({...auth,displayName:e.target.value})} placeholder="Your display name"/></label>}
        <label>Email<input type="email" value={auth.email} onChange={e=>setAuth({...auth,email:e.target.value})} required/></label>
        <label>Password<input type="password" minLength="8" value={auth.password} onChange={e=>setAuth({...auth,password:e.target.value})} required/></label>
        <button className="primary full" disabled={busy}>{busy?'Please wait...':authMode==='signup'?'Create account':'Sign in'}</button>
      </form>
      <button className="text-button" onClick={()=>setAuthMode(authMode==='signup'?'signin':'signup')}>{authMode==='signup'?'Already have an account? Sign in':'New here? Create an account'}</button>
    </div></div>}
  </>;
}

createRoot(document.getElementById('root')).render(<App/>);
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
