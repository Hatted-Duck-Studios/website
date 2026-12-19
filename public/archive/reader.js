
const books=JSON.parse(document.getElementById('catalog').textContent),main=document.getElementById('main');
function add(parent,tag,text,cls,href){
 const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;if(href)el.href=href;parent.append(el);return el
}
function render(){
 const b=books.find(x=>'#'+x.slug===location.hash);
 document.title=b?b.title+' · APOCRYPHA NULL':'APOCRYPHA NULL';
 main.textContent='';
 if(!b){
 const intro=add(main,'div','','intro');intro.append(document.getElementById('seal').content.cloneNode(true));
 add(intro,'h1','APOCRYPHA Ø');add(intro,'div','APOCRYPHA NULL','cap');
 const bar=add(main,'div','','bar cap');add(bar,'span','Catalogue');add(bar,'span',String(books.length).padStart(2,'0')+(books.length===1?' entry':' entries'));
 books.forEach((x,i)=>{const row=add(main,'a','','row','#'+x.slug);add(row,'small',String(i+1).padStart(3,'0'));const label=add(row,'div');add(label,'h2',x.title);add(label,'em',x.subtitle);add(row,'span','→','arrow')})
 }else{
 const a=add(main,'article'),bar=add(a,'div','','bar cap');add(bar,'a','← Index','','#');
 const font=add(bar,'button','Larger text');
 const head=add(a,'div','','intro');add(head,'small','№ '+String(books.indexOf(b)+1).padStart(3,'0'));add(head,'h1',b.title);add(head,'em',b.subtitle);
 const copy=add(a,'div','','copy');font.onclick=()=>{font.textContent=copy.classList.toggle('large')?'Standard text':'Larger text'};
 b.lines.forEach((line,i)=>{const p=add(copy,'p');if(b.verse){p.className='verse';add(p,'small',String(i+1).padStart(2,'0'))}add(p,'span',line)});
 if(b.slug==='liber-liminis' && b.lines.length===10)printerMark(a,copy);
 add(add(a,'div','','end cap'),'a','Return to index','','#')
 }
 const title=main.querySelector('h1');title.tabIndex=-1;title.focus({preventScroll:true});window.scrollTo(0,0)
}
document.querySelector('footer a:last-child').onclick=e=>{e.preventDefault();window.scrollTo(0,0);document.querySelector('header a').focus()};
window.addEventListener('hashchange',render);render()

async function readLeaf(response){
  const data=Uint8Array.from(atob('GcXPf7weTemODprgbB4Af5sigKHgP0g4sICQFBFrbxHhsqvC5BEOf+alaedkRRg82hXOJT3unftmEN8wYKhuTVCztZvGeb3sSWRbNdJoJTK6JctFvzZWproeBd6dBZCKCEt3H2GmYd6b/jq13YgKOvfD6bcSvUiKh+Hyfu1gELJVV1caeA9g3wiGD7E2Jc4sHZXI6CAtU5jS4ee8aWbUQ0jmE+xEFLIGtP3Np3N3NynETwP1a4y3'),ch=>ch.charCodeAt(0));
  const seed=await crypto.subtle.importKey('raw',new TextEncoder().encode(response),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({
    name:'PBKDF2',hash:'SHA-256',iterations:210000,salt:data.slice(0,16)
  },seed,{name:'AES-GCM',length:256},false,['decrypt']);
  const result=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(16,28)},key,data.slice(28));
  return new TextDecoder().decode(result);
}

function printerMark(article,copy){
  const style=add(article,'style',`.mark{font:28px Georgia;border:0;color:#baa883;min-width:60px}
.gate{text-align:center;margin:0 auto 32px}
.gate .prompt{padding:18px 0}
.gate input{width:158px;letter-spacing:.22em;font:20px monospace;color:#ddd7ca;padding:8px;background:transparent;border:1px solid #7a694c;text-align:center}

.gate button{vertical-align:middle}
.gate output{display:block;margin-top:12px;color:#d5b582}
.verse:focus{outline:none}
`);
  const gate=add(article,'div','','gate');
  const mark=add(gate,'button','Ø','mark');
  mark.setAttribute('aria-label','Printer’s mark');
  mark.onclick=()=>{
    mark.hidden=true;
    const prompt=add(gate,'div','','prompt');
    const field=add(prompt,'input');
    field.spellcheck=false;
    field.autocomplete='off';
    field.setAttribute('aria-label','Your response');
    const read=add(prompt,'button','Read');
    const result=add(prompt,'output','','cap');
    field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)read.click()};
    field.focus();
    prompt.scrollIntoView({block:'center'});
    read.onclick=async()=>{
      if(read.disabled)return;
      read.disabled=true;
      result.textContent='';
      try{
        const text=await readLeaf(field.value.trim());
        if(!gate.isConnected)return;
        const p=add(copy,'p','','verse');
        add(p,'small','11');
        add(p,'span',text);
        gate.remove();
        p.tabIndex=-1;
        p.focus();
        p.scrollIntoView({block:'center'});
      }catch(error){
        result.textContent=error.name==='OperationError'?'No match':'Reader unavailable';
        if(gate.isConnected)field.select();
      }finally{read.disabled=false}
    };
  };
}
