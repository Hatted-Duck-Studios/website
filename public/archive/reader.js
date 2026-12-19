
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
 add(add(a,'div','','end cap'),'a','Return to index','','#')
 }
 const title=main.querySelector('h1');title.tabIndex=-1;title.focus({preventScroll:true});window.scrollTo(0,0)
}
document.querySelector('footer a:last-child').onclick=e=>{e.preventDefault();window.scrollTo(0,0);document.querySelector('header a').focus()};
window.addEventListener('hashchange',render);render()
