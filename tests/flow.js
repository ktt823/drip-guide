// 用瀏覽器跑完整流程，模擬手機功能：node tests/flow.js [截圖資料夾]
const {chromium}=require('playwright'),path=require('path'),ok=(c,m)=>{if(!c){console.error('失敗：'+m);process.exitCode=1}else console.log('通過：'+m)};
const out=process.argv[2],url='file://'+path.resolve(__dirname,'../app/src/main/assets/index.html');
const PACK=`<div id="fake" style="position:fixed;inset:0;z-index:-1;background:#8d8378"><svg viewBox="0 0 412 915" width="100%" height="100%" preserveAspectRatio="xMidYMin slice"><defs><linearGradient id="q"><stop offset="0" stop-color="#d95f3b"/><stop offset=".55" stop-color="#ef8a5f"/><stop offset="1" stop-color="#c24d2c"/></linearGradient></defs><path d="M0 0h412v915H0z" fill="#7d7066"/><g transform="rotate(-4 206 270)"><rect x="70" y="98" width="280" height="390" rx="6" fill="#0005"/><rect x="62" y="88" width="280" height="390" rx="4" fill="url(#q)"/><path d="M62 112h280M62 454h280" stroke="#0003" stroke-dasharray="4 4" stroke-width="3"/><g fill="#fff" font-family="sans-serif"><text x="88" y="176" font-size="34" font-weight="900">日曬耶加雪菲</text><text x="88" y="208" font-size="17">衣索比亞　淺中焙</text><text x="88" y="330" font-size="19">內容量　10 g</text><text x="88" y="362" font-size="19">粉水比　1 : 15</text><text x="88" y="394" font-size="19">水　溫　90 - 92°C</text></g><path d="M262 88h34l-60 390h-34z" fill="#fff" opacity=".16"/></g></svg></div>`;
(async()=>{
 const b=await chromium.launch();
 await Promise.all([['a',412,915],['b',412,915],['a',360,640],['b',360,640]].map(async([skin,W,H])=>{
  const c=await b.newContext({viewport:{width:W,height:H},deviceScaleFactor:2,timezoneId:'Asia/Taipei',colorScheme:'light',isMobile:true,hasTouch:true}),p=await c.newPage();p.setDefaultTimeout(5000);
  p.on('pageerror',e=>ok(false,'程式錯誤 '+e.message));
  await p.addInitScript(s=>{const L=window.__calls=[];const k='__disk';window.Native={load:()=>localStorage.getItem(k)||JSON.stringify({skin:s}),save:t=>localStorage.setItem(k,t)};
   for(const n of ['scanStart','scanStop','torch','zoom','focus','pickImage','keepOn','exportLogs','importLogs'])Native[n]=(...a)=>{L.push([n,...a])};Native.alarm=(...a)=>{L.push(['alarm',...a]);return true}},skin);
  await p.clock.install({time:new Date('2026-12-24T22:30:00+08:00')});await p.goto(url);await p.evaluate(()=>fromNative('insets',{t:32,b:20}));
  const h=()=>p.locator('h2').first().innerText(),shot=async n=>{const w=await p.evaluate(()=>document.documentElement.scrollWidth);if(w>W)ok(false,n+' 太寬 '+w);if(out&&W===412)await p.screenshot({path:`${out}/${skin}-${n}.png`});else if(out)await p.screenshot({path:`${out}/small-${skin}-${n}.png`})};
  await shot('home');await p.click('#goIce2');await shot('pick');await p.click('#scan');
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
  await p.locator('.log').scrollIntoViewIfNeeded();await p.evaluate(()=>scrollTo(0,9e5));await shot('log');
  await p.click('#goCold');await p.click('[data-a=use]');await p.click('#begin');for(let i=0;i<4;i++)await p.click('#next');await shot('fridge');await p.click('#fridge');await p.click('#alarm');
  ok(JSON.stringify((await p.evaluate(()=>__calls)).find(c=>c[0]==='alarm').slice(1,3))==='[7,30]','幫忙設 07:30 鬧鐘');await shot('night');await p.click('#home');
  ok((await p.innerText('.night')).includes('正在冰箱裡泡'),'首頁記得冰箱那瓶');
  await p.click('#goIce2');await p.click('#scan');for(let i=0;i<2;i++)await see([L('日曬 耶加雪菲'),L('10g')]);await p.click('#done');
  ok((await p.innerText('.note')).includes('89 度'),'同一包會套用上次的評價');
  ok(await p.evaluate(()=>onBack())===true,'返回鍵回上一頁');await p.click('#quit');ok(await p.evaluate(()=>onBack())===false,'首頁按返回鍵離開');
  await p.evaluate(()=>fromNative('import','{壞掉'));ok((await p.innerText('.log')).includes('不是咖啡紀錄'),'匯入壞檔有提示');
 }));
 await b.close()})();
