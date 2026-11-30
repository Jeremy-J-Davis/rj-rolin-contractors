// The upload page (one self-contained HTML document). Served by index.js at upload.rjrolin.com/.
export const PAGE = String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#1f2a33">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="RJ Upload">
<link rel="manifest" href="/manifest.json">
<link rel="icon" href="/icon.svg">
<link rel="apple-touch-icon" href="/icon.png">
<title>R J Rolin uploads</title>
<style>
:root{--bg:#f6f3ee;--card:#fff;--ink:#1f2a33;--muted:#5b6670;--acc:#9a5b2e;--acc2:#d9a77a;--rule:#e2ddd5;--box:#f4efe8;--ok:#2f6b3a;--bad:#a3302a}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--ink);font:18px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;-webkit-text-size-adjust:100%}
header{background:var(--ink);color:#f4efe8;padding:14px 16px calc(14px);padding-top:max(14px,env(safe-area-inset-top));display:flex;justify-content:space-between;align-items:center}
header b{font-size:18px}header b span{color:var(--acc2)}
header button{background:none;border:0;color:#d9cfc2;font:inherit;font-size:15px;text-decoration:underline;padding:6px}
main{max-width:640px;margin:0 auto;padding:16px 16px 120px}
h1{font-size:26px;margin:8px 0 4px;line-height:1.2}
h2{font-size:20px;margin:22px 0 8px}
p.help{color:var(--muted);margin:0 0 14px;font-size:16px}
label{display:block;font-weight:700;margin:16px 0 6px}
label small{font-weight:400;color:var(--muted)}
input[type=text],input[type=tel],input[type=email],input[type=password],textarea,select{width:100%;font:inherit;font-size:18px;padding:12px 14px;border:2px solid var(--rule);border-radius:10px;background:#fff;color:var(--ink)}
input:focus,textarea:focus,select:focus{outline:none;border-color:var(--acc2)}
textarea{min-height:130px;resize:vertical}
.btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:56px;font:inherit;font-weight:700;font-size:19px;border:0;border-radius:12px;background:var(--acc);color:#fff;cursor:pointer;margin-top:18px;text-decoration:none}
.btn.light{background:#fff;color:var(--ink);border:2px solid var(--rule)}
.btn:disabled{opacity:.5}
.tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:4px 0 8px}
.tabs button{font:inherit;font-weight:700;font-size:16px;padding:12px 6px;border-radius:10px;border:2px solid var(--rule);background:#fff;color:var(--ink)}
.tabs button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.seg{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.seg label{margin:0;font-weight:600;border:2px solid var(--rule);border-radius:10px;padding:12px;background:#fff;text-align:center}
.seg input{position:absolute;opacity:0}
.seg label:has(input:checked){border-color:var(--acc);background:#fbf3ec}
.pin{letter-spacing:.5em;text-align:center;font-size:28px!important;font-weight:700}
.thumbs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}
.thumbs div{position:relative;aspect-ratio:1;border-radius:8px;overflow:hidden;background:#ddd5ca}
.thumbs img{width:100%;height:100%;object-fit:cover;display:block}
.thumbs button{position:absolute;right:4px;top:4px;width:34px;height:34px;border-radius:50%;border:0;background:rgba(0,0,0,.65);color:#fff;font-size:20px;line-height:1}
.thumbs .cover{position:absolute;left:4px;bottom:4px;background:var(--acc);color:#fff;font-size:12px;font-weight:700;padding:2px 8px;border-radius:10px}
details{margin-top:16px;border:2px solid var(--rule);border-radius:10px;background:#fff;padding:4px 14px 14px}
summary{font-weight:700;padding:10px 0;cursor:pointer}
.row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.row label{margin-top:8px}
.check{display:flex;gap:10px;align-items:center;font-weight:600;margin-top:14px}
.check input{width:26px;height:26px}
.msg{padding:12px 14px;border-radius:10px;margin:14px 0;font-weight:600}
.msg.bad{background:#f8e1df;color:var(--bad)}.msg.ok{background:#e1f0e3;color:var(--ok)}.msg.info{background:var(--box)}
.card{background:var(--card);border:1px solid var(--rule);border-radius:12px;overflow:hidden;margin-top:10px}
.card .ph{aspect-ratio:4/3;background:#ddd5ca}.card .ph img{width:100%;height:100%;object-fit:cover;display:block}
.card .b{padding:14px 16px 16px}.card h3{margin:0 0 8px;font-size:20px}
.facts{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px;padding:0;list-style:none}
.facts li{background:var(--box);border-radius:6px;padding:3px 9px;font-size:15px}
.card p{margin:0;color:var(--muted);font-size:16px}
.strip{display:flex;gap:6px;overflow-x:auto;margin-top:10px}.strip img{height:70px;border-radius:4px}
.bar{height:10px;background:var(--rule);border-radius:5px;overflow:hidden;margin-top:10px}.bar div{height:100%;background:var(--acc);width:0;transition:width .3s}
.hide{display:none!important}
.big{font-size:22px;font-weight:700}
</style>
</head>
<body>
<header><b>R J Rolin <span>uploads</span></b><button id="out" class="hide" type="button">Sign out</button></header>
<main>

<section id="v-login" class="hide">
 <h1>Sign in</h1>
 <p class="help">Type your 6-digit PIN. This phone will stay signed in for 30 days.</p>
 <form id="f-login">
  <input id="pin" class="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="current-password" aria-label="PIN">
  <div id="login-msg"></div>
  <button class="btn" type="submit">Sign in</button>
 </form>
</section>

<section id="v-main" class="hide">
 <div class="tabs"><button type="button" id="t-proj" class="on">Add photos</button><button type="button" id="t-contact">Contact info</button></div>

 <div id="p-proj">
  <label for="which">Which project?</label>
  <select id="which"><option value="">A new project</option></select>

  <label>Photos <small>(the first one is the main photo)</small></label>
  <input id="files" type="file" accept="image/*" multiple class="hide">
  <button class="btn light" type="button" id="pick">&#128247; Choose photos</button>
  <div class="thumbs" id="thumbs"></div>

  <div id="newonly">
   <label for="name">Project name</label>
   <input id="name" type="text" maxlength="80" placeholder="e.g. 3-bedroom home in Onalaska" autocapitalize="sentences">
   <label>Where should it go?</label>
   <div class="seg"><label><input type="radio" name="sec" value="homes" checked>Complete homes</label><label><input type="radio" name="sec" value="other">Other work</label></div>
   <label for="text">A few words about it <small>(optional)</small></label>
   <textarea id="text" maxlength="1500" placeholder="What you built, anything special about it." autocapitalize="sentences"></textarea>
   <details>
    <summary>Details (optional)</summary>
    <div class="row"><div><label for="beds">Bedrooms</label><input id="beds" type="text" inputmode="numeric" maxlength="3"></div>
    <div><label for="baths">Bathrooms</label><input id="baths" type="text" inputmode="decimal" maxlength="4"></div></div>
    <div class="row"><div><label for="sqft">Square feet</label><input id="sqft" type="text" inputmode="numeric" maxlength="7"></div>
    <div><label for="town">Town</label><input id="town" type="text" maxlength="40" placeholder="Onalaska"></div></div>
    <label for="finished">Finished <small>(month and year)</small></label><input id="finished" type="text" maxlength="30" placeholder="e.g. November 2026">
    <label class="check"><input id="progress" type="checkbox"> Still being built</label>
   </details>
  </div>
  <div id="proj-msg"></div>
  <button class="btn" type="button" id="to-preview">See a preview</button>
 </div>

 <div id="p-contact" class="hide">
  <p class="help">These show in the "Get in touch" part of the website. Leave a box empty to hide it.</p>
  <label for="c-phone">Phone</label><input id="c-phone" type="tel" maxlength="40" placeholder="936-555-0100">
  <label for="c-email">Email</label><input id="c-email" type="email" maxlength="80" autocapitalize="off">
  <label for="c-area">Service area</label><input id="c-area" type="text" maxlength="120" placeholder="e.g. Polk and San Jacinto counties">
  <div id="contact-msg"></div>
  <button class="btn" type="button" id="c-save">Save contact info</button>
 </div>
</section>

<section id="v-preview" class="hide">
 <h1>Preview</h1>
 <p class="help" id="pv-help">This is how it will look on the website.</p>
 <div id="pv"></div>
 <button class="btn" type="button" id="publish">Publish to the website</button>
 <button class="btn light" type="button" id="back">Go back and change it</button>
</section>

<section id="v-status" class="hide">
 <h1 id="st-title">Sending…</h1>
 <p id="st-text" class="help"></p>
 <div class="bar" id="st-bar"><div></div></div>
 <div id="st-msg"></div>
 <a class="btn hide" id="st-view" href="https://rjrolin.com/">See it on the website</a>
 <button class="btn light hide" type="button" id="st-again">Add something else</button>
</section>

</main>
<script>
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const SITE='https://rjrolin.com/';
let state=null,photos=[],busy=false;

function show(v){['login','main','preview','status'].forEach(x=>$('v-'+x).classList.toggle('hide',x!==v));$('out').classList.toggle('hide',v==='login');scrollTo(0,0)}
function msg(el,text,kind){$(el).innerHTML=text?'<div class="msg '+(kind||'bad')+'">'+esc(text)+'</div>':''}
async function api(path,opt={}){
 const r=await fetch(path,{credentials:'same-origin',...opt,headers:{'x-rj':'1',...(opt.headers||{})}});
 let d={};try{d=await r.json()}catch(e){}
 if(r.status===401&&d.error==='signin'){show('login');throw new Error('Please sign in again.')}
 if(!r.ok)throw new Error(d.error||'Something went wrong. Check your signal and try again.');
 return d}

// ---- same rules as tools/publish.py ----
function tidy(t){
 let s=String(t||'').replace(/\r/g,'').split('\n').map(l=>l.trim()).filter(Boolean).map(l=>/[.!?]$/.test(l)?l:l+'.').join(' ');
 s=s.replace(/\s+/g,' ').replace(/\s+([,.!?])/g,'$1').replace(/\bi\b/g,'I').replace(/(^|[.!?]\s+)([a-z])/g,(m,a,b)=>a+b.toUpperCase());
 return s.trim()}
const clean=(v,n=120)=>String(v||'').replace(/\s+/g,' ').trim().slice(0,n);
function facts(d){
 const f=[];
 if(d.progress)f.push(['Status','In progress']);else if(clean(d.finished))f.push(['Completed',clean(d.finished,40)]);
 const sq=String(d.sqft||'').replace(/[^\d]/g,'');if(sq)f.push(['Size',Number(sq).toLocaleString('en-US')+' sq ft']);
 const lay=[];if(clean(d.beds))lay.push(clean(d.beds,4)+' bed');if(clean(d.baths))lay.push(clean(d.baths,4)+' bath');if(lay.length)f.push(['Layout',lay.join(' · ')]);
 if(clean(d.town)){const t=clean(d.town,60);f.push(['Location',/,\s*[A-Za-z]{2}$/.test(t)?t:t+', TX'])}
 return f}

// ---- start ----
async function start(){
 try{state=await api('/api/state')}catch(e){if(!$('v-login').classList.contains('hide'))return;show('login');return}
 const w=$('which');w.length=1;
 const g1=document.createElement('optgroup');g1.label='Add more photos to:';
 state.projects.forEach(p=>{const o=document.createElement('option');o.value=p.id;o.textContent=p.name+(p.section==='other'?' (other work)':'');g1.appendChild(o)});
 w.appendChild(g1);
 $('c-phone').value=state.contact.phone;$('c-email').value=state.contact.email;$('c-area').value=state.contact.service_area;
 show('main')}

$('f-login').onsubmit=async e=>{e.preventDefault();const pin=$('pin').value.trim();
 if(!/^\d{6}$/.test(pin))return msg('login-msg','The PIN is 6 numbers.');
 try{await api('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({pin})});$('pin').value='';msg('login-msg','');await start()}
 catch(err){msg('login-msg',err.message)}};
$('out').onclick=async()=>{try{await api('/api/logout',{method:'POST'})}catch(e){}show('login')};
$('t-proj').onclick=()=>{$('t-proj').classList.add('on');$('t-contact').classList.remove('on');$('p-proj').classList.remove('hide');$('p-contact').classList.add('hide')};
$('t-contact').onclick=()=>{$('t-contact').classList.add('on');$('t-proj').classList.remove('on');$('p-contact').classList.remove('hide');$('p-proj').classList.add('hide')};
$('which').onchange=()=>$('newonly').classList.toggle('hide',!!$('which').value);

// ---- photos: shrink in the phone (this also removes GPS/location data) ----
$('pick').onclick=()=>$('files').click();
$('files').onchange=async()=>{
 const fs=[...$('files').files];$('files').value='';
 msg('proj-msg',fs.length?'Getting your photos ready…':'','info');
 for(const f of fs){if(photos.length>=30){msg('proj-msg','That is the most for one go (30). Publish these, then add more.');break}
  try{photos.push(await shrink(f))}catch(e){msg('proj-msg','One photo could not be read, so it was skipped.')}}
 if(!$('proj-msg').textContent.includes('skipped')&&!$('proj-msg').textContent.includes('most'))msg('proj-msg','');
 drawThumbs()};
async function shrink(file){
 const url=URL.createObjectURL(file);
 try{
  const img=await new Promise((ok,bad)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=bad;i.src=url});
  const k=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));
  const c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',0.86));
  if(!blob)throw new Error('no blob');
  return{blob,url:URL.createObjectURL(blob)}
 }finally{URL.revokeObjectURL(url)}}
function drawThumbs(){
 $('thumbs').innerHTML='';
 photos.forEach((p,i)=>{const d=document.createElement('div');d.innerHTML='<img alt="">'+(i===0?'<span class="cover">Main</span>':'')+'<button type="button" aria-label="Remove photo">&times;</button>';
  d.querySelector('img').src=p.url;d.querySelector('button').onclick=()=>{URL.revokeObjectURL(p.url);photos.splice(i,1);drawThumbs()};$('thumbs').appendChild(d)});
 $('pick').innerHTML=photos.length?'&#128247; Add more photos':'&#128247; Choose photos'}

// ---- preview ----
function details(){return{beds:$('beds').value,baths:$('baths').value,sqft:$('sqft').value,town:$('town').value,finished:$('finished').value,progress:$('progress').checked}}
let pending=null;
$('to-preview').onclick=()=>{
 const target=$('which').value;
 if(!photos.length)return msg('proj-msg','Choose at least one photo first.');
 if(!target&&!clean($('name').value))return msg('proj-msg','Give the project a name.');
 msg('proj-msg','');
 const strip='<div class="strip">'+photos.map(p=>'<img src="'+p.url+'" alt="">').join('')+'</div>';
 if(target){const p=state.projects.find(x=>x.id===target);
  pending={kind:'add',target};
  $('pv-help').textContent='These '+photos.length+' photo'+(photos.length>1?'s':'')+' will be added to "'+p.name+'" (it has '+p.photos+' now).';
  $('pv').innerHTML=strip}
 else{let name=clean($('name').value,80);name=name.charAt(0).toUpperCase()+name.slice(1);
  const d=details(),f=facts(d),desc=tidy($('text').value),sec=document.querySelector('input[name=sec]:checked').value;
  pending={kind:'project',name,text:$('text').value,section:sec,details:d};
  $('pv-help').textContent='This is how it will look under "'+(sec==='homes'?'Complete homes':'Other work')+'". Tapping it on the website shows all '+photos.length+' photo'+(photos.length>1?'s':'')+'.';
  $('pv').innerHTML='<div class="card"><div class="ph"><img src="'+photos[0].url+'" alt=""></div><div class="b"><h3>'+esc(name)+'</h3>'+
   (f.length?'<ul class="facts">'+f.map(x=>'<li>'+esc(x[1])+'</li>').join('')+'</ul>':'')+(desc?'<p>'+esc(desc)+'</p>':'')+'</div></div>'+strip}
 show('preview')};
$('back').onclick=()=>show('main');

// ---- publish ----
$('publish').onclick=async()=>{
 if(busy)return;busy=true;show('status');
 $('st-title').textContent='Sending…';$('st-view').classList.add('hide');$('st-again').classList.add('hide');msg('st-msg','');$('st-bar').classList.remove('hide');
 const bar=$('st-bar').firstElementChild;bar.style.width='0';
 try{
  const ids=[];
  for(let i=0;i<photos.length;i++){
   $('st-text').textContent='Uploading photo '+(i+1)+' of '+photos.length+'. Keep this page open.';
   let d,tries=0;
   while(true){try{d=await api('/api/photo',{method:'POST',headers:{'content-type':'image/jpeg'},body:photos[i].blob});break}
    catch(e){if(++tries>=3)throw e;await new Promise(r=>setTimeout(r,2000))}}
   ids.push(d.id);bar.style.width=Math.round(90*(i+1)/photos.length)+'%'}
  const r=await api('/api/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...pending,photos:ids})});
  bar.style.width='100%';
  done('#'+(pending.kind==='add'?pending.target:r.pid),r.needle);
  photos.forEach(p=>URL.revokeObjectURL(p.url));photos=[];drawThumbs();['name','text','beds','baths','sqft','town','finished'].forEach(x=>$(x).value='');$('progress').checked=false;$('which').value='';$('newonly').classList.remove('hide');
 }catch(e){$('st-title').textContent='Not sent';$('st-text').textContent='';msg('st-msg',e.message+' Nothing was published.');$('st-again').textContent='Go back';$('st-again').classList.remove('hide');$('st-again').onclick=()=>show('preview')}
 finally{busy=false}};

$('c-save').onclick=async()=>{
 if(busy)return;busy=true;
 const contact={phone:clean($('c-phone').value,40),email:clean($('c-email').value,80),service_area:clean($('c-area').value,120)};
 try{const r=await api('/api/publish',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'contact',contact})});
  show('status');$('st-title').textContent='Sent';$('st-bar').classList.add('hide');msg('st-msg','');done('#contact',contact.phone||contact.email||contact.service_area)}
 catch(e){msg('contact-msg',e.message)}finally{busy=false}};

function done(anchor,needle){
 $('st-title').textContent='Sent!';$('st-text').textContent='It will be on the website in about 2 minutes. You can close this page.';
 $('st-again').textContent='Add something else';$('st-again').classList.remove('hide');$('st-again').onclick=()=>{start()};
 const t0=Date.now();
 const poll=async()=>{if(Date.now()-t0>8*60e3){$('st-text').textContent='It is taking longer than usual. It should show up soon, and Jeremy gets a note either way.';return}
  try{const html=await (await fetch(SITE+'?v='+Date.now(),{cache:'no-store'})).text();
   if(!needle||html.includes(needle)){$('st-title').textContent="It's live!";$('st-text').textContent='Your change is on the website now.';const v=$('st-view');v.href=SITE+anchor;v.classList.remove('hide');return}}catch(e){}
  setTimeout(poll,10000)};
 setTimeout(poll,30000)}

start();
</script>
</body>
</html>`;
