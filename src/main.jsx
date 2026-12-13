import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Gamepad2, Search, Upload, ShieldCheck, Download, Menu, X, Plus, Check, XCircle, LogIn, LogOut, ArrowUpRight, FileUp } from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import './style.css';

const seed = [
  { id:'demo-1', title:'Neon Drift', category:'Games', version:'1.0', description:'A sample racing game listing. Demo only.', icon:'🏎️', downloads:1240, status:'approved', sample:true },
  { id:'demo-2', title:'Pixel Notes', category:'Productivity', version:'1.2', description:'A sample notes app listing. Demo only.', icon:'📝', downloads:860, status:'approved', sample:true },
  { id:'demo-3', title:'Photo Studio', category:'Photo & Video', version:'1.0', description:'A sample photo app listing. Demo only.', icon:'📸', downloads:520, status:'approved', sample:true }
];
const categories = ['Games','Education','Productivity','Photo & Video','Music & Audio','Social','Tools','Lifestyle','Health & Fitness','Other'];
const emptyForm = { title:'', category:'Games', version:'1.0', description:'', short_description:'', icon:'📱', package_name:'', features:'', age_rating:'Everyone', content_rating:'Everyone', permissions:'', privacy_policy_url:'', data_safety:'', icon_image_url:'', screenshots:'', file:null };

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
  const [form, setForm] = useState(emptyForm);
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
      const { data, error } = await supabase.from('games').select('*').order('created_at', { ascending:false });
      if (!active) return;
      if (error) { ping('Could not load apps: ' + error.message); return; }
      setGames([ ...seed, ...(data || []).map(g => ({...g, sample:false})) ]);
    }
    load();
    return () => { active = false; };
  }, [session]);

  const approved = games.filter(g => g.status === 'approved');
  const filtered = useMemo(() => approved.filter(g => (category === 'All' || g.category === category) && g.title.toLowerCase().includes(query.toLowerCase())), [games, category, query]);

  const signIn = async (event) => {
    event.preventDefault();
    if (!isSupabaseConfigured) return ping('Add the Supabase URL and publishable key in Vercel environment settings first.');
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
    if (!session) { setAuthMode('signin'); setAuthOpen(true); return ping('Sign in first to submit an app.'); }
    if (!form.title.trim() || !form.description.trim() || !form.file) return ping('App name, full description and APK/AAB file are required.');
    const file = form.file;
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['apk','aab'].includes(ext)) return ping('Only .apk and .aab files are accepted.');
    if (file.size > 100 * 1024 * 1024) return ping('File must be 100 MB or smaller.');
    if (form.privacy_policy_url && !/^https:\/\//i.test(form.privacy_policy_url)) return ping('Privacy Policy must be a secure https:// link.');
    setBusy(true);
    const filePath = session.user.id + '/' + crypto.randomUUID() + '.' + ext;
    const upload = await supabase.storage.from('game-builds').upload(filePath, file, { upsert:false, contentType:file.type || 'application/octet-stream' });
    if (upload.error) { setBusy(false); return ping('File upload failed: ' + upload.error.message); }
    const { error } = await supabase.from('games').insert({
      owner_id:session.user.id, title:form.title.trim(), category:form.category, version:form.version || '1.0',
      description:form.description.trim(), short_description:form.short_description.trim(), icon:form.icon || '📱',
      package_name:form.package_name.trim() || null, features:form.features.trim(), age_rating:form.age_rating,
      content_rating:form.content_rating, permissions:form.permissions.trim(), privacy_policy_url:form.privacy_policy_url.trim() || null,
      data_safety:form.data_safety.trim(), icon_image_url:form.icon_image_url.trim() || null,
      screenshots:form.screenshots.split('\n').map(s=>s.trim()).filter(Boolean), file_path:filePath,
      external_download_url:null, status:'pending', downloads:0
    });
    setBusy(false);
    if (error) {
      await supabase.storage.from('game-builds').remove([filePath]);
      return ping('App details could not be saved: ' + error.message + '. Check that the database upgrade SQL has been run.');
    }
    setForm(emptyForm);
    ping('App and file submitted for admin review. It will be listed after approval.');
    await refreshGames();
  };

  async function refreshGames() {
    if (!isSupabaseConfigured) return;
    const { data, error } = await supabase.from('games').select('*').order('created_at', {ascending:false});
    if (!error) setGames([...seed, ...(data || []).map(g => ({...g, sample:false}))]);
  }
  const decide = async (app, status) => {
    if (!session || profile?.role !== 'admin') return ping('Admin permission required.');
    const { error } = await supabase.from('games').update({status}).eq('id',app.id);
    if (error) return ping(error.message);
    ping(status === 'approved' ? 'App approved and published.' : 'Submission rejected.');
    await refreshGames();
  };
  const download = async (app) => {
    if (app.sample) return ping('This sample listing has no actual app file.');
    if (!session) { setAuthMode('signin'); setAuthOpen(true); return ping('Sign in to request a secure download link.'); }
    let url = app.external_download_url;
    if (app.file_path) {
      const { data, error } = await supabase.storage.from('game-builds').createSignedUrl(app.file_path, 60);
      if (error) return ping(error.message);
      url = data.signedUrl;
    }
    if (!url) return ping('No app file is attached.');
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const appMeta = (app) => <div className="appmeta">
    {app.short_description && <p><b>About:</b> {app.short_description}</p>}
    {app.features && <p><b>Features:</b> {app.features}</p>}
    <p><b>Age group:</b> {app.age_rating || 'Not specified'} · <b>Content rating:</b> {app.content_rating || 'Not specified'}</p>
    {app.permissions && <p><b>Permissions:</b> {app.permissions}</p>}
    {app.data_safety && <p><b>Data safety:</b> {app.data_safety}</p>}
    {app.privacy_policy_url && <p><a href={app.privacy_policy_url} target="_blank" rel="noreferrer">Privacy Policy</a></p>}
    {app.package_name && <p><b>Package:</b> {app.package_name}</p>}
    {Array.isArray(app.screenshots) && app.screenshots.length>0 && <p><b>Screenshots:</b> {app.screenshots.map((s,i)=><a key={i} href={s} target="_blank" rel="noreferrer"> Image {i+1} </a>)}</p>}
  </div>;

  return <>
    <header>
      <div className="brand" onClick={() => {setTab('discover');setSelected(null)}}><span className="brandmark"><Gamepad2/></span><span>STORE <b>AI</b><small>APPS, GAMES & MORE.</small></span></div>
      <nav>
        <button className={tab==='discover'?'active':''} onClick={() => {setTab('discover');setSelected(null)}}>Discover</button>
        <button className={tab==='developer'?'active':''} onClick={() => setTab('developer')}>Publish an app</button>
        <button className={tab==='admin'?'active':''} onClick={() => {setTab('admin');if(!session){setAuthMode('signin');setAuthOpen(true)}}}>Admin</button>
      </nav>
      <div className="header-actions">
        {session ? <button onClick={signOut}><LogOut size={16}/> Sign out</button> : <button onClick={() => {setAuthMode('signin');setAuthOpen(true)}}><LogIn size={16}/> Sign in</button>}
        <button className="mobile-menu" onClick={() => setTab(tab==='discover'?'developer':'discover')}><Menu/></button>
      </div>
    </header>
    <main>
      {!isSupabaseConfigured && <div className="noticebar"><ShieldCheck/> Preview mode: configure Supabase URL and publishable key in Vercel to enable accounts and app uploads.</div>}
      {selected ? <section className="detail"><button className="back" onClick={() => setSelected(null)}>← Back to store</button><div className="detailhero"><div className="bigicon">{selected.icon}</div><div><span className="eyebrow">{selected.category} · Version {selected.version}</span><h1>{selected.title}</h1><p>{selected.description}</p><button className="primary" onClick={() => download(selected)}><Download size={17}/> Download app</button></div></div>{appMeta(selected)}<p className="muted">Download only apps you trust. Admin review does not guarantee that an app is safe.</p></section>
      : tab==='discover' ? <>
        <section className="hero"><div className="hero-copy"><span className="eyebrow"><span className="live-dot"></span> YOUR APP DISCOVERY HUB</span><h1>Discover apps.<br/><em>Find your next favorite.</em></h1><p>Explore apps, games and useful tools from independent creators.</p><button className="primary" onClick={() => setTab('developer')}>Publish your app <ArrowUpRight size={17}/></button></div><div className="hero-art"><div className="orb">📱</div><span className="float f1">✦ NEW APPS</span><span className="float f2">DISCOVER ↗</span></div></section>
        <section className="toolbar"><div><span className="eyebrow">THE COLLECTION</span><h2>Explore apps</h2></div><div className="search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search apps..."/></div></section>
        <div className="chips">{['All',...categories].map(c=><button className={category===c?'chosen':''} onClick={()=>setCategory(c)} key={c}>{c}</button>)}</div>
        <div className="gamegrid">{filtered.map(app=><article className="gamecard" key={app.id}><div className="gameicon">{app.icon}</div><div className="gameinfo"><span className="eyebrow">{app.category}</span><h3>{app.title}</h3><p>{app.short_description || app.description}</p><div className="gamefoot"><span><Download size={13}/> {(app.downloads || 0).toLocaleString()}</span><button onClick={() => setSelected(app)}>View app <ArrowUpRight size={14}/></button></div></div></article>)}</div>
        {filtered.length===0 && <div className="empty">No apps found. Try another search or category.</div>}
        <div className="noticebar"><ShieldCheck/> Every app submission is reviewed by an admin before it is published.</div>
      </> : tab==='developer' ? <section className="formpage"><span className="eyebrow">CREATOR PORTAL</span><h1>Publish your app<br/><em>with STORE AI.</em></h1><p className="muted">Add Play Store-style listing information and attach your Android APK or AAB. Admin approval is required before publishing.</p>
        <form className="submitform" onSubmit={submit}>
          <label>App name<input value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="e.g. Study Buddy" maxLength="80" required/></label>
          <label>Short description<input value={form.short_description} onChange={e=>setForm({...form,short_description:e.target.value})} placeholder="A short summary shown on the app card" maxLength="100" /></label>
          <label>Full description<textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Explain what the app does and how people use it..." maxLength="3000" required/></label>
          <div className="two"><label>Category<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{categories.map(c=><option key={c}>{c}</option>)}</select></label><label>Version<input value={form.version} onChange={e=>setForm({...form,version:e.target.value})} placeholder="1.0"/></label></div>
          <div className="two"><label>App icon (emoji)<input value={form.icon} onChange={e=>setForm({...form,icon:e.target.value})}/></label><label>Package name<input value={form.package_name} onChange={e=>setForm({...form,package_name:e.target.value})} placeholder="com.example.myapp"/></label></div>
          <label>App icon image URL (optional)<input type="url" value={form.icon_image_url} onChange={e=>setForm({...form,icon_image_url:e.target.value})} placeholder="https://..."/></label>
          <label>Features included<textarea value={form.features} onChange={e=>setForm({...form,features:e.target.value})} placeholder="List key features, one per line..."/></label>
          <div className="two"><label>Intended age group<select value={form.age_rating} onChange={e=>setForm({...form,age_rating:e.target.value})}>{['Everyone','Under 13','13–17','18+'].map(c=><option key={c}>{c}</option>)}</select></label><label>Content rating<select value={form.content_rating} onChange={e=>setForm({...form,content_rating:e.target.value})}>{['Everyone','3+','7+','12+','16+','18+','Not rated'].map(c=><option key={c}>{c}</option>)}</select></label></div>
          <label>Permissions requested<textarea value={form.permissions} onChange={e=>setForm({...form,permissions:e.target.value})} placeholder="For example: camera (photo capture), location (nearby services). Explain why each is needed."/></label>
          <label>Data safety / data collected<textarea value={form.data_safety} onChange={e=>setForm({...form,data_safety:e.target.value})} placeholder="Describe what user data is collected, used, shared or not collected."/></label>
          <label>Privacy Policy URL<input type="url" value={form.privacy_policy_url} onChange={e=>setForm({...form,privacy_policy_url:e.target.value})} placeholder="https://your-site.example/privacy"/></label>
          <label>Screenshot image URLs (one per line)<textarea value={form.screenshots} onChange={e=>setForm({...form,screenshots:e.target.value})} placeholder="https://.../screenshot1.png&#10;https://.../screenshot2.png"/></label>
          <label className="filefield"><span><FileUp size={17}/> Android app file (.apk or .aab)</span><input type="file" accept=".apk,.aab,application/vnd.android.package-archive,application/octet-stream" onChange={e=>setForm({...form,file:e.target.files?.[0] || null})} required/><small>{form.file ? form.file.name + ' · ' + (form.file.size/1024/1024).toFixed(1) + ' MB' : 'Maximum 100 MB. Upload only files you own or are authorized to distribute.'}</small></label>
          <p className="hint">STORE AI collects developer-provided listing details; these are not official Google Play verification or a certified content rating. Files stay private while awaiting review.</p>
          <button className="primary" type="submit" disabled={busy}><Upload size={17}/> {busy?'Uploading and submitting...':'Submit app for approval'}</button>
        </form>
        <div className="submissionlist"><h2>Your submissions</h2>{games.filter(g=>!g.sample && g.owner_id===session?.user?.id).map(g=><div className="submission" key={g.id}><span>{g.icon} {g.title}</span><b className={'status '+g.status}>{g.status}</b></div>)}</div>
      </section> : <section className="formpage"><span className="eyebrow">ADMIN CONSOLE</span><h1>Review <em>app submissions.</em></h1><p className="muted">Only accounts with the admin role can approve or reject apps.</p>
        {profile?.role==='admin' ? <><div className="adminstats"><div><b>{games.filter(g=>g.status==='pending').length}</b><span>Pending</span></div><div><b>{approved.length}</b><span>Published</span></div><div><b>{games.filter(g=>g.status==='rejected').length}</b><span>Rejected</span></div></div>
          {games.filter(g=>g.status==='pending'&&!g.sample).map(app=><div className="review" key={app.id}><div><b>{app.icon} {app.title}</b><p>{app.category} · v{app.version} · {app.package_name || 'No package name'}</p><small>{app.short_description}</small><p>{app.description}</p>{appMeta(app)}{app.file_path && <p>Attached file: {app.file_path.split('/').pop()}</p>}</div><div className="reviewactions"><button className="approve" onClick={()=>decide(app,'approved')}><Check/> Approve</button><button className="reject" onClick={()=>decide(app,'rejected')}><XCircle/> Reject</button></div></div>)}
          {!games.some(g=>g.status==='pending'&&!g.sample)&&<div className="empty">No pending submissions right now.</div>}
        </> : <div className="empty">{session ? 'This account does not have admin permission.' : 'Sign in with your administrator account to continue.'}</div>}
      </section>}
    </main>
    <footer><div className="brand"><span className="brandmark"><Gamepad2/></span><span>STORE <b>AI</b><small>APPS, GAMES & MORE.</small></span></div><p>Discover apps and tools from independent creators.</p><small>© 2026 STORE AI · App marketplace</small></footer>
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
