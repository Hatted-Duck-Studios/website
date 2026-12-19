import {DurableObject} from 'cloudflare:workers';
import {validate,baseline,compile} from './content.js';

const common={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','Cross-Origin-Resource-Policy':'same-origin'};
const reply=(data,status=200,headers={})=>Response.json(data,{status,headers:{...common,...headers}});
const fail=(message,status=400)=>reply({error:message},status);
const asset=(env,url,path)=>env.ASSETS.fetch(new URL(path,url).href);
const enc=new TextEncoder();
const digest=s=>crypto.subtle.digest('SHA-256',enc.encode(s));
async function equal(a,b){return crypto.subtle.timingSafeEqual(await digest(a),await digest(b))}
const cookie=(id,age)=>({'Set-Cookie':'__Host-hds='+id+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+age});
const trusted=u=>['hattedduckstudios.com','www.hattedduckstudios.com'].includes(u.hostname)&&u.protocol==='https:'||['localhost','127.0.0.1'].includes(u.hostname);
const isAdmin=p=>p==='/admin'||p.startsWith('/admin/');
function html(text,preview=false){
  const ancestor=preview?"'self'":"'none'";
  return new Response(text,{headers:{...common,'Content-Type':'text/html; charset=utf-8',
    'Content-Security-Policy':"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors "+ancestor,
    'X-Frame-Options':preview?'SAMEORIGIN':'DENY'}});
}
export default {
  async fetch(req,env){
    const url=new URL(req.url),p=url.pathname;
    if(isAdmin(p)){
      if(!trusted(url))return fail('Unknown host',403);
      if(p==='/admin'||p==='/admin/')return html(await (await asset(env,url,'/desk/')).text());
      if(req.method==='POST'){
        if(req.headers.get('Origin')!==url.origin||req.headers.get('Content-Type')!=='application/json'||req.headers.get('X-HDS')!=='1')return fail('Request refused',403);
        if(Number(req.headers.get('Content-Length'))>225000)return fail('Request too large',413);
      }else if(req.method!=='GET')return fail('Method refused',405);
      if(!env.HDS_ADMIN_PASSWORD||env.HDS_ADMIN_PASSWORD.length<16)return fail('Admin sign-in is not configured.',503);
    }else if(!['/content.js','/archive/'].includes(p))return env.ASSETS.fetch(req);
    try{
      const response=await env.OFFICE.getByName('studio-v1').fetch(req);
      if(!isAdmin(p)&&response.status===204)return env.ASSETS.fetch(req);
      return response;
    }catch{
      if(!isAdmin(p))return env.ASSETS.fetch(req);
      return fail('Office unavailable. Changes have not been confirmed.',503);
    }
  }
};
export class Office extends DurableObject{
  constructor(ctx,env){
    super(ctx,env);
    this.sql=ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, data TEXT NOT NULL)');
  }
  read(key){const row=this.sql.exec('SELECT data FROM records WHERE id=?',key).toArray()[0];return row?JSON.parse(row.data):null}
  put(key,data){this.sql.exec('INSERT OR REPLACE INTO records VALUES(?,?)',key,JSON.stringify(data))}
  drop(key){this.sql.exec('DELETE FROM records WHERE id=?',key)}
  async fetch(req){
    const url=new URL(req.url),p=url.pathname,admin=isAdmin(p),post=req.method==='POST';
    let body={},sessionProof;
    if(admin){
      if(post){
        try{
          const reader=req.body.getReader(),decoder=new TextDecoder();
          let size=0,text='';
          while(true){
            const {done,value}=await reader.read();
            if(done)break;
            size+=value.byteLength;
            if(size>225000){reader.cancel();return fail('Request too large',413)}
            text+=decoder.decode(value,{stream:true});
          }
          body=JSON.parse(text+decoder.decode());
        }catch{return fail('Invalid input')}
        if(!body||typeof body!=='object')return fail('Invalid request');
      }
      const password=this.env.HDS_ADMIN_PASSWORD;
      if(p==='/admin/login'&&post){
        const now=Date.now(),limit=this.read('limit');
        if(limit&&limit.until>now&&limit.count>=10)return fail('Too many attempts. Try again in 10 minutes.',429);
        this.put('limit',limit&&limit.until>now?{...limit,count:limit.count+1}:{count:1,until:now+600000});
        if(typeof body.password!=='string'||body.password.length>1024||!(await equal(body.password,password))||body.username!=='admin')return fail('Invalid username or password.',401);
        this.drop('limit');
        const id=crypto.randomUUID()+crypto.randomUUID();
        const proof=Array.from(new Uint8Array(await digest(id+password))).join('.');
        this.put('session',{proof,host:url.host,end:now+28800000});
        return reply({ok:true},200,cookie(id,28800));
      }
      const id=req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-hds=([a-f0-9-]{72})(?:;|$)/)?.[1];
      if(!id)return fail('Sign in to continue.',401);
      const proof=Array.from(new Uint8Array(await digest(id+password))).join('.');
      const session=this.read('session');
      if(!session||session.host!==url.host||Date.now()>=session.end||session.proof!==proof)return fail('Sign in again.',401,cookie('',0));
      sessionProof=proof;
      if(p==='/admin/logout'&&post){this.drop('session');return reply({ok:true},200,cookie('',0))}
    }
    const scope=admin?url.searchParams.get('scope'):p==='/content.js'?'home':'archive';
    if(!['home','archive'].includes(scope))return fail('Unknown page',404);
    if(!admin && !this.read(scope+':release'))return new Response(null,{status:204});
    const path=scope==='home'?'/content.js':'/archive/';
    const response=await asset(this.env,url,path);
    if(!response.ok)return fail('Base page unavailable',503);
    if(!admin){
      const revision=this.read(scope+':release');
      const live=this.read(scope+':live');
      if(!live)return response;
      const text=compile(scope,await response.text(),live);
      const headers=new Headers(response.headers);
      for(const k of ['content-length','content-encoding','etag','last-modified','content-range'])headers.delete(k);
      headers.set('Cache-Control','no-store');
      headers.set('X-HDS-Revision',revision);
      return new Response(text,{headers});
    }
    const text=await response.text(),base=baseline(scope,text);
    if(this.read('session')?.proof!==sessionProof)return fail('Sign in again.',401);
    const get=k=>this.read(scope+':'+k),put=(k,d)=>this.put(scope+':'+k,d);
    const live=get('live')||base,draft=get('draft')||live,history=get('history')||[],version=get('version')||0;
    const state=()=>reply({draft:get('draft')||live,version:get('version')||0,history:get('history')||[],release:get('release')||'base'});
    if(p==='/admin/state'&&!post)return state();
    if(p==='/admin/preview'&&!post){
      if(Number(url.searchParams.get('v'))!==version)return fail('Refresh the editor.',409);
      if(scope==='archive'){
        const safe=JSON.stringify(draft).replaceAll('<','\\u003c');
        return html(text.replace(/<main id="main">[\s\S]*?<\/main>/,'<main id="main"></main>').replace(/<script id="catalog" type="application\/json">[\s\S]*?<\/script>/,()=>'<script id="catalog" type="application/json">'+safe+'</script>').replace('src="./reader.js"','src="/archive/reader.js"'),true);
      }
      const page=await (await asset(this.env,url,'/')).text();
      return html(page.replace(/(src|href)="(assets\/|favicon.png|style.css|script.js)/g,'$1="/$2').replace('src="content.js"','src="/admin/data.js?scope=home&v='+version+'"'),true);
    }
    if(p==='/admin/data.js'&&!post&&scope==='home'&&Number(url.searchParams.get('v'))===version)
      return new Response(compile(scope,text,draft),{headers:{...common,'Content-Type':'text/javascript; charset=utf-8'}});
    if(!post||p!=='/admin/edit')return fail('Unknown action',404);
    if(body.version!==version)return fail('Another tab saved changes. Reload before editing.',409);
    let next;
    try{
      if(body.action==='save')next=validate(scope,body.data,base);
      else if(body.action==='discard')next=live;
      else if(body.action==='restore'&&history.some(h=>h.id===body.id))next=get('prev:'+body.id);
      else if(body.action==='publish'){
        next=validate(scope,draft,base,true);
        compile(scope,text,next);
      }else return fail('Unknown action');
      if(!next||enc.encode(JSON.stringify(next)).length>210000)return fail('Reduce this page to 210 KB.',413);
    }catch(e){return fail(e.message||'Invalid page.')}
    this.ctx.storage.transactionSync(()=>{
      if(body.action==='publish'){
        const id=crypto.randomUUID();
        put('prev:'+id,live);
        history.unshift({id,time:Date.now()});
        if(history.length>10)this.drop(scope+':prev:'+history.pop().id);
        put('history',history);put('live',next);put('release',id);
      }
      put('draft',next);put('version',version+1);
    });
    return state();
  }
}
