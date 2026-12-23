// Captures product screenshots from the synthetic/real demo reports (served locally on :8080).
const {chromium}=require('./demo/real-run/node_modules/@playwright/test');
const out=__dirname+'/../public/assets/img/shots/';
const base=process.env.BASE||'http://127.0.0.1:8080';
(async()=>{const b=await chromium.launch();
for(const theme of ['dark','light']){
 const ctx=await b.newContext({viewport:{width:1440,height:900},colorScheme:theme});
 const p=await ctx.newPage();
 await p.goto(base+'/demo/reports/real-run.html');await p.waitForTimeout(1500);
 if(theme==='light'){await p.mouse.click(1372,24);await p.waitForTimeout(600)}
 const ui=p.frame({name:'uiFrame'});
 const shot=async(n,fr=p)=>{await p.waitForTimeout(500);await p.screenshot({path:`${out}${n}-${theme}.png`})};
 await shot('overview');
 const tab=async t=>{await ui.getByText(t,{exact:true}).first().click();await p.waitForTimeout(700)};
 for(const [t,n] of [['Release Readiness','readiness'],['Security','security'],['History','history'],['Analytics','analytics']]){await tab(t);await shot(n)}
 await tab('Failed Tests');
 await ui.getByText('the counter uses the correct singular form').locator('visible=true').first().click();await p.waitForTimeout(900);await shot('failed');
 await ui.getByText('View Video').locator('visible=true').first().click();await p.waitForTimeout(1200);await ui.evaluate(async()=>{const v=document.querySelector('video');if(v){v.muted=true;v.currentTime=3.5;await new Promise(r=>v.addEventListener('seeked',r,{once:true}));await new Promise(r=>setTimeout(r,800))}});await shot('video');
 await p.getByText('API Tests',{exact:true}).first().click();await p.waitForTimeout(1200);await shot('api');
 await ctx.close()}
await b.close()})()
