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
   for(const n of ['scanStart','scanStop','snapStart','snap','snapPick','trim','torch','zoom','focus','pickImage','keepOn','exportLogs','importLogs','keepPhotos','checkUpdate','update','install'])Native[n]=(...a)=>{L.push([n,...a])};Native.savePhoto=()=>'p1.jpg';Native.alarm=(...a)=>{L.push(['alarm',...a]);return true}},skin);
  await p.route('**/photos/*',r=>r.fulfill({contentType:'image/svg+xml',body:PHOTO}));await p.clock.install({time:new Date('2026-12-24T22:30:00+08:00')});await p.goto(url);await p.evaluate(()=>fromNative('insets',{t:32,b:20}));
  const swipe=async()=>{await p.click('#tab1');await p.waitForFunction(()=>{const g=document.getElementById('pager');return g.scrollLeft>=g.clientWidth-1})};
  const h=()=>p.locator('h2').first().innerText(),shot=async n=>{const w=await p.evaluate(()=>document.documentElement.scrollWidth);if(w>W)ok(false,n+' 太寬 '+w);if(out&&W===412)await p.screenshot({path:`${out}/${skin}-${n}.png`});else if(out)await p.screenshot({path:`${out}/small-${skin}-${n}.png`})};
  await shot('home');
  ok(await p.evaluate(()=>{const r=document.getElementById('tab1').getBoundingClientRect();return r.top>0&&r.bottom<=innerHeight}),'首頁一打開就看得到「喝過的咖啡」');
  const seen=()=>p.evaluate(()=>['#goIce2','#goCold'].every(q=>{const r=document.querySelector(q).getBoundingClientRect();return r.top>=0&&r.bottom<=document.getElementById('pager').getBoundingClientRect().bottom+1}));
  // 半版裡每隔 12px 點一次：除了改時間那一行，全都要算在同一塊
  const whole=()=>p.evaluate(()=>[['.ice','goIce2'],['.night','goCold']].every(([q,id])=>{const r=document.querySelector('.home '+q).getBoundingClientRect();let n=0;for(let y=r.top+2;y<r.bottom-1;y+=12)for(let x=2;x<r.width;x+=12){const e=document.elementFromPoint(x,y);if(e.closest('label'))continue;if(e.id!==id)return false;n++}return n>200}));
  ok(await seen(),'上下兩個半版不用捲就看得完');ok(await whole(),'半版整塊都點得到');await p.click('#goCold',{position:{x:W-6,y:6}});ok(await h()==='這次泡哪一包？'&&(await p.evaluate(()=>JSON.parse(localStorage.getItem('__disk')).state.mode))==='cold','點下半的角落就開始冷泡');await p.evaluate(()=>onBack());await p.click('#drink');ok(await p.locator('#drink').count()===1,'點時間不會跳走');ok(await p.evaluate(()=>[...document.querySelectorAll('.tab')].every(e=>e.offsetHeight>=48&&e.offsetWidth>=48)),'刊頭好按');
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
  await p.click('#r-bad');await p.clock.runFor(500);await p.click('#w-bitter');await p.clock.runFor(500);await p.fill('#note','有柑橘味');await shot('done');await p.evaluate(()=>onBack());
  await p.click('#quit'); // 返回鍵退一步後離開
  await swipe();ok(await p.locator('.album li img').count()===1,'相簿有包裝照片');ok((await p.innerText('.album')).includes('不好喝，太苦或太澀')&&await p.locator('.album .pack .k-bitter').count()===1,'相簿看得到原因');await shot('log');
  await p.click('#as-list');ok(await p.locator('.list li img').count()===1&&(await p.innerText('.list')).includes('不好喝，太苦或太澀')&&await p.locator('.list .k-bitter').count()===1,'可以換成列表，也看得到原因');await shot('list');await p.reload();await p.evaluate(()=>fromNative('insets',{t:32,b:20}));await swipe();ok(await p.locator('.list li').count()===1,'記得上次選列表');await p.click('#as-album');
  await p.click('.album li .cell');const t1=await p.innerText('.one');ok(await h()==='日曬耶加雪菲'&&['不好喝','有柑橘味','太苦','91 度'].every(x=>t1.includes(x)),'點一杯看得到評價、備註和參數');await shot('one');
  await p.click('.peek');await shot('photo');ok(await p.evaluate(()=>onBack())===true&&await p.locator('dialog').count()===0,'返回鍵關掉大圖');
  await p.click('[data-a=del]');ok(await p.locator('.log li').count()===0,'可以刪除');await p.click('#undo');ok(await p.locator('.log li').count()===1&&await p.evaluate(()=>{const g=document.getElementById('pager');return g.scrollLeft>=g.clientWidth-1}),'復原後還在紀錄頁');
  ok(await p.evaluate(()=>onBack())===true,'紀錄頁按返回鍵回到泡咖啡');await p.waitForFunction(()=>document.getElementById('pager').scrollLeft<1);
  await p.click('#goCold',{position:{x:20,y:20}});await p.click('[data-a=use]');await p.click('#begin');for(let i=0;i<4;i++)await p.click('#next');await shot('fridge');await p.click('#fridge');await p.click('#alarm');
  ok(JSON.stringify((await p.evaluate(()=>__calls)).find(c=>c[0]==='alarm').slice(1,3))==='[7,30]','幫忙設 07:30 鬧鐘');await shot('night');await p.click('#home');
  ok((await p.innerText('.night')).includes('正在冰箱裡泡'),'首頁記得冰箱那瓶');
  await p.click('#goIce2');await p.click('#scan');for(let i=0;i<2;i++)await see([L('日曬 耶加雪菲'),L('10g')]);await p.click('#done');
  ok((await p.innerText('.note')).includes('89 度'),'同一包會套用上次的評價');
  ok(await p.evaluate(()=>onBack())===true,'返回鍵回上一頁');await p.click('#quit');ok(await p.evaluate(()=>onBack())===false,'首頁按返回鍵離開');
  {const last=n=>p.evaluate(n=>__calls.filter(c=>c[0]===n).length,n);await p.evaluate(()=>{const m=JSON.parse(localStorage.getItem('__disk')),k=Object.keys(m.logs).find(k=>m.logs[k].note);m.logs={[k]:{...m.logs[k],note:'舊的',rate:''},lnew:{...m.logs[k],id:'lnew',name:'新來的'}};fromNative('import',JSON.stringify(m))});
  const t=await p.innerText('.log'),ns=await p.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('__disk')).logs).map(l=>l.note));ok(t.includes('多了 1 筆')&&t.includes('新來的')&&ns.includes('有柑橘味')&&t.includes('不好喝'),'匯入只補沒有的，不蓋掉新的紀錄');await p.evaluate(()=>fromNative('import','{"a":1}'));ok((await p.innerText('.log')).includes('不是咖啡紀錄'),'匯入別的檔案有提示');
  await p.evaluate(()=>fromNative('release',{v:'v9',now:'1',notes:''}));await p.click('#goIce2');await p.evaluate(()=>fromNative('update',{st:'ready'}));ok(await last('install')===0,'沖到一半不跳出安裝');await p.click('#quit');await p.click('#install');ok(await last('install')===1,'回首頁可以安裝');await p.evaluate(()=>fromNative('release',{v:'v1',now:'1',notes:''}))}
  await p.evaluate(()=>fromNative('import','{壞掉'));ok((await p.innerText('.log')).includes('不是咖啡紀錄'),'匯入壞檔有提示');
 await p.click('#check');await p.evaluate(()=>fromNative('release',{v:'1.2',now:'1.2',notes:'',ask:true}));ok((await p.innerText('.log')).includes('已經是最新版（1.2）')&&!await p.innerText('#up'),'沒有新版本會說明');
  await p.evaluate(()=>fromNative('release',{v:'v1.10',now:'1.9',notes:'冰手沖步驟更清楚。',ask:false}));await p.evaluate(()=>onBack());await p.waitForFunction(()=>document.getElementById('pager').scrollLeft<1);ok((await p.innerText('#up')).includes('有新版本 1.10'),'有新版本會通知');ok(await p.getAttribute('#tab0','aria-current')==='true','滑回來後「泡咖啡」有亮');await shot('update');
  await p.click('#update');await p.evaluate(()=>fromNative('update',{pct:45}));ok((await p.innerText('#up')).includes('45%')&&(await p.evaluate(()=>__calls.map(c=>c[0]))).includes('update'),'按更新會下載');await p.evaluate(()=>fromNative('update',{st:'fail'}));ok((await p.innerText('#up')).includes('重試'),'下載失敗可以重試');
  await front(p,{skin,shot,h,W,H});
 }));
 await Promise.all(['a','b'].flatMap(skin=>[[360,792,41,16],[360,640,24,16],[412,915,41,16]].map(z=>rating(b,skin,...z))));
 await b.close()})();

// 評分：每個答案一整塊都點得到、不用捲，說了什麼和下次改什麼都看得到
async function rating(b,skin,W,H,t,bot){
  const c=await b.newContext({viewport:{width:W,height:H},timezoneId:'Asia/Taipei',colorScheme:'light',isMobile:true,hasTouch:true}),p=await c.newPage(),at=+new Date('2026-12-24T09:00:00+08:00'),tag=`（${skin} ${W}x${H}）`;p.setDefaultTimeout(5000);
  p.on('pageerror',e=>ok(false,'程式錯誤 '+e.message));
  const x={shop:'範例咖啡',roast:'中焙',dose:10,ratio:15,temp:90,status:'done'},logs={i:{...x,id:'i',name:'範例日曬',mode:'ice',at},c:{...x,id:'c',name:'範例冷泡',mode:'cold',at:at-1e6},long:{...x,id:'long',name:'範例名字很長很長的咖啡'.repeat(6),mode:'cold',at:at-2e6},no:{...x,id:'no',name:'',shop:'',mode:'ice',at:at-3e6},old:{...x,id:'old',name:'範例舊紀錄',mode:'ice',rate:'ok',at:at-4e6}};
  await p.addInitScript(([s,l])=>{window.Native={load:()=>localStorage.getItem('__disk')||JSON.stringify({skin:s,logs:l}),save:t=>localStorage.setItem('__disk',t)};for(const n of ['scanStop','keepOn','keepPhotos','checkUpdate'])Native[n]=()=>{}},[skin,logs]);
  await p.clock.install({time:new Date(at+6e5)});await p.goto(url);await p.evaluate(([t,b])=>fromNative('insets',{t,b}),[t,bot]);
  const calm=()=>p.clock.runFor(500),disk=async id=>(await p.evaluate(()=>JSON.parse(localStorage.getItem('__disk')).logs))[id];
  const open=async id=>{await p.evaluate(id=>document.querySelector(`[data-a=cup][data-id=${id}]`).click(),id)},rate=async id=>{await open(id);await p.click('.one [data-a=rate]');await calm()};
  // 題目下面每隔 10px 點一次，都要算在某個答案上，而且每個答案都碰得到
  const bands=ids=>p.evaluate(ids=>{const D=document.documentElement;if(D.scrollHeight>innerHeight||D.scrollWidth>innerWidth)return false;const n={};
    for(let y=document.querySelector('.rate .top').getBoundingClientRect().bottom+1;y<innerHeight;y+=10)for(let x=1;x<innerWidth;x+=10){const b=document.elementFromPoint(x,y).closest('button');if(!b)return false;n[b.id]=1}
    return Object.keys(n).sort().join()===[...ids].sort().join()&&ids.every(i=>{const r=document.getElementById(i).getBoundingClientRect();return r.left===0&&r.width===innerWidth&&r.height>=64&&r.bottom<=innerHeight+.5})},ids);
  const fits=()=>p.evaluate(()=>document.documentElement.scrollHeight<=innerHeight&&document.documentElement.scrollWidth<=innerWidth);
  // 文字不能被切掉，也不能小於 20px
  const text=()=>p.evaluate(()=>[...document.querySelectorAll('.rate *')].filter(e=>!e.closest('svg')&&[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim())).every(e=>[20,32,96].includes(parseFloat(getComputedStyle(e).fontSize))&&e.getBoundingClientRect().right<=innerWidth));
  const R=['r-good','r-ok','r-bad'],Y=['w-bitter','w-weak','w-sour','w-none'];
  for(const id of ['i','c']){
    await rate(id);ok(await bands(R)&&await text(),'好喝嗎？三塊填滿，不用捲'+tag);
    const s=await p.locator('#r-ok').boundingBox();await p.mouse.click(W-3,s.y+3);ok(await p.locator('#w-weak').count()===1&&(await disk(id)).rate==='ok','點「普通」的角落也算'+tag);
    await p.mouse.click(W/2,s.y+30);ok(!(await disk(id)).why,'連點兩下不會誤選原因'+tag);await calm();
    ok(await bands(Y)&&await text(),'哪裡不對？四塊填滿，不用捲'+tag);await p.locator('#w-weak').click({position:{x:W-4,y:4}});await calm();const l=await disk(id);ok(l.rate==='ok'&&l.why==='weak','存的格式不變'+tag);
    const say=await p.innerText('.rate');ok(await fits()&&await text()&&['普通','太淡'].every(x=>say.includes(x))&&await p.getAttribute('.turn','aria-label')===(id==='i'?'從 90 度改成 92 度':'從 150 g改成 140 g'),'記好了說清楚評價和下次的改變，不用捲'+tag);
    await p.click('#redo',{position:{x:W-5,y:5}});await calm();ok(await p.locator('#r-good').count()===1,'整塊都能重選'+tag);
    // 沒選完就離開，舊評價和備註都要在；選完才換
    const held=async()=>{const l=await disk(id);return l.rate==='ok'&&l.why==='weak'};ok(await held(),'重選還沒選完，舊評價還在'+tag);await p.click('#back');ok(await held(),'重選一半離開，舊評價還在'+tag);
    await rate(id);await p.click('#r-bad');await calm();ok(await p.locator('#w-sour').count()===1&&await held(),'改評價選到一半，舊評價還在'+tag);
    await p.reload();await p.evaluate(([t,b])=>fromNative('insets',{t,b}),[t,bot]);ok(await p.locator('#w-sour').count()===1&&(await p.innerText('.rate')).includes('你說不好喝')&&await held(),'App 被關掉，接著選，舊評價還在'+tag);
    await p.evaluate(()=>onBack());ok(await held(),'按手機返回鍵，舊評價還在'+tag);
    await rate(id);await p.click('#r-bad');await calm();await p.click('#w-sour');await calm();{const l=await disk(id);ok(l.rate==='bad'&&l.why==='sour','選完才換成新的'+tag)}
    await p.click('#redo');await calm();await p.click('#r-good');await calm();{const l=await disk(id);ok(l.rate==='good'&&!l.why&&await p.locator('#home').count()===1,'改成好喝，原因一起清掉'+tag)}
    await p.click('#redo');await calm();
    await p.click('#r-ok');await calm();await p.click('#w-weak');await calm();await p.fill('#note','範例備註');await p.click('#home',{position:{x:W-5,y:5}});await calm();ok((await disk(id)).note==='範例備註','存好回首頁'+tag);
  }
  await rate('long');ok(await bands(R),'名字很長也不用捲'+tag);await p.click('#r-good');await calm();ok(await fits(),'說好喝也不用捲'+tag);await p.click('#back');
  await rate('no');await p.click('#r-bad');await calm();await p.click('#w-weak');await calm();ok(await fits(),'沒有名字的提示放得下'+tag);await p.click('#home');
  await p.evaluate(()=>onBack());for(const v of ['album','list']){await p.evaluate(v=>document.getElementById('as-'+v).click(),v);const cell=p.locator('[data-a=cup][data-id=i]'),o=await p.innerText('[data-a=cup][data-id=old]');ok((await cell.innerText()).includes('普通，太淡')&&await cell.locator('.k-weak').count()===1&&o.includes('普通')&&!o.includes('，太'),`${v==='album'?'相簿':'列表'}看得到太淡，舊紀錄照常`+tag)}
  await open('i');ok((await p.innerText('.said')).includes('普通，太淡')&&(await p.innerText('.said')).includes('範例備註'),'那一杯看得到太淡和備註'+tag);
  await c.close();
}

// 補拍正面：確認頁和舊紀錄都能換照片，取消就什麼都不動
async function front(p,{skin,shot,h,W,H}){
  const calls=n=>p.evaluate(n=>__calls.filter(c=>c[0]===n),n),disk=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('__disk'))),calm=()=>p.clock.runFor(1100);
  const no=async()=>(await calls('snapStart')).at(-1)[1],reply=async x=>{await p.evaluate(x=>fromNative('shot',x),{n:await no(),...x});await calm()};
  const fake=()=>p.evaluate(x=>document.body.insertAdjacentHTML('beforeend',x),PACK),unfake=()=>p.evaluate(()=>document.getElementById('fake')?.remove());
  const inView=l=>l.evaluateAll(es=>es.length>0&&es.every(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.left>=0&&r.bottom<=innerHeight&&r.right<=innerWidth}));
  const back=()=>p.evaluate(()=>onBack()),src=()=>p.locator('.shot img').getAttribute('src'),fields=async()=>{const o={};for(const k of ['name','shop','dose','ratio','temp','roast'])o[k]=await p.inputValue('#c-'+k);return JSON.stringify(o)};

  // 自己填，原本沒有照片
  await p.evaluate(()=>fromNative('insets',{t:32,b:20}));await calm();await p.click('#goIce2');await p.click('#manual');await calm();ok(await inView(p.locator('#snap')),'自己填也看得到拍照按鈕');await shot('edit-nophoto');
  await p.fill('#c-name','阿里山蜜處理');await p.fill('#c-shop','巷口咖啡');await p.fill('#c-dose','12.5');await p.fill('#c-ratio','16');await p.fill('#c-temp','88');const typed=await fields();
  await p.click('#snap');await fake();ok(await p.evaluate(()=>document.documentElement.classList.contains('live'))&&(await calls('snapStart')).length===1,'拍照畫面透明，露出鏡頭');
  ok(await inView(p.locator('.scan button')),'拍照畫面的按鈕不用捲動');await p.click('#aim',{position:{x:120,y:90}});ok((await calls('focus')).length>0,'點畫面可以對焦');await p.clock.runFor(200);await shot('snap');
  await p.click('#torch');ok((await calls('torch')).at(-1)[1]===true&&await p.getAttribute('#torch','aria-pressed')==='true','拍照可以補光');
  await p.evaluate(()=>{const s=document.getElementById('shutter');s.click();s.click();document.getElementById('shutter').click()});
  const sent=await calls('snap');ok(sent.length===1&&sent[0].slice(2).every(v=>v>=0&&v<=1),'連按快門只拍一張');await shot('snap-busy');
  await reply({err:'沒有拍成功，再按一次。',off:false});ok((await p.innerText('.sheet')).includes('再按一次')&&await p.isEnabled('#shutter'),'拍失敗有說明，可以再按');
  await p.click('#shutter');await p.evaluate(()=>fromNative('shot',{n:-1,photo:'wrong.jpg'}));ok(await p.locator('.look').count()===0,'不是這次拍的不理');
  await reply({photo:'p2.jpg'});await unfake();ok(await h()==='這張可以嗎？'&&await inView(p.locator('.look button, .look img')),'拍完先看照片');ok(!await p.evaluate(()=>document.documentElement.classList.contains('live')),'拍完關掉鏡頭畫面');await shot('snap-look');
  await p.click('#retake');ok((await calls('snapStart')).length===2&&await p.locator('#shutter').count()===1,'可以重拍');await p.click('#shutter');await reply({photo:'p3.jpg'});
  await p.click('#usePhoto');await calm();ok((await src()).endsWith('p3.jpg')&&await fields()===typed,'用這張之後，填好的資料都還在');await shot('edit-photo');
  // 取消：拍了不用、返回鍵、返回鈕
  await p.click('#snap');await p.click('#shutter');await reply({photo:'p4.jpg'});ok(await back()===true&&(await src()).endsWith('p3.jpg')&&await fields()===typed,'拍了不用，返回鍵回確認頁，照片沒換');await calm();
  await p.click('#snap');await p.click('#back');ok((await src()).endsWith('p3.jpg')&&await fields()===typed,'沒拍就返回，照片沒換');await calm();
  {const old=await no();await p.click('#snap');await p.click('#shutter');await back();await calm();await p.click('#snap');await p.evaluate(n=>fromNative('shot',{n,photo:'late.jpg'}),old+1);ok(await p.locator('.look').count()===0,'上一次慢到的照片不會跑進來')}
  // 選照片、拍到一半 App 被關掉
  await p.click('#album');ok((await calls('snapPick')).at(-1)[1]===await no(),'可以從相簿選');await reply({photo:'p5.jpg'});ok(await h()==='這張可以嗎？','相簿的照片也先看過');
  await p.reload();await p.evaluate(()=>fromNative('insets',{t:32,b:20}));ok((await src()).endsWith('p3.jpg')&&await fields()===typed,'拍照中 App 被關掉，回到確認頁');
  // 沒有權限、相機沒反應
  await p.click('#snap');await reply({err:'沒有相機權限。請到手機設定裡允許，或選照片。',off:true});ok((await p.innerText('.sheet')).includes('沒有相機權限')&&await p.isEnabled('#album')&&await inView(p.locator('.scan button, .sheet .note')),'沒有權限有說明，還能選照片');await shot('snap-off');
  await p.click('#retake');ok(await p.locator('#shutter').count()===1&&await p.locator('.sheet .note').count()===0,'可以重試開相機');
  await p.click('#shutter');await p.clock.runFor(10500);ok((await p.innerText('.sheet')).includes('相機沒有反應')&&(await calls('scanStop')).length>0,'相機沒反應不會卡住');await calm();await back();ok(await fields()===typed,'相機失敗後返回，資料還在');await calm();
  await p.click('#begin');ok((await disk()).state.c.photo==='p3.jpg','新照片跟著這杯');await p.click('#quit');

  // 舊紀錄：兩筆共用同一張，再加一筆沒照片的
  await p.evaluate(()=>{const m=JSON.parse(localStorage.getItem('__disk')),b={name:'共用照片',shop:'甲',roast:'中焙',dose:11,ratio:15.5,temp:88,baseRatio:15,photo:'same.jpg',mode:'ice',status:'done',rate:'ok',note:'備註',at:Date.now()-9e6},x={app:'drip-guide',logs:{q1:{...b,id:'q1'},q2:{...b,id:'q2',at:b.at-9e6},q3:{...b,id:'q3',name:'沒照片的',photo:'',at:Date.now()-1e6}}};fromNative('import',JSON.stringify(x))});
  await p.click('#tab1');await p.waitForFunction(()=>{const g=document.getElementById('pager');return g.scrollLeft>=g.clientWidth-1});
  const cell=id=>p.locator(`[data-a=cup][data-id=${id}]`),link=id=>p.locator(`[data-a=snap][data-id=${id}]`),was=(await disk()).logs;
  await cell('q3').click();ok(await link('q3').innerText()==='拍照片','沒照片的紀錄可以拍');await back();await cell('q1').click();ok(await link('q1').innerText()==='換照片','有照片的紀錄可以換');
  const top=()=>p.evaluate(()=>document.querySelector('.log').scrollTop);
  await link('q1').click();await p.click('#shutter');await reply({photo:'n1.jpg'});await p.click('#usePhoto');await calm();
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);let now=(await disk()).logs;ok(same(now,{...was,q1:{...was.q1,photo:'n1.jpg'}}),'只換這一筆的照片，共用舊照片的那筆不變');
  ok(await h()==='共用照片'&&(await p.getAttribute('.one img','src')).endsWith('n1.jpg'),'拍完回到那一杯');await shot('one-photo');await p.click('#back');ok(await p.getAttribute('#tab1','aria-current')==='true','返回後在喝過的咖啡');
  await cell('q2').scrollIntoViewIfNeeded();await p.evaluate(()=>{document.querySelector('.log').scrollTop+=40});const y=await top();await cell('q2').click();await link('q2').click();await p.click('#shutter');await reply({photo:'n2.jpg'});await back();await calm();ok(await h()==='共用照片','不用這張，回到那一杯');await back();ok(y>0&&same((await disk()).logs,now)&&Math.abs(await top()-y)<2,'紀錄拍了不用，照片沒換，停在原來的位置');
  await cell('q3').click();await link('q3').click();await p.reload();await p.evaluate(()=>fromNative('insets',{t:32,b:20}));ok(await h()==='沒照片的'&&same((await disk()).logs,now),'從紀錄拍照時 App 被關掉，回到那一杯');
  await link('q3').click();await p.click('#shutter');await reply({photo:'n3.jpg'});await p.click('#usePhoto');ok(same((await disk()).logs,{...now,q3:{...now.q3,photo:'n3.jpg'}})&&await link('q3').innerText()==='換照片','沒照片的舊紀錄可以補');await calm();await back();
  // 自動裁掉背景：先看裁好的，可以換回原圖；以前的照片也能裁
  {const one=async()=>(await disk()).logs.q3.photo,look=()=>p.getAttribute('.look img','src'),trim=p.locator('[data-a=trim][data-id=q3]');
  await cell('q3').click();await link('q3').click();await p.click('#shutter');await reply({photo:'c1.jpg',full:'p1.jpg'});ok((await look()).endsWith('c1.jpg')&&await p.innerText('#whole')==='看原圖'&&await inView(p.locator('.look button, .look img')),'拍完先看裁好的');await shot('trim');
  await p.click('#whole');ok((await look()).endsWith('p1.jpg'),'可以看原圖');await p.click('#usePhoto');await calm();ok(await one()==='p1.jpg'&&await trim.count()===1,'選原圖就存原圖，之後還能裁');await shot('one-trim');
  await trim.click();ok(await trim.innerText()==='裁切中'&&same((await calls('trim')).at(-1).slice(2),['p1.jpg']),'以前的照片請手機裁');const n=(await calls('trim')).at(-1)[1],say=x=>p.evaluate(x=>fromNative('shot',x),{n,...x});
  await say({err:'找不到包裝的邊，照片沒有動。',off:false});ok((await p.innerText('.one')).includes('找不到包裝的邊')&&await one()==='p1.jpg'&&await trim.innerText()==='裁掉背景','裁不出來有說明，照片沒動');
  await trim.click();const m=(await calls('trim')).at(-1)[1];await p.evaluate(n=>fromNative('shot',{n,photo:'late.jpg'}),n);ok(await p.locator('.look').count()===0,'上一次慢到的不理');await p.evaluate(n=>fromNative('shot',{n,photo:'c2.jpg'}),m);await calm();ok((await look()).endsWith('c2.jpg'),'裁好先給人看');
  await back();await calm();ok(await one()==='p1.jpg','看了不要就不換');await trim.click();await p.evaluate(n=>fromNative('shot',{n,photo:'c3.jpg'}),(await calls('trim')).at(-1)[1]);await calm();await p.click('#usePhoto');await calm();ok(await one()==='c3.jpg'&&await trim.count()===0,'裁好的存起來，不再問');
  await back()}
  // 照片檔不見了，還是能拍
  await p.route('**/photos/gone.jpg',r=>r.abort());await p.evaluate(()=>fromNative('import',JSON.stringify({app:'drip-guide',logs:{q4:{id:'q4',name:'照片不見了',photo:'gone.jpg',at:Date.now()}}})));
  await p.waitForFunction(()=>document.querySelector('[data-id=q4] span.face'));await cell('q4').click();await p.waitForFunction(()=>document.querySelector('.one span.face'));ok(await link('q4').innerText()==='拍照片','照片檔不見的紀錄可以重拍');
  await p.click('[data-a=again][data-id=q4]');await p.waitForFunction(()=>!document.querySelector('.shot img'));ok(await inView(p.locator('#snap')),'確認頁的照片檔不見了，還有拍照按鈕');
}
