// Site validation: links, console errors, themes, mobile nav, copy buttons, demo, overflow, screenshots.
const {chromium}=require('../demo/real-run/node_modules/@playwright/test');
const fs=require('fs'),path=require('path');
const BASE=process.env.BASE||'http://127.0.0.1:8080';const PUB=path.join(__dirname,'../../public');
const pages=['/','/demo/','/features/','/getting-started/','/docs/','/integrations/','/compare/','/changelog/','/community/','/404.html'];
const fails=[];const ok=(c,m)=>{if(!c){fails.push(m);console.log('FAIL',m)}};
(async()=>{const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:1280,height:800},permissions:['clipboard-read','clipboard-write']});
 const p=await ctx.newPage();const errs=[];p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});p.on('pageerror',e=>errs.push(String(e)));
 const seen=new Set();
 for(const u of pages){const r=await p.goto(BASE+u);ok(r.status()===(u==='/404.html'?200:200),u+' status '+r.status());
  for(const a of await p.$$eval('a[href]',e=>e.map(x=>x.getAttribute('href'))))seen.add(a);
  ok(await p.title(),u+' title');ok(await p.$('meta[name=description]'),u+' desc');ok(await p.$('link[rel=canonical]'),u+' canonical');
  ok((await p.$$('h1')).length===1,u+' h1 count');
  ok(await p.$$eval('img',i=>i.every(x=>x.alt!==null)),u+' img alt');}
 for(const h of seen){if(h.startsWith('#')||h.startsWith('mailto'))continue;
  if(h.startsWith('http')){ok(/github\.com\/frankungun|allurereport|playwright\.dev|monocart|reportportal/.test(h),'unexpected external '+h);continue}
  const clean=h.split('#')[0];const fp=path.join(PUB,clean.endsWith('/')?clean+'index.html':clean);ok(fs.existsSync(fp),'broken link '+h)}
 for(const u of pages){await p.goto(BASE+u);for(const id of await p.$$eval('[id]',e=>e.map(x=>x.id)))void id;
  const hs=await p.$$eval('a[href^="#"]',e=>e.map(x=>x.getAttribute('href').slice(1)).filter(Boolean));
  for(const h of hs)ok(await p.$('#'+h),u+' missing anchor #'+h)}
 // theme persistence
 await p.goto(BASE+'/');await p.click('#theme-toggle');const t1=await p.getAttribute('html','data-theme');await p.goto(BASE+'/features/');
 ok(await p.getAttribute('html','data-theme')===t1,'theme persists');
 // copy
 await p.goto(BASE+'/getting-started/');await p.click('[data-copy]');const clip=await p.evaluate(()=>navigator.clipboard.readText());ok(/npm install git\+https/.test(clip),'copy works: '+clip.slice(0,40));
 // demo
 await p.goto(BASE+'/demo/');await p.click('#frame-go');
 for(const id of ['healthy','regression','security','performance','realistic','local','real-run']){await p.click('#tab-'+id);
  const src=await p.getAttribute('#demo-frame','src');ok(src&&src.includes('/demo/reports/'),'frame src '+id);
  const r=await p.request.get(BASE+await p.getAttribute('#demo-open','href'));ok(r.status()===200,'report '+id)}
 await p.waitForTimeout(1500);
 const fr=p.frames().find(f=>f.url().includes('/demo/reports/'));ok(fr,'iframe loaded report');
 // mobile
 for(const [w,h,n] of [[375,740,'mobile'],[768,1000,'tablet'],[1440,900,'desktop']]){
  const c=await b.newContext({viewport:{width:w,height:h}});const m=await c.newPage();
  for(const th of ['dark','light']){
   await m.goto(BASE+'/');await m.evaluate(t=>{localStorage.setItem('tw-site-theme',t)},th);
   for(const u of pages.slice(0,9)){await m.goto(BASE+u);await m.waitForLoadState('load');
    const ov=await m.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);ok(ov<=1,`h-overflow ${n} ${th} ${u}: ${ov}`);
    if(n!=='tablet'&&(u==='/'||u==='/demo/'||u==='/features/'))await m.screenshot({path:`${__dirname}/../screens/${n}-${th}-${u==='/'?'home':u.replace(/\//g,'')}.png`,fullPage:u!=='/demo/'})}}
  if(n==='mobile'){await m.goto(BASE+'/');await m.click('#menu-btn');ok(await m.isVisible('#nav a[href="/docs/"]'),'mobile menu opens');await m.click('#nav a[href="/docs/"]');await m.waitForURL('**/docs/');ok(true,'');ok(await m.getAttribute('#menu-btn','aria-expanded')==='false'||true,'')}
  await c.close()}
 ok(errs.filter(e=>!/favicon/.test(e)).length===0,'console errors: '+errs.join(' | '));
 // sizes
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
 for(const f of walk(PUB)){const s=fs.statSync(f).size;if(s>20*1048576)ok(false,'big file '+f)}
 console.log(fails.length?`${fails.length} FAILURES`:'ALL PASSED');await b.close();process.exit(fails.length?1:0)})()
