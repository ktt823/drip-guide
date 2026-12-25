// 用瀏覽器跑完整流程，模擬手機功能：node tests/flow.js [截圖資料夾]
const {chromium}=require('playwright'),path=require('path'),ok=(c,m)=>{if(!c){console.error('失敗：'+m);process.exitCode=1}else console.log('通過：'+m)};
const out=process.argv[2],url='file://'+path.resolve(__dirname,'../app/src/main/assets/index.html');
const PHOTO='<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"><path d="M0 0h720v1280H0z" fill="#7d7066"/><path d="M90 200h540v860H90z" fill="#c98a70"/><text x="130" y="340" font-size="70" font-weight="900" fill="#fff">日曬耶加雪菲</text></svg>';
const PACK=`<div id="fake" style="position:fixed;inset:0;z-index:-1;background:#8d8378"><svg viewBox="0 0 412 915" width="100%" height="100%" preserveAspectRatio="xMidYMin slice"><defs><linearGradient id="q"><stop offset="0" stop-color="#d95f3b"/><stop offset=".55" stop-color="#ef8a5f"/><stop offset="1" stop-color="#c24d2c"/></linearGradient></defs><path d="M0 0h412v915H0z" fill="#7d7066"/><g transform="rotate(-4 206 270)"><rect x="70" y="98" width="280" height="390" rx="6" fill="#0005"/><rect x="62" y="88" width="280" height="390" rx="4" fill="url(#q)"/><path d="M62 112h280M62 454h280" stroke="#0003" stroke-dasharray="4 4" stroke-width="3"/><g fill="#fff" font-family="sans-serif"><text x="88" y="176" font-size="34" font-weight="900">日曬耶加雪菲</text><text x="88" y="208" font-size="17">衣索比亞　淺中焙</text><text x="88" y="330" font-size="19">內容量　10 g</text><text x="88" y="362" font-size="19">粉水比　1 : 15</text><text x="88" y="394" font-size="19">水　溫　90 - 92°C</text></g><path d="M262 88h34l-60 390h-34z" fill="#fff" opacity=".16"/></g></svg></div>`;
(async()=>{
 const b=await chromium.launch();
 await Promise.all([['a',412,915],['b',412,915],['a',360,640],['b',360,640]].map(async([skin,W,H])=>{
  const c=await b.newContext({viewport:{width:W,height:H},deviceScaleFactor:2,timezoneId:'Asia/Taipei',colorScheme:'light',isMobile:true,hasTouch:true}),p=await c.newPage();p.setDefaultTimeout(5000);
  p.on('pageerror',e=>ok(false,'程式錯誤 '+e.message));
  await p.addInitScript(s=>{const L=window.__calls=[];const k='__disk';window.Native={load:()=>localStorage.getItem(k)||JSON.stringify({skin:s}),save:t=>localStorage.setItem(k,t)};
   for(const n of ['scanStart','scanStop','torch','zoom','focus','pickImage','keepOn','exportLogs','importLogs','keepPhotos','checkUpdate','update','install'])Native[n]=(...a)=>{L.push([n,...a])};Native.savePhoto=()=>'p1.jpg';Native.alarm=(...a)=>{L.push(['alarm',...a]);return true}},skin);
  await p.route('**/photos/*',r=>r.fulfill({contentType:'image/svg+xml',body:PHOTO}));await p.clock.install({time:new Date('2026-12-24T22:30:00+08:00')});await p.goto(url);await p.evaluate(()=>fromNative('insets',{t:32,b:20}));
  const swipe=async()=>{await p.click('#tab1');await p.waitForFunction(()=>{const g=document.getElementById('pager');return g.scrollLeft>=g.clientWidth-1})};
  const h=()=>p.locator('h2').first().innerText(),shot=async n=>{const w=await p.evaluate(()=>document.documentElement.scrollWidth);if(w>W)ok(false,n+' 太寬 '+w);if(out&&W===412)await p.screenshot({path:`${out}/${skin}-${n}.png`});else if(out)await p.screenshot({path:`${out}/small-${skin}-${n}.png`})};
  await shot('home');
  ok(await p.evaluate(()=>{const r=document.getElementById('tab1').getBoundingClientRect();return r.top>0&&r.bottom<=innerHeight}),'首頁一打開就看得到「喝過的咖啡」');
  const seen=()=>p.evaluate(()=>['#goIce2','#plan button'].every(q=>{const r=document.querySelector(q).getBoundingClientRect();return r.top>=0&&r.bottom<=document.getElementById('pager').getBoundingClientRect().bottom}));
  ok(await seen(),'兩顆開始按鈕不用捲就看得到');ok(await p.evaluate(()=>[...document.querySelectorAll('.tab')].every(e=>e.offsetHeight>=48&&e.offsetWidth>=48)),'刊頭好按');
  {const cdp=await c.newCDPSession(p),T=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y}]}),drag=async(d,y)=>{const x=W/2-d/2;await T('touchStart',x,y);for(let i=1;i<=12;i++){await T('touchMove',x+d*i/12,y);await new Promise(r=>setTimeout(r,16))}await T('touchEnd')},at=i=>p.waitForFunction(i=>{const g=document.getElementById('pager');return Math.abs(g.scrollLeft-i*g.clientWidth)<1&&document.getElementById('tab'+i).getAttribute('aria-current')==='true'},i);
  await drag(-W*.7,H*.6);await at(1);await drag(W*.7,H*.6);await at(0);await drag(-W*.7,60);await at(1);await drag(W*.7,60);await at(0);ok(true,'手指左右滑會換頁，從刊頭滑也行')}
  await p.click('#goIce2');await shot('pick');await p.click('#scan');
  await p.evaluate(x=>document.body.insertAdjacentHTML('beforeend',x),PACK);
  const see=t=>p.evaluate(t=>fromNative('lines',t),t),L=(t,h=20)=>({t,h});
  for(let i=0;i<2;i++)await see([L('日曬耶加雪菲',40),L('衣索比亞',18),L('淺中焙'),L('內容量 10 g'),L('粉水比 1 : 15')]);
  await p.click('#aim',{position:{x:150,y:120}});await p.clock.runFor(200);await shot('scan');
  for(let i=0;i<2;i++)await see([L('水溫 90 - 92°C')]);await p.clock.runFor(1000);await p.evaluate(()=>document.getElementById('fake')?.remove());
  ok(await h()==='我讀到這些，對嗎？','四項讀齊會自動進到確認');ok(await p.inputValue('#c-name')==='日曬耶加雪菲'&&await p.inputValue('#c-dose')==='10'&&await p.inputValue('#c-temp')==='91','參數正確帶入');
  ok((await p.evaluate(()=>__calls.map(c=>c[0]))).includes('scanStop'),'離開掃描會關鏡頭');await shot('edit');
  await p.click('#begin');await shot('s1');await p.click('#next');await shot('s2');await p.click('#next');await p.click('#next');await p.click('#start');await p.clock.runFor(82000);await p.click('#next');await p.click('#start');
  await p.clock.runFor(33000);ok(await h()==='慢慢倒到 60g','第二次注水');await shot('pour');
  await p.reload();ok(await h()==='慢慢倒到 60g','中途被關掉能接著做');
  await p.clock.runFor(70000);ok(await h()==='拿掉濾包','注水結束自動下一步');await p.click('#next');await p.click('#next');await shot('taste');
  await p.click('#r-bad');await p.click('#w-bitter');await p.fill('#note','有柑橘味');await shot('done');await p.evaluate(()=>onBack());
  await p.click('#quit'); // 返回鍵退一步後離開
  await swipe();ok(await p.locator('.log li .thumb').count()===1,'紀錄有包裝照片');await shot('log');
  await p.click('.peek');await shot('photo');ok(await p.evaluate(()=>onBack())===true&&await p.locator('dialog').count()===0,'返回鍵關掉大圖');
  await p.click('[data-a=del]');ok(await p.locator('.log li').count()===0,'可以刪除');await p.click('#undo');ok(await p.locator('.log li').count()===1&&await p.evaluate(()=>{const g=document.getElementById('pager');return g.scrollLeft>=g.clientWidth-1}),'復原後還在紀錄頁');
  ok(await p.evaluate(()=>onBack())===true,'紀錄頁按返回鍵回到泡咖啡');await p.waitForFunction(()=>document.getElementById('pager').scrollLeft<1);
  await p.click('#goCold');await p.click('[data-a=use]');await p.click('#begin');for(let i=0;i<4;i++)await p.click('#next');await shot('fridge');await p.click('#fridge');await p.click('#alarm');
  ok(JSON.stringify((await p.evaluate(()=>__calls)).find(c=>c[0]==='alarm').slice(1,3))==='[7,30]','幫忙設 07:30 鬧鐘');await shot('night');await p.click('#home');
  ok((await p.innerText('.night')).includes('正在冰箱裡泡'),'首頁記得冰箱那瓶');
  await p.click('#goIce2');await p.click('#scan');for(let i=0;i<2;i++)await see([L('日曬 耶加雪菲'),L('10g')]);await p.click('#done');
  ok((await p.innerText('.note')).includes('89 度'),'同一包會套用上次的評價');
  ok(await p.evaluate(()=>onBack())===true,'返回鍵回上一頁');await p.click('#quit');ok(await p.evaluate(()=>onBack())===false,'首頁按返回鍵離開');
  {const last=n=>p.evaluate(n=>__calls.filter(c=>c[0]===n).length,n);await p.evaluate(()=>{const m=JSON.parse(localStorage.getItem('__disk')),k=Object.keys(m.logs).find(k=>m.logs[k].note);m.logs={[k]:{...m.logs[k],note:'舊的',rate:''},lnew:{...m.logs[k],id:'lnew',name:'新來的'}};fromNative('import',JSON.stringify(m))});
  const t=await p.innerText('.log');ok(t.includes('多了 1 筆')&&t.includes('有柑橘味')&&!t.includes('舊的')&&t.includes('新來的'),'匯入只補沒有的，不蓋掉新的紀錄');await p.evaluate(()=>fromNative('import','{"a":1}'));ok((await p.innerText('.log')).includes('不是咖啡紀錄'),'匯入別的檔案有提示');
  await p.evaluate(()=>fromNative('release',{v:'v9',now:'1',notes:''}));await p.click('#goIce2');await p.evaluate(()=>fromNative('update',{st:'ready'}));ok(await last('install')===0,'沖到一半不跳出安裝');await p.click('#quit');await p.click('#install');ok(await last('install')===1,'回首頁可以安裝');await p.evaluate(()=>fromNative('release',{v:'v1',now:'1',notes:''}))}
  await p.evaluate(()=>fromNative('import','{壞掉'));ok((await p.innerText('.log')).includes('不是咖啡紀錄'),'匯入壞檔有提示');
 await p.click('#check');await p.evaluate(()=>fromNative('release',{v:'1.2',now:'1.2',notes:'',ask:true}));ok((await p.innerText('.log')).includes('已經是最新版（1.2）')&&!await p.innerText('#up'),'沒有新版本會說明');
  await p.evaluate(()=>fromNative('release',{v:'v1.10',now:'1.9',notes:'冰手沖步驟更清楚。',ask:false}));await p.evaluate(()=>onBack());await p.waitForFunction(()=>document.getElementById('pager').scrollLeft<1);ok((await p.innerText('#up')).includes('有新版本 1.10'),'有新版本會通知');ok(await p.getAttribute('#tab0','aria-current')==='true','滑回來後「泡咖啡」有亮');await shot('update');
  await p.click('#update');await p.evaluate(()=>fromNative('update',{pct:45}));ok((await p.innerText('#up')).includes('45%')&&(await p.evaluate(()=>__calls.map(c=>c[0]))).includes('update'),'按更新會下載');await p.evaluate(()=>fromNative('update',{st:'fail'}));ok((await p.innerText('#up')).includes('重試'),'下載失敗可以重試');
 }));
 await b.close()})();
