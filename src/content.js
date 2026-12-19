const json = value => JSON.stringify(value).replaceAll('<','\\u003c');
const escape = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const check = (ok,message) => { if(!ok) throw Error(message); };
const words = (s,max=3000) => {
  check(typeof s==='string' && s.length<=max,'Check text lengths.');
  return s;
};
const url = (s,image=false) => {
  words(s,2048);
  if(!s)return s;
  if(image && /^\/?assets\/[a-zA-Z0-9._-]+$/.test(s))return '/'+s.replace(/^\//,'');
  let u;
  try { u=new URL(s); } catch {}
  check(u?.protocol==='https:'&&!u.username&&!u.password,'Links must use https:// or be empty.');
  if(image) check(['hattedduckstudios.com','www.hattedduckstudios.com'].includes(u.hostname),'Use a studio image.');
  return s;
};
function sameShape(base,data) {
  if(typeof base==='string'){
    if(/^#[0-9a-f]{6}$/i.test(base))check(/^#[0-9a-f]{6}$/i.test(data),'Check the color.');
    return words(data);
  }
  if(typeof base==='number'){
    check(Number.isFinite(data)&&Math.abs(data)<=1000,'Check number fields.');
    return data;
  }
  if(Array.isArray(base))return base.map((item,i)=>sameShape(item,data[i]));
  return Object.fromEntries(Object.keys(base).map(k=>[k,sameShape(base[k],data[k])]));
}
export function validate(scope,data,base,release=false){
  if(scope==='archive'){
    check(Array.isArray(data)&&data.length>0&&data.length<=120,'Check the book list.');
    const seen=new Set();
    const books=data.map(b=>{
      const slug=words(b.slug,100),title=words(b.title,180),subtitle=words(b.subtitle,250);
      check(Array.isArray(b.lines)&&b.lines.length<=3000,'Check manuscript length.');
      const lines=b.lines.map(l=>words(l,12000));
      if(release){
        check(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)&&!seen.has(slug),'Each book needs a unique lowercase link name.');
        check(title.trim()&&lines.some(l=>l.trim()),'Each book needs a title and text.');
        if(slug==='liber-liminis')check(b.verse===true&&lines.length===10,'The public Liber Liminis edition needs ten verses.');
      }
      seen.add(slug);
      return {slug,title,subtitle,verse:b.verse===true,lines};
    });
    if(release)check(seen.has('liber-liminis'),'Keep the original Liber Liminis link.');
    return books;
  }
  const {games,values,socialDraft,...fixed}=base;
  const cleaned=sameShape(fixed,data);
  for(const link of Object.values(cleaned.socials))url(link.url);
  check(Array.isArray(data.values)&&data.values.length<40,'Check values.');
  cleaned.values=data.values.map(x=>words(x));
  check(Array.isArray(data.games)&&data.games.length<=60,'Check games.');
  cleaned.games=data.games.map(g=>{
    check(/^[a-z0-9-]+$/i.test(g.id),'Check game ID.');
    if(release)check(g.title.trim(),'Each game needs a title.');
    return {id:words(g.id,100),title:words(g.title),status:words(g.status),description:words(g.description),url:url(g.url),buttonText:words(g.buttonText),image:url(g.image||'',true)};
  });
  for(const t of Object.values(cleaned.typography)){
    check(['mono','serif','sans','rounded','condensed'].includes(t.font)&&t.size>=10&&t.size<=180&&t.lineHeight>=0.75&&t.lineHeight<=3&&t.weight>=100&&Math.abs(t.letterSpacing)<=50,'Check font, size or spacing.');
  }
  if(release)check(cleaned.studioName.trim()&&cleaned.heroTitleTop.trim(),'The site needs a name and headline.');
  return cleaned;
}
export function baseline(scope,text){
  const data=scope==='home'?JSON.parse(text.split('window.HDS_CONTENT = ')[1].trim().replace(/;$/,'')):JSON.parse(text.split('id="catalog" type="application/json">')[1].split('</script>')[0]);
  if(scope==='home')delete data.socialDraft;
  return data;
}
export function compile(scope,text,data){
  if(scope==='home')return 'window.HDS_CONTENT = '+json(data)+';\n';
  const seal=text.split('<template id="seal">')[1].split('</template>')[0];
  const num=(n,w=3)=>String(n+1).padStart(w,'0');
  const articles=data.map((b,i)=>'<article class="static" id="'+b.slug+'"><a class="cap" href="#">← Index</a><div class="intro"><small>№ '+num(i)+'</small><h1>'+escape(b.title)+'</h1><em>'+escape(b.subtitle)+'</em></div><div class="copy">'+b.lines.map((l,n)=>b.verse?'<p class="verse"><small>'+num(n,2)+'</small><span>'+escape(l)+'</span></p>':'<p>'+escape(l)+'</p>').join('')+'</div><div class="end cap"><a href="#">Return to index</a></div></article>').join('');
  const listing='<div class="listing"><div class="intro">'+seal+'<h1>APOCRYPHA Ø</h1><div class="cap">APOCRYPHA NULL</div></div><div class="bar cap"><span>Catalogue</span><span>'+String(data.length).padStart(2,'0')+(data.length===1?' entry':' entries')+'</span></div>'+data.map((b,i)=>'<a class="row" href="#'+b.slug+'"><small>'+num(i)+'</small><div><h2>'+escape(b.title)+'</h2><em>'+escape(b.subtitle)+'</em></div><span class="arrow">→</span></a>').join('')+'</div>';
  return text.replace(/<main id="main">[\s\S]*?<\/main>/,()=>'<main id="main">'+articles+listing+'</main>').replace(/<script id="catalog" type="application\/json">[\s\S]*?<\/script>/,()=>'<script id="catalog" type="application/json">'+json(data)+'</script>');
}
