'use strict';
const $=id=>document.getElementById(id),frame=$('screen'),panel=$('panel');
let scope='home',state,draft,undo=[],redo=[],active=0,loaded=-1,busy=false,selected='',pendingScroll=0;
const copy=x=>structuredClone(x);
function add(parent,tag,text){
  const el=document.createElement(tag);if(text!==undefined)el.textContent=text;parent.append(el);return el;
}
function button(parent,name,fn){const b=add(parent,'button',name);b.onclick=fn;return b}
function note(msg,warn=false){$('status').textContent=msg;$('status').classList.toggle('warn',warn)}
function dirty(){return !!state&&JSON.stringify(draft)!==JSON.stringify(state.draft)}
function tell(){
  $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;
  $('previewLabel').textContent=dirty()?'LAST SAVED PREVIEW':'DRAFT PREVIEW';
  note(dirty()?'Unsaved changes':'Draft saved');
}
async function api(path,body){
  const r=await fetch('/admin/'+path+'?scope='+scope,{cache:'no-store',method:body?'POST':'GET',
    headers:{'Content-Type':'application/json','X-HDS':'1'},body:body?JSON.stringify(body):undefined});
  const data=await r.json();
  if(!r.ok)throw Error(data.error||'Request failed');return data;
}
function lock(on){
  busy=on;
  $('app').inert=on;
}
async function task(fn){
  if(busy)return;
  lock(true);
  try{await fn()}catch(e){note(e.message,true);$('error').textContent=e.message}finally{lock(false)}
}
function preview(){
  loaded=-1;
  $('previewLabel').textContent='LOADING…';
  const hash=scope==='archive'&&draft[active]?'#'+encodeURIComponent(draft[active].slug):'';
  frame.src='/admin/preview?scope='+scope+'&v='+state.version+'&t='+Date.now()+hash;
}
frame.onload=()=>{
  if(!state)return;
  const doc=frame.contentDocument;
  if(!doc?.querySelector(scope==='home'?'#social-grid a':'main h1')||!frame.src.includes('&v='+state.version+'&')){
    note('Preview unavailable. Refresh before publishing.',true);return;
  }
  loaded=state.version;
  $('previewLabel').textContent=dirty()?'LAST SAVED PREVIEW':'DRAFT PREVIEW';
  if(scope==='home'){
    if(pendingScroll)frame.contentWindow.scrollTo(0,pendingScroll);
    doc.addEventListener('click',e=>{
      if(e.target.closest('.theme-choice'))return;
      if(e.target.closest('a'))e.preventDefault();
      const node=e.target.closest('[data-text],[data-label],[data-link],.game-card,.value');
      if(!node)return;
      let key=node.dataset.text||node.dataset.label;
      const card=node.closest('.game-card'),value=node.closest('.value');
      if(card)key='game'+[...doc.querySelectorAll('.game-card')].indexOf(card);
      if(value)key='value'+[...doc.querySelectorAll('.value')].indexOf(value);
      if(node.dataset.link)key='social'+node.dataset.link;
      const input=document.getElementById('field-'+key);
      if(!input)return;
      input.closest('details').open=true;input.focus();input.scrollIntoView({block:'center'});
    },true);
  }else{
    frame.contentWindow.addEventListener('hashchange',()=>{
      const i=draft.findIndex(b=>'#'+b.slug===frame.contentWindow.location.hash);
      if(i>=0&&active!==i){active=i;draw()}
    });
  }
};
function remember(){undo.push(copy(draft));if(undo.length>40)undo.shift();redo=[]}
function change(fn){remember();fn();draw();tell()}
function group(name,open=false){
  const box=add(panel,'details');box.open=open;add(box,'summary',name);return box;
}
function field(parent,obj,key,name,kind='text',id=key){
  const label=add(parent,'label',name);
  const el=add(label,kind==='long'?'textarea':Array.isArray(kind)?'select':'input');
  if(Array.isArray(kind))kind.forEach(k=>el.add(new Option(k,k)));
  else if(kind==='long')el.rows=key==='lines'?16:3;
  else {el.type=kind;if(kind==='number')el.step='any'}
  el.id='field-'+id;el.value=key==='lines'?obj[key].join('\n'):obj[key]??'';
  let changed=false;
  el.onblur=()=>{changed=false};
  el.oninput=()=>{
    if(!changed){remember();changed=true}
    obj[key]=key==='lines'?el.value.split('\n').filter(l=>l.trim()):kind==='number'?Number(el.value):el.value;
    tell();
  };
  return el;
}
const pretty=k=>k.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase());
function controls(parent,list,i){
  const bar=add(parent,'div');bar.className='tools';
  for(const [name,delta] of [['↑ Move',-1],['↓ Move',1]]){
    const j=i+delta;
    button(bar,name,()=>change(()=>{[list[i],list[j]]=[list[j],list[i]];if(scope==='archive')active=j})).disabled=j<0||j>=list.length;
  }
  button(bar,'Remove',()=>{if(confirm('Remove from the draft?'))change(()=>{list.splice(i,1);active=0})}).disabled=scope==='archive'&&list[i].slug==='liber-liminis';
}
function draw(){
  const opened=[...panel.querySelectorAll('details[open]')].map(e=>e.firstChild.textContent);
  panel.replaceChildren();
  if(scope==='archive'){
    add(panel,'h2','Manuscripts');
    active=Math.min(active,draft.length-1);
    const pick=add(panel,'select');pick.setAttribute('aria-label','Book');pick.style.width='100%';
    draft.forEach((b,i)=>pick.add(new Option(b.title||'Untitled',i)));pick.value=active;
    pick.onchange=()=>{active=+pick.value;draw();if(!dirty())preview()};
    button(panel,'+ New book',()=>change(()=>{active=draft.length;draft.push({slug:'book-'+(active+1),title:'',subtitle:'',verse:true,lines:[]})}));
    const b=draft[active],fixed=b.slug==='liber-liminis';
    field(panel,b,'title','Title');field(panel,b,'subtitle','Subtitle');field(panel,b,'slug','Link name').disabled=fixed;
    const mode=add(panel,'select');mode.setAttribute('aria-label','Layout');mode.add(new Option('Verses','v'));mode.add(new Option('Paragraphs','p'));
    mode.value=b.verse?'v':'p';mode.disabled=fixed;mode.onchange=()=>change(()=>{b.verse=mode.value==='v'});
    if(fixed)add(panel,'p','Public edition · 10 verses. The hidden reading is managed separately.');
    field(panel,b,'lines','One verse or paragraph per line','long');controls(panel,draft,active);
    return;
  }
  add(panel,'h2','Studio homepage');add(panel,'p','Click text in the preview to find its field. Save to see your edits.');
  const items=(title,keys)=>{const box=group(title,title==='Hero'&&!opened.length);for(const k of keys)field(box,draft,k,pretty(k),draft[k].length>55?'long':'text')};
  items('Hero',['studioName','eyebrow','heroTitleTop','heroTitleBottom','heroDescription','duckNote']);
  const games=group('Games');
  draft.games.forEach((g,i)=>{
    for(const k of ['title','status','description','buttonText','url','image'])field(games,g,k,pretty(k),k==='description'?'long':'text',k==='title'?'game'+i:k+i);
    controls(games,draft.games,i);add(games,'hr')
  });
  button(games,'+ Add game',()=>change(()=>draft.games.push({id:crypto.randomUUID(),title:'New game',description:'',status:'In development',buttonText:'Coming soon',url:'',image:''})));
  items('Devlog',['devlogHeading','devlogDescription']);
  items('About & footer',['aboutHeading','aboutParagraph1','aboutParagraph2','footerJoke']);
  const values=group('Studio values');
  draft.values.forEach((v,i)=>{field(values,draft.values,i,'Value '+(i+1),'text','value'+i);controls(values,draft.values,i)});
  button(values,'+ Add value',()=>change(()=>draft.values.push('')));
  const links=group('Social links');
  for(const [id,link] of Object.entries(draft.socials)){
    for(const k of ['label','note','url'])field(links,link,k,pretty(id)+' '+k,'text',k==='label'?'social'+id:id+k);
    add(links,'hr');
  }
  const labels=group('Headings & buttons');for(const k in draft.labels)field(labels,draft.labels,k,pretty(k));
  const colors=group('Colors & borders');
  for(const k of ['background','surface','accent','highlight','ink','borderWidth','cornerRadius','shadowOffset'])field(colors,draft.design,k,pretty(k),typeof draft.design[k]==='number'?'number':'color');
  for(const theme of draft.themes){add(colors,'h3',theme.name);for(const k in theme.colors)field(colors,theme.colors,k,pretty(k),'color',theme.name+k)}
  const type=group('Typography');
  const key=add(type,'select');key.setAttribute('aria-label','Text style');
  for(const k in draft.typography)key.add(new Option(pretty(k),k));
  if(selected)key.value=selected;
  const options=add(type,'div');
  key.onchange=()=>{selected=key.value;options.replaceChildren();const rule=draft.typography[selected];for(const k in rule)field(options,rule,k,pretty(k),k==='font'?['mono','sans','serif','rounded','condensed']:'number','type'+k)};
  key.onchange();
  for(const box of panel.querySelectorAll('details'))if(opened.includes(box.firstChild.textContent))box.open=true;
}
function apply(s){
  state=s;draft=copy(s.draft);draw();tell();preview();
}
async function load(){
  const s=await api('state');active=0;undo=[];redo=[];pendingScroll=0;
  $('login').hidden=true;$('app').hidden=false;
  $('live').href=scope==='home'?'/':'/archive/';panel.replaceChildren();apply(s);
}
$('signin').onsubmit=e=>{
  e.preventDefault();const form=e.target;
  task(async()=>{$('error').textContent='Signing in…';await api('login',Object.fromEntries(new FormData(form)));form.reset();await load()});
};
$('logout').onclick=()=>{if(!dirty()||confirm('Sign out and lose unsaved edits?'))task(async()=>{await api('logout',{});state=null;location.replace('/admin')})};
$('scope').onchange=()=>{
  const previous=scope;
  if(dirty()&&!confirm('Switch pages and discard unsaved edits?')){$('scope').value=scope;return}
  scope=$('scope').value;
  task(async()=>{try{await load()}catch(e){scope=previous;$('scope').value=scope;throw e}});
};
$('size').onchange=()=>{frame.style.width=$('size').value};
for(const id of ['undo','redo'])$(id).onclick=()=>{
  const from=id==='undo'?undo:redo,to=id==='undo'?redo:undo;
  if(from.length){to.push(draft);draft=from.pop();draw();tell()}
};
async function edit(action,id){
  pendingScroll=frame.contentWindow.scrollY;
  const s=await api('edit',{action,version:state.version,id,data:action==='save'?draft:undefined});
  if(action!=='save'){undo=[];redo=[]}
  apply(s);
  if(action==='publish'){
    note('Checking the live page…');
    const r=await fetch(scope==='home'?'/content.js':'/archive/',{cache:'no-store'});
    if(r.headers.get('X-HDS-Revision')!==s.release)throw Error('Published revision could not be verified. Check the live page.');
    note('Live revision verified');
  }else if(action==='restore')note('Restored as a draft');
}
$('save').onclick=$('refresh').onclick=()=>task(()=>dirty()?edit('save'):preview());
function modal(title,message,action){
  $('title').textContent=title;$('info').textContent=message;$('yes').hidden=false;
  $('yes').textContent=action==='publish'?'Publish now':'Reset draft';
  $('yes').onclick=()=>{$('modal').close();task(()=>edit(action))};
  $('modal').showModal();
}
$('cancel').onclick=()=>$('modal').close();
$('publish').onclick=()=>{
  if(dirty()||loaded!==state.version)return note('Save and check the preview first.',true);
  modal('Publish '+(scope==='home'?'the homepage':'the archive')+'?',scope==='home'?'All saved homepage changes will go live. The previous edition will be kept in History.':'All '+draft.length+' books in the saved draft will be public. The previous edition will be kept in History.','publish')
};
$('versions').onclick=()=>{
  modal('History','Restore a previous edition as your draft. The live page stays unchanged.','discard');
  $('yes').hidden=true;
  button($('info'),'Reset draft to live version',()=>{$('modal').close();modal('Reset draft?','Replace saved and unsaved edits with the live page?','discard')});
  for(const h of state.history)button($('info'),'Before '+new Date(h.time).toLocaleString(),()=>{
    if(confirm('Replace your draft with this edition?')){$('modal').close();task(()=>edit('restore',h.id))}
  });
};
window.onbeforeunload=e=>{if(dirty()){e.preventDefault();e.returnValue=''}};
task(async()=>{try{await load()}catch(e){if(e.message!=='Sign in to continue.')throw e}});
