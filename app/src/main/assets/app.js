'use strict';
(()=>{
const app=document.getElementById('app');
/* ---------- 小工具 ---------- */
const $=id=>document.getElementById(id);
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const num=(v,a,b,d)=>{v=v===''||v==null?NaN:Number(v);return Number.isFinite(v)?Math.min(b,Math.max(a,v)):d};
const r5=v=>Math.round(v/5)*5;
const pickOf=(v,list,d='')=>list.includes(v)?v:d;

/* ---------- 咖啡與參數 ---------- */
const ROAST={'淺焙':93,'淺中焙':91,'中焙':89,'中深焙':87,'深焙':84};
const tempOf=r=>ROAST[r]||90;
// 一包咖啡：ratio/temp 是這次要用的，miss 是包裝沒寫、先用常見值的欄位
// 有 iced 這一欄的是手沖（咖啡豆），沒有的是濾掛
const isHand=c=>'iced' in c,HOW=['hand','elec','blade','pre'];
const gearOf=x=>{x=x||{};const how=pickOf(x.how,HOW);return{how,mill:Hand.MILLS[x.mill]&&Hand.MILLS[x.mill].how===how?x.mill:'',base:how==='hand'||how==='elec'?num(x.base,0,999,null):null,into:pickOf(x.into,['pot','mug'])}};
const handPart=(x,roast)=>{const g=gearOf(x),b={iced:!!x.iced,...g,how:g.how||'pre',into:g.into||'mug',bagT:num(x.bagT,80,96,null),bagR:num(x.bagR,10,20,null),
  roasted:/^20\d\d-\d\d-\d\d$/.test(x.roasted)?x.roasted:'',turn:!!x.turn,was:num(x.was,0,999,null)};
  b.fine=num(x.fine,-9,9,0);b.grind=Hand.grindOf(b,b.fine);return b};
const bean=x=>{x=x||{};const roast=pickOf(x.roast,Object.keys(ROAST)),B=isHand(x)?handPart(x,roast):null,D=B&&Hand.spec({...B,roast});return{
  name:String(x.name??'').slice(0,80),shop:String(x.shop??'').slice(0,60),roast,
  dose:num(x.dose,5,30,B?15:10),ratio:num(x.ratio,10,20,B?D.ratio:15),temp:num(x.temp,80,96,B?D.temp:tempOf(roast)),
  baseRatio:num(x.baseRatio??x.ratio,10,20,15),photo:/^[\w-]+\.jpg$/.test(x.photo)?x.photo:'',miss:Array.isArray(x.miss)?x.miss.filter(k=>['name','roast','dose','ratio','temp'].includes(k)):[],...B}};
// secs：手沖從第一次倒水到滴完幾秒，0 是沒量到
const cup=x=>({...bean(x.mode==='hand'?{iced:false,...x}:(({iced,...y})=>y)(x)),...(x.mode==='hand'?{secs:num(x.secs,0,900,0)}:{}),id:String(x.id||''),at:num(x.at,0,9e15,Date.now()),mode:pickOf(x.mode,['ice','cold','hand'],'ice'),
  status:pickOf(x.status,['brewing','done'],'done'),out:num(x.out,0,9e15,0),
  rate:pickOf(x.rate,['good','ok','bad']),why:pickOf(x.why,['bitter','weak','sour','none']),note:String(x.note??'').slice(0,500)});
const recipe=c=>{if(isHand(c))return Hand.recipe(c);const W=c.dose*c.ratio,hot=r5(W*.6),ice=r5(W-hot),a=Math.min(r5(c.dose*3),r5(hot/2)),b=r5((a+hot)/2);
  return{hot,ice,water:r5(W),wait:num(Math.round((100-c.temp)*.9)*10,30,180,90),
    kettle:Math.ceil((hot+90)/50)*50,cubes:Math.max(2,Math.round(ice/18)),
    pour:[{t:30,g:a,lv:.13},{t:30,g:b,lv:.3},{t:40,g:hot,lv:.48}]}};
const beanKey=c=>(c.shop+'|'+c.name).toLowerCase().replace(/\s+/g,'');
const title=c=>c.name||(c.shop?c.shop+' ':'沒寫名字的')+(isHand(c)?'豆子':'濾掛');
// 同一包豆子、同一種喝法、同一台磨豆機評過分的，舊的在前，到 l 為止
const alike=l=>[...list().filter(x=>x.id!==l.id&&x.mode==='hand'&&x.rate&&x.at<=l.at&&l.name&&x.iced===l.iced&&beanKey(x)===beanKey(l)&&Hand.millKey(x)===Hand.millKey(l)).reverse(),l];
/* 這包豆子這次該怎麼沖：喝過就照上次的評價調，沒喝過就用起點。刻度沿用同一台最近一次好喝的粗細。
   turn 是磨豆機要不要轉，was 是它現在停在哪 */
function dial(x,iced){
  const c=bean({...x,iced,...gear}),d=Hand.spec(c),mine=l=>l.mode==='hand'&&l.iced===iced&&l.rate,same=l=>Hand.millKey(l)===Hand.millKey(c);
  const last=c.name&&list().find(l=>mine(l)&&beanKey(l)===beanKey(c)),fine=list().find(l=>mine(l)&&l.rate==='good'&&same(l));
  let n={temp:d.temp,ratio:d.ratio,fine:Hand.fit(c,d.fine+(fine?Math.round(fine.fine-Hand.spec(fine).fine):0))},tip='';
  if(last){const t=tune(last);n={temp:t.temp,ratio:t.ratio,fine:same(last)?t.fine:n.fine};tip=nextSay(last,t)}
  const used=list().find(l=>l.mode==='hand'&&same(l)),k=bean({...c,...n,baseRatio:d.ratio});
  const turn=(k.how==='hand'||k.how==='elec')&&!(used&&used.fine===k.fine&&used.grind===k.grind);
  return{c:{...k,turn,was:used?used.grind:null},tip,last};
}
// 上次怎樣，所以這次改什麼
function nextSay(l,n){
  const why=l.rate==='good'?'':`上次說${WHY[l.why]||RATE[l.rate]}，`,s=v=>Hand.say(l,v),gap=Hand.mill(l).unit?'':' ';
  if(n.by==='grind'){const f=n.fine>l.fine?'磨細一點':'磨粗一點';return why+`這次${f}${n.grind!=null?`，從 ${s(l.grind)}${gap}改成 ${s(n.grind)}`:''}。`}
  if(n.by==='temp')return why+`這次水溫${n.temp>l.temp?'升':'降'}到 ${n.temp} 度。`;
  if(n.by==='ratio')return why+'這次水少一點。';
  if(n.by==='again')return why+'但同樣做法你說過好喝，先照舊再沖一次。';
  return l.rate==='good'?'上次你說好喝，照上次的做法。':'照上次的做法。';
}
// 依評價推算同一包下次的參數
function tune(l){
  if(isHand(l))return Hand.tune(l,alike(l));
  const n={temp:l.temp,ratio:l.ratio};
  if(l.rate&&l.rate!=='good'){
    if(l.mode==='ice'){if(l.why==='bitter')n.temp=num(l.temp-2,80,96);if(l.why==='weak'||l.why==='sour')n.temp=num(l.temp+2,80,96)}
    else{if(l.why==='bitter')n.ratio=num(l.ratio+1,10,20);if(l.why==='weak')n.ratio=num(l.ratio-1,10,20)}
  }
  return n;
}

/* ---------- 紀錄：存在手機裡 ---------- */
const N=window.Native||null; // 手機功能，見 MainActivity.kt 的 Bridge
let gear=gearOf(),logs={},drinkAt='07:30',skin='a',look='album',S={v:'home'},savedAt=0;
// adding：匯入備份時只補上沒有的，不蓋掉手機裡比較新的紀錄
function restore(text,adding=false){
  const m=JSON.parse(text||'{}');
  if(adding&&m.app!=='drip-guide')throw new Error('不是備份');
  if(/^\d\d:\d\d$/.test(m.drink))drinkAt=m.drink;
  skin=pickOf(m.skin,['a','b'],'a');look=pickOf(m.look,['album','list'],'album');
  if(!(adding&&gear.how))gear=gearOf(m.gear);
  for(const x of Object.values(m.logs||{})){const l=cup(x);if(/^[\w-]+$/.test(l.id)&&!(adding&&logs[l.id]))logs[l.id]=l}
  return m;
}
const pack=()=>JSON.stringify({app:'drip-guide',v:1,drink:drinkAt,skin,look,gear,logs,state:S,savedAt:Date.now()});
const keep=()=>{const t=pack();try{N?N.save(t):localStorage.setItem('drip-guide',t)}catch(e){}};
const list=()=>Object.values(logs).sort((a,b)=>b.at-a.at);
const brewing=()=>list().find(l=>l.status==='brewing');
const put=l=>{logs[l.id]=l;keep()};
const drop=id=>{delete logs[id];keep()};
const img=(l,c='thumb')=>l.photo?`<img class="${c}" src="/photos/${l.photo}" alt="${esc(title(l))}的包裝">`:'';
const wearSkin=()=>{document.documentElement.dataset.skin=skin};

/* ---------- 時間 ---------- */
const H=36e5;
const hm=t=>{const d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const when=t=>{const a=new Date(),b=new Date(t);a.setHours(0,0,0,0);b.setHours(0,0,0,0);
  const n=Math.round((b-a)/864e5);return (n===0?'今天 ':n===1?'明天 ':n===-1?'昨天 ':(b.getMonth()+1)+'/'+b.getDate()+' ')+hm(t)};
const day=t=>when(t).split(' ')[0];
const mmss=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
function plan(){
  const [h,m]=drinkAt.split(':').map(Number),now=Date.now(),d=new Date();
  d.setHours(h,m,0,0); if(d<=now)d.setDate(d.getDate()+1);
  const drink=+d,left=(drink-now)/H;
  if(left<6)return{k:'short',drink,left};
  if(left>12)return{k:'early',drink,left,out:now+8*H,from:drink-10*H};
  return{k:'ok',drink,left,out:drink};
}

/* ---------- 提示音 ---------- */
let ac;
const wake=()=>{try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();ac.resume()}catch(e){}};
const beep=(n=2)=>{wake();try{for(let i=0;i<n;i++){const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+i*.22;
  o.frequency.value=880;g.gain.setValueAtTime(.3,t);g.gain.exponentialRampToValueAtTime(.001,t+.18);
  o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.2)}}catch(e){}try{navigator.vibrate&&navigator.vibrate(Array(n).fill([250,120]).flat())}catch(e){}};

/* ---------- 插圖 ---------- */
const cube=(x,y,r)=>`<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-17" y="-17" width="34" height="34" rx="7" fill="#f0f5f6" opacity=".93"/><path d="M-10-10H8M-10-10V6" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M-17 9v1a7 7 0 0 0 7 7H10a7 7 0 0 0 7-7V-4L4 9z" fill="#a3bcc3" opacity=".55"/></g>`;
const ices=cube(138,222,12)+cube(180,224,-14)+cube(150,186,-20)+cube(186,186,10);
const bagOn=`<path d="M82 112h34l8-22h72l8 22h34v13h-38l-8-11h-64l-8 11H82z" fill="#d3b98a"/><path d="M122 92h76l-9 84q-1 7-8 7h-42q-7 0-8-7z" fill="#f8f4ed"/><path d="M127 140h66l-4 36q-1 7-8 7h-42q-7 0-8-7z" fill="#6a5042"/><path d="M178 92h20l-9 84q-1 7-8 7h-8z" fill="#2b221e" opacity=".13"/>`;
const kettle=`<path d="M250 26q-46-6-60 24" stroke="#d9dde0" stroke-width="12" fill="none" stroke-linecap="round"/><path d="M246 8h74v64h-62q-10 0-10-10z" fill="#d9dde0"/><path d="M246 50h74v22h-62q-10 0-10-10z" fill="#9aa4aa"/>`;
const scale=t=>`<ellipse cx="160" cy="300" rx="136" ry="7" fill="#000" opacity=".18"/><rect x="40" y="250" width="240" height="48" rx="10" fill="#fff"/><rect x="40" y="284" width="240" height="14" rx="7" fill="#2b221e" opacity=".18"/><rect x="100" y="257" width="120" height="33" rx="6" fill="#2b221e"/><text x="160" y="283" text-anchor="middle" font-size="26" font-weight="900" fill="#e6cfc3" font-family="inherit">${t}</text>`;
const table=`<ellipse cx="160" cy="254" rx="96" ry="8" fill="#000" opacity=".2"/>`;
function glass(o){ // level 0~1；c 咖啡的顏色、t 液面、a 透明度，評價的圖會換
  const y=250-132*(o.level||0);
  const k='g'+(++drawn);return `<clipPath id="${k}"><path d="M100 104h120l-12 138q-1 8-9 8h-78q-8 0-9-8z"/></clipPath>
  <g clip-path="url(#${k})"><rect x="96" y="100" width="130" height="152" fill="#fff" opacity=".38"/>
  <rect x="96" y="${y}" width="130" height="152" fill="${o.c||'#4b362c'}" opacity="${o.a||1}"/><rect x="96" y="${y}" width="130" height="7" fill="${o.t||'#8d6a55'}"/>
  ${o.ice===1?ices:o.ice||''}<path d="M196 100h30v152h-42z" fill="#2b221e" opacity=".12"/><path d="M116 116l8 104" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".6"/></g>
  <path d="M100 104h120l-12 138q-1 8-9 8h-78q-8 0-9-8z" fill="none" stroke="#fff" stroke-width="5"/>`;
}
function jar(o){
  const y=246-126*(o.level||0);
  const k='j'+(++drawn);return `<clipPath id="${k}"><rect x="106" y="96" width="108" height="154" rx="16"/></clipPath><g clip-path="url(#${k})"><rect x="106" y="96" width="108" height="154" fill="#fff" opacity=".28"/>
  ${o.level?`<rect x="100" y="${y}" width="120" height="140" fill="${o.dark?'#5a4236':'#c9dadf'}" opacity="${o.dark?1:.8}"/>`:''}
  ${o.bag?`<g transform="rotate(-7 160 200)"><rect x="126" y="158" width="68" height="76" rx="6" fill="#f8f4ed"/><rect x="126" y="190" width="68" height="44" rx="6" fill="#6a5042"/><path d="M126 166h68" stroke="#cdbda4" stroke-width="3" stroke-dasharray="6 5"/></g>`:''}
  <path d="M190 96h30v154h-30z" fill="#2b221e" opacity=".14"/><path d="M121 118v96" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".6"/></g>
  <rect x="106" y="96" width="108" height="154" rx="16" fill="none" stroke="#fff" stroke-width="5"/>${o.lid?'<rect x="100" y="76" width="120" height="28" rx="7" fill="#cf9477"/><rect x="100" y="92" width="120" height="12" rx="6" fill="#2b221e" opacity=".2"/>':''}`;
}
/* ---------- 手沖和磨豆的插圖 ----------
   貼在 app.js「插圖」那一段、pic() 前面。用到原本的 cube、ices、kettle、scale、table、glass、drawn。
   畫布都是 0 0 320 308，桌面在 y=250，跟濾掛那幾張一樣。 */
const one1=(x,y,r,s=1)=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><ellipse rx="15" ry="10.5" fill="#6a5042"/><path d="M-13 1q7-5 13-1t13-1" stroke="#2b221e" stroke-width="3" fill="none" stroke-linecap="round"/></g>`;
const arrow=(d,x,y,r,c='#fff')=>`<path d="${d}" stroke="${c}" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M-11-9L1 0L-11 9" transform="translate(${x} ${y}) rotate(${r})" stroke="${c}" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
// 一碗豆子。下緣在 y=250，可以放桌上或磅秤上
const bowl=`${one1(128,186,-20)}${one1(160,180,12)}${one1(192,186,30)}${one1(143,172,35)}${one1(176,170,-28)}${one1(112,196,20)}${one1(208,196,-24)}<path d="M84 194h152q-3 56-54 56h-44q-51 0-54-56z" fill="#f8f4ed"/><path d="M204 194h32q-3 56-54 56h-14q34-10 36-56z" fill="#2b221e" opacity=".13"/>`;
// 手搖磨豆機：上面搖把，中間裝豆子，下面接粉
const handMill=(turn=1)=>`<path d="M160 88V58H238" stroke="#9aa4aa" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="225" y="22" width="26" height="42" rx="12" fill="#cf9477"/><path d="M240 22q11 1 11 12v18q0 11-11 12z" fill="#2b221e" opacity=".16"/>
<rect x="116" y="84" width="88" height="22" rx="9" fill="#2b221e"/><rect x="120" y="104" width="80" height="80" fill="#e8ecee"/><rect x="116" y="180" width="88" height="14" rx="5" fill="#9aa4aa"/><path d="M121 194h78v44q0 12-12 12h-54q-12 0-12-12z" fill="#6a5042"/><path d="M176 104h24v76h-24zM176 194h23v44q0 12-12 12h-11z" fill="#2b221e" opacity=".17"/><path d="M134 116v54" stroke="#fff" stroke-width="7" stroke-linecap="round"/>
${turn?arrow('M96 60q8-30 58-32q22 0 38 6',196,36,20):''}`;
// 電動磨豆機：上面豆槽，中間轉盤調粗細，下面接粉杯
const elecMill=`<path d="M112 34h96l-14 62h-68z" fill="#fff" opacity=".5"/>${one1(140,84,-18)}${one1(168,86,14)}${one1(188,78,-40,.9)}${one1(154,70,28)}${one1(130,66,50,.9)}<path d="M112 34h96l-14 62h-68z" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><rect x="104" y="22" width="112" height="14" rx="7" fill="#2b221e"/>
<path d="M112 96h96q10 0 10 10v52h-116v-52q0-10 10-10z" fill="#e8ecee"/><path d="M102 156h34v78h48v-78h34v94h-116z" fill="#e8ecee"/><rect x="92" y="232" width="136" height="18" rx="7" fill="#c5ccd0"/><path d="M190 96h18q10 0 10 10v126h-28z" fill="#2b221e" opacity=".13"/><rect x="136" y="156" width="48" height="76" fill="#2b221e" opacity=".55"/><path d="M148 156h24l-4 12h-16z" fill="#9aa4aa"/>
<circle cx="150" cy="127" r="19" fill="#2b221e"/><path d="M150 127l8-11" stroke="#cf9477" stroke-width="6" stroke-linecap="round"/><path d="M142 192h36v32q0 8-8 8h-20q-8 0-8-8z" fill="#f8f4ed"/><path d="M146 194q14-12 28 0z" fill="#6a5042"/>`;
// 刀片磨豆機：上面透明蓋子看得到豆子，按著蓋子就會轉
const bladeMill=`<path d="M104 118q0-62 56-62t56 62z" fill="#fff" opacity=".5"/>${one1(136,104,-18)}${one1(162,98,14)}${one1(188,106,-34)}<path d="M104 118q0-62 56-62t56 62z" fill="none" stroke="#fff" stroke-width="5"/><rect x="96" y="114" width="128" height="16" rx="7" fill="#9aa4aa"/><path d="M102 130h116l-8 106q-1 14-15 14h-70q-14 0-15-14z" fill="#e8ecee"/><path d="M190 130h28l-8 106q-1 14-15 14h-12z" fill="#2b221e" opacity=".13"/><rect x="146" y="164" width="28" height="42" rx="12" fill="#2b221e"/><path d="M160 14v26M148 30l12 12 12-12" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
// 摺濾紙：扇形的紙，側邊壓邊往裡摺
const paper=`<path d="M62 92Q160 30 246 84L176 244q-16 12-32 0z" fill="#f8f4ed"/><path d="M62 92Q160 30 246 84L240 98Q158 48 68 104z" fill="#e6dccb"/><path d="M246 84l22 14L190 244q-8 5-14 0z" fill="#d9ccb4"/><path d="M257 98L186 238" stroke="#b39c72" stroke-width="4" stroke-dasharray="9 8" stroke-linecap="round"/>${arrow('M284 142q8 44-44 52',236,195,174)}`;
// 咖啡豆袋、磨好的粉
const pouch=(ground)=>`<path d="M100 62h120l10 170q1 18-16 18H106q-17 0-16-18z" fill="#d3b98a"/><path d="M196 62h24l10 170q1 18-16 18h-22q10-90 4-188z" fill="#2b221e" opacity=".13"/><path d="M98 44h124l-1 34H99z" fill="#4b362c"/><path d="M106 70h108" stroke="#d3b98a" stroke-width="4" stroke-dasharray="7 6"/><rect x="118" y="112" width="84" height="76" rx="8" fill="#f8f4ed"/>${ground?'<path d="M130 176q30-52 60 0z" fill="#6a5042"/><path d="M134 176h52" stroke="#4b362c" stroke-width="5" stroke-linecap="round"/>':one1(144,142,-24,1.15)+one1(176,146,22,1.15)+one1(160,168,-4,1.15)}`;
// 濾杯和裡面的濾紙、咖啡粉
function cone(o){
  const bed={dry:'<path d="M116 128h88l-24 30h-40z" fill="#6a5042"/>',
    bloom:'<path d="M112 122q12-16 48-16t48 16l-28 36h-40z" fill="#6a5042"/><path d="M112 122q12-16 48-16t48 16q-10-6-48-6t-48 6z" fill="#8d6a55"/><g fill="#a98069"><circle cx="138" cy="116" r="8"/><circle cx="160" cy="110" r="10"/><circle cx="183" cy="116" r="7"/></g><g fill="#fff" opacity=".7"><circle cx="135" cy="113" r="2.5"/><circle cx="157" cy="106" r="3"/><circle cx="181" cy="113" r="2.5"/></g>',
    full:'<path d="M107 104h106l-33 54h-40z" fill="#4b362c"/><path d="M107 104h106l-5 9h-96z" fill="#8d6a55"/>'}[o.bed]||'';
  return `<path d="M98 108q-34-6-34 18t44 20" stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M88 92h144l-44 70h-56z" fill="#fff" opacity=".7"/><path d="M92 82h136l-44 76h-48z" fill="${o.damp?'#e4e3da':'#f8f4ed'}"/>${bed}<path d="M202 82h26l-44 76h-16z" fill="#2b221e" opacity=".1"/><path d="M88 94L132 162M232 94L188 162" stroke="#fff" stroke-width="6" stroke-linecap="round"/><rect x="102" y="158" width="116" height="14" rx="7" fill="#fff"/><path d="M180 158h31a7 7 0 0 1 0 14h-31z" fill="#2b221e" opacity=".13"/>`;
}
// 濾杯架在咖啡壺或杯子上。o：mug 杯子；ice 有冰塊；level 咖啡 0~1（wet 是沖濾紙的水）；
// bed：'' 只有濾紙、dry 粉、bloom 膨起來、full 水滿；cone:0 不畫濾杯
function drip(o){
  const k='d'+(++drawn),y=250-68*(o.level||0),v=o.mug?(o.ice?'M108 172h104l-8 70q-1 8-9 8h-70q-8 0-9-8z':'M106 172h108v58q0 20-20 20h-68q-20 0-20-20z'):'M118 172h84q2 14 14 32 10 15 10 28 0 18-18 18h-96q-18 0-18-18 0-13 10-28 12-18 14-32z';
  const opaque=o.mug&&!o.ice,handle=o.mug&&o.ice?'':`<path d="M${o.mug?212:214} 188q38-4 38 22t-34 24" stroke="${opaque?'#f8f4ed':'#fff'}" stroke-width="10" fill="none" stroke-linecap="round"/>`;
  return `<clipPath id="${k}"><path d="${v}"/></clipPath>${handle}<g clip-path="url(#${k})">${opaque?'<rect x="90" y="166" width="140" height="90" fill="#f8f4ed"/>':`<rect x="90" y="166" width="140" height="90" fill="#fff" opacity=".38"/>${o.level?`<rect x="90" y="${y}" width="140" height="90" fill="${o.wet?'#d5e4e8':'#4b362c'}"/><rect x="90" y="${y}" width="140" height="6" fill="${o.wet?'#fff':'#8d6a55'}"/>`:''}${o.level&&o.bed?`<path d="M160 180V${y-4}" stroke="#4b362c" stroke-width="5" stroke-linecap="round" stroke-dasharray="9 9"/>`:''}${o.ice?cube(136,228,12)+cube(182,230,-14)+cube(160,204,-20):''}`}<path d="M194 166h40v90h-46q8-40 6-90z" fill="#2b221e" opacity=".12"/>${opaque?'':'<path d="M116 236q-2-12 10-30" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".6"/>'}</g>${opaque?'':`<path d="${v}" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>`}
  ${o.cone===0?'':cone(o)}`;
}
// 水壺往中間倒；swirl 是繞圈倒的箭頭
const pourIn=(y,swirl)=>`<path d="M186 58q-24 14-25 ${y-58}" stroke="#f0f5f6" stroke-width="8" fill="none" stroke-linecap="round"/>${kettle}${swirl?`<path d="M190 96q0-9-30-9t-30 9q0 10 30 10 14 0 22-3" transform="translate(0 28)" stroke="#e6cfc3" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M-10-8L0 0L-10 8" transform="translate(189 128) rotate(-32)" stroke="#e6cfc3" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`:''}`;
// 磨好的粉倒進濾杯
const dump=`<path d="M206 66q-34 4-42 50" stroke="#6a5042" stroke-width="15" fill="none" stroke-linecap="round"/><g transform="translate(244 42) rotate(-62)"><path d="M-30-36h60v52q0 14-14 14h-32q-14 0-14-14z" fill="#3b2e28"/><path d="M8-36h22v52q0 14-14 14h-8z" fill="#fff" opacity=".12"/></g>`;
// 首頁那張：後面是濾杯和咖啡壺，前面是原本的冰咖啡
const homeArt=()=>`<svg viewBox="-104 76 368 190" aria-hidden="true"><ellipse cx="2" cy="254" rx="84" ry="8" fill="#000" opacity=".2"/><g transform="translate(-150 13) scale(.95)">${drip({level:.55,bed:'dry'})}</g>${table}${glass({ice:1,level:.85})}</svg>`;
// pic() 裡 o.draw 走這裡；磅秤上的東西用 o.lcd
const ART={
  beans:o=>bowl,hand:o=>handMill(1),elec:o=>elecMill,blade:o=>bladeMill,pre:o=>pouch(1),paper:o=>paper,pouch:o=>pouch(0),powder:o=>pouch(1),
  cone:o=>drip(o),rinse:o=>drip({...o,wet:1,damp:1,level:.28})+pourIn(150),fill:o=>drip({...o,damp:1,bed:'dry'})+dump,
  off:o=>drip({...o,cone:0})+`<g transform="translate(0 -58)">${cone({damp:o.damp,bed:o.bed??'dry'})}</g>`,
  bloom:o=>drip({level:.12,...o,bed:'bloom'}),pour:o=>drip({...o,bed:'full'})+pourIn(104+12,1)
};
const art=o=>(o.lcd!=null?scale(o.lcd):`<ellipse cx="160" cy="253" rx="112" ry="8" fill="#000" opacity=".18"/>`)+ART[o.draw](o);
function pic(o,crop){
  let s='',v=crop||'0 0 320 308';
  if(o.boil)s=`<ellipse cx="160" cy="276" rx="112" ry="9" fill="#000" opacity=".2"/><path d="M96 130H50q-22 0-22-28" stroke="#d9dde0" stroke-width="16" fill="none" stroke-linecap="round"/><path d="M222 138q58 0 50 52t-44 40" stroke="#2b221e" stroke-width="16" fill="none" stroke-linecap="round"/><path d="M98 108h124l16 150q1 14-13 14H95q-14 0-13-14z" fill="#e8ecee"/><path d="M188 108h34l16 150q1 14-13 14h-34z" fill="#9aa4aa"/>${o.open?'<rect x="100" y="54" width="120" height="18" rx="9" fill="#c5ccd0" transform="rotate(-24 220 63)"/>':'<rect x="92" y="94" width="136" height="18" rx="9" fill="#c5ccd0"/><circle cx="160" cy="86" r="11" fill="#2b221e"/>'}<path d="M134 ${o.open?90:62}q-14-16 0-30t0-28M172 ${o.open?92:62}q-14-16 0-30t0-28" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" opacity=".85"/>`;
  else if(o.draw)s=art(o);
  else if(o.fridge)s=`<rect x="40" y="6" width="240" height="292" rx="18" fill="#eef3f5"/><rect x="58" y="24" width="204" height="256" rx="10" fill="#d5e1e4"/><path d="M58 24h204v26H58z" fill="#fff" opacity=".6"/><rect x="58" y="250" width="204" height="9" fill="#fff"/>${jar({level:.9,bag:1,lid:1,dark:1})}`;
  else{
    s=(o.lcd!=null?scale(o.lcd):table)+(o.jar?jar(o):glass(o))+(o.bagOn?bagOn:'');
    if(o.stream)s+=(o.jar?'<path d="M160 46V150" stroke="#f0f5f6" stroke-width="9" stroke-linecap="round"/>':'<path d="M186 58q-24 20-25 78" stroke="#f0f5f6" stroke-width="8" fill="none" stroke-linecap="round"/>'+kettle);
    if(o.tip)s+=`<path d="M192 50q-30 14-32 92" stroke="#4b362c" stroke-width="13" fill="none" stroke-linecap="round"/><g transform="translate(236 34) rotate(-62)"><path d="M-42-46h84l-9 92h-66z" fill="#fff" opacity=".45"/><path d="M-42-46h84l-9 92h-66z" fill="none" stroke="#fff" stroke-width="5"/><path d="M-42-46L30 46H-33z" fill="#4b362c"/></g>`;
    if(o.off)s+=`<g transform="translate(0 -62)">${bagOn}</g>`;
  }
  return `<svg viewBox="${v}" aria-hidden="true">${s}</svg>`;
}

/* 評價的圖：好不好喝看剩多少，哪裡不對看咖啡的樣子。o 是那一杯，over 疊在杯子上 */
const lemon='<g transform="translate(212 112) rotate(14)"><circle r="37" fill="#c9a653"/><circle r="31" fill="#f6efd9"/>'+[0,60,120,180,240,300].map(a=>`<path d="M0-4L-11.5-23Q0-31 11.5-23z" fill="#dcc067" transform="rotate(${a})"/>`).join('')+'</g>';
const TASTE={
  good:{o:{level:.1,ice:cube(136,232,8)+cube(174,234,-12)}},ok:{o:{level:.5,ice:1}},bad:{o:{level:.93,ice:1}},
  bitter:{o:{level:.93,c:'#150f0d',t:'#4b362c'}},
  weak:{o:{level:.93,ice:1,c:'#cdb08c',t:'#e6d5bd',a:.42}},
  sour:{o:{level:.8,ice:1,c:'#7b5240',t:'#a98069'},over:lemon},
  none:{o:{level:.93,c:'#8b7a6e',t:'#a99a8e'},over:'<path d="M140 166q0-22 21-22t21 20q0 13-12 19-9 5-9 16" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="161" cy="222" r="8" fill="#fff"/>'}};
const tastePic=(k,v,hot)=>{let t=TASTE[k];if(hot)t={...t,o:{...t.o,ice:''}};return `<svg viewBox="${v}" aria-hidden="true">${table+glass(t.o)+(t.over||'')}</svg>`};

/* ---------- 步驟 ---------- */
// t 是要計時幾秒：按下前看 h、p、go，計時中換成 run，時間到換成 end。沒有 t 的步驟做完才按，畫面會等人
const LATE=180; // 放涼時間到了又超過這麼久，水就太涼了
const flow={
 ice:(c,r,n=0)=>[
  {h:'先準備好這些',p:'冰塊不夠就先別開始，超商買得到。',b:'都準備好了',o:{ice:1},
   kit:[['冰塊',`${r.cubes} 顆，共 ${r.ice}g`],['馬克杯','2 個'],['磅秤、湯匙','各 1 個'],['空碗','放用過的濾包'],['水壺',`裝 ${Math.ceil(r.kettle/300)} 杯水，約 ${r.kettle}g`]]},
  {h:`秤 ${r.ice}g 冰塊`,p:`空杯放上磅秤，按歸零，再放冰塊，大約 ${r.cubes} 顆。秤好把這杯拿到旁邊。`,b:'冰塊好了',o:{ice:1,lcd:r.ice+' g'}},
  {h:'濾掛包掛上另一個杯子',p:'拆開外袋，先把粉搖平，再撕開濾包，拉開紙耳朵掛上去。整杯放上磅秤。',b:'掛好了',o:{bagOn:1,lcd:''}},
  {k:'boil',t:r.kettle*.6,h:'現在煮水',p:`大約 ${r.kettle}g，要超過水壺的最低線。蓋上蓋子，打開開關。`,go:'開始煮水',o:{boil:1},
   run:{h:'等水大滾',p:'時間到會響，先不要關螢幕。提早滾了就按最下面。',b:'水滾了'},end:{h:'水滾了嗎？',p:'看到大泡泡才算。還沒滾就再等一下。',b:'水滾了'}},
  {k:'wait',t:r.wait,h:'關火，打開蓋子',p:`放涼到大約 ${c.temp} 度。水要剛滾，放一陣子了就再煮到滾。`,go:'開始放涼',o:{boil:1,open:1},
   run:{h:'等水降溫',p:'蓋子開著就好。時間到會響，先不要關螢幕。',alt:['skip','不等了，直接倒水']},
   end:{h:'磅秤按歸零',p:'看到 0，再拿起水壺。',b:'已經歸零',o:{bagOn:1,lcd:'0 g'}},
   late:{h:'水可能太涼了',p:'放太久了，再煮到滾，重新放涼一次。',main:['reboil','重新煮水'],alt:['next','沒關係，直接倒水']}},
  (q=>({k:'pour',t:q.t,h:['先倒到','再倒到','最後倒到'][n]+` ${q.g}g`,p:n?`水壺拿好，按下再倒。磅秤到 ${q.g} 就停。`:`水壺拿好，按下再倒。水流細一點，倒在中間，磅秤到 ${q.g} 就停。`,go:`開始倒第 ${n+1} 次`,
   o:{bagOn:1,level:n?r.pour[n-1].lv:0,lcd:q.g+' g'},run:{h:`倒到 ${q.g}g 就停`,p:n<2?'停了就放下水壺，等它響，再倒下一次。':'停了就放下水壺，等咖啡滴下去。',o:{bagOn:1,stream:1,level:q.lv,lcd:q.g+' g'}}}))(r.pour[n]),
  {h:'拿掉濾包',p:'還在流就等一下，變成慢慢滴就能拿。不要擠，放進空碗。',b:'拿掉了',o:{level:.48,off:1}},
  {k:'stir',t:20,h:'咖啡倒進冰塊杯',p:'對著冰塊，全部倒進去。拿好湯匙再按。',go:'開始攪拌',o:{ice:1,level:.55,tip:1},
   run:{h:'一直攪拌',p:'讓冰塊化開一點，咖啡才會冰。',o:{ice:1,level:.85}},end:{h:'可以喝了',p:'先喝幾口，再告訴我好不好喝。',b:'喝過了',o:{ice:1,level:.85}}},
  {k:'taste',o:{ice:1,level:.85}}],
 hand:(c,r,n=0)=>{
  const pot=c.into==='pot',M={mug:!pot},V=pot?'咖啡壺':'杯子',own=c.how!=='pre',stuff=own?'豆子':'咖啡粉',at=Hand.say(c,c.grind),num1=c.how==='hand'||c.how==='elec',big=c.grind==null?'中細':at.length>6?'':at.replace(/ ?([^\d. ]+)$/,'<small>$1</small>');
  const finer=c.was!=null&&c.grind!=null&&c.was!==c.grind?`上次用在 ${Hand.say(c,c.was)}，這次要${c.grind<c.was?'細':'粗'}一點。`:c.was==null&&c.fine?`${c.iced?'冰的':'這種焙度'}要比平常${c.fine>0?'細':'粗'}一點。`:'';
  return[
  {k:'kit',h:'先準備好這些',p:c.iced?'冰塊不夠就先別開始，超商買得到。':'都放在手邊，少一樣就先別開始。',b:'都準備好了',o:{draw:'cone',...M,bed:'dry'},
   kit:[...(c.iced?[['冰塊',`${r.cubes} 顆，共 ${r.ice}g`]]:[]),[own?'咖啡豆':'咖啡粉',c.dose+'g'],...(own?[['磨豆機',c.how==='hand'?'手搖的 1 台':'電動的，先插好電']]:[]),['濾杯、濾紙','濾紙 1 張'],['水壺',`裝 ${Math.ceil(r.kettle/300)} 杯水，約 ${r.kettle}g`],
    pot?['壺和杯子',c.iced?'咖啡壺、杯子各 1 個':'咖啡壺、馬克杯各 1 個']:['馬克杯',c.iced?'2 個':`1 個，裝得下 ${r.water}g`],['磅秤',c.iced?'還有湯匙、空碗':'還有 1 個空碗']]},
  {k:'dose',h:`秤 ${c.dose}g ${stuff}`,p:`空碗放上磅秤，按歸零，再倒${stuff}。秤好把碗拿到旁邊。`,b:stuff+'好了',alt:['short',`${stuff}不夠，改克數`],o:{draw:own?'beans':'pre',lcd:c.dose+' g'}},
  ...(num1&&c.turn?[c.grind==null?{k:'set',h:'先磨 5 顆，看粗細',p:(c.fine>0?'比平常細一點。':c.fine<0?'比平常粗一點。':'')+'像二號砂糖，一粒一粒不沾手就對了。像麵粉就是太細，調粗一點。',b:'粗細對了',o:{draw:c.how,big}}
   :{k:'set',h:`${Hand.mill(c).zero?'調到':'轉到'} ${at}`,p:finer+(c.how==='elec'?'先不要放豆子。打開開關，邊轉邊調，調好再關掉。':Hand.mill(c).zero?`裡面不能有豆子。先轉到最緊，再往回轉 ${at}。`:'裡面不能有豆子，調好再倒。'),b:'調好了',o:{draw:c.how,big}}]:[]),
  ...(c.how==='blade'?[{k:'grind',t:c.grind/3*6,h:`按 3 秒停一下，做 ${c.grind/3} 次`,p:'豆子倒進去，蓋子壓緊。停下來的時候，整台拿起來搖一搖。',go:'開始磨',o:{draw:'blade',big:c.grind/3+'<small>次</small>'},
    run:{h:'按 3 秒，搖 3 秒',p:`一直按會太熱，也會磨不均勻。全部做 ${c.grind/3} 次。`,b:'磨好了'},end:{h:'像二號砂糖嗎？',p:'還有大顆的就再按 3 秒。好了先拔插頭，刀片很利。',b:'磨好了'}}]
   :own?[{k:'grind',h:'把豆子磨成粉',p:(!c.turn&&at?`刻度還是 ${at}，不用動。`:'')+(c.how==='hand'?'豆子倒進去一直轉，手感變輕、沒聲音就是磨完了。粉先留在裡面。':'接粉杯先倒乾淨放回去，再倒豆子。不再掉粉，等 5 秒再關掉。'),b:'磨好了',o:{draw:c.how,big}}]:[]),
  ...(c.iced?[{k:'ice',h:`秤 ${r.ice}g 冰塊`,p:`空杯放上磅秤，按歸零，放大約 ${r.cubes} 顆。秤好拿到旁邊，最後才用。`,b:'冰塊好了',o:{ice:1,lcd:r.ice+' g'}}]:[]),
  {k:'paper',h:'濾紙放進濾杯',p:`沿著接縫摺一下，撐開放好。濾杯架在${pot?'咖啡壺':'空杯子'}上，整組放上磅秤。`,b:'架好了',o:{draw:'paper'}},
  {k:'boil',t:r.kettle*.6,h:'現在煮水',p:`大約 ${r.kettle}g，要超過水壺的最低線。蓋上蓋子，打開開關。`,go:'開始煮水',o:{boil:1},
   run:{h:'等水大滾',p:'時間到會響，先不要關螢幕。提早滾了就按最下面。',b:'水滾了'},end:{h:'水滾了嗎？',p:'看到大泡泡才算。還沒滾就再等一下。',b:'水滾了'}},
  {k:'rinse',h:'用熱水沖濕濾紙',p:'先關火，蓋子不要開。慢慢繞圈倒，整張紙濕了就停。',b:'濾紙都濕了',o:{draw:'rinse',...M,lcd:''}},
  {k:'dump',h:`把${V}的水倒掉`,p:`水壺先放下。一手拿濾杯，一手把${V}裡的水倒進水槽，再裝回磅秤。`,b:V+'已經空了',o:{draw:'off',...M,level:.25,wet:1,damp:1,bed:''}},
  {k:'fill',h:'咖啡粉倒進濾紙',p:'全部倒進去，輕輕搖一搖，讓粉變平。',b:'粉倒好了',o:{draw:'fill',...M,lcd:''}},
  {k:'wait',t:r.wait,lt:r.late,h:'打開水壺蓋子',p:`放涼到大約 ${c.temp} 度。東西都好了，只差水溫。`,go:'開始放涼',o:{boil:1,open:1},
   run:{h:'等水降溫',p:`蓋子開著就好。時間到會響。有溫度計就看到 ${c.temp} 度。`,alt:['skip','不等了，直接倒水']},
   end:{h:'磅秤按歸零',p:`${V}要是空的。看到 0，再拿起水壺。`,b:'已經歸零',o:{draw:'cone',...M,bed:'dry',lcd:'0 g'}},
   late:{h:'水可能太涼了',p:'放太久了，再煮到滾。水太少就加一點，要超過最低線。',main:['reboil','重新煮水'],alt:['next','沒關係，直接倒水']}},
  (q=>({k:'pour',t:q.t,h:['先倒到','再倒到','最後倒到'][n]+` ${q.g}g`,p:n?`水壺拿好，按下再倒。從中間慢慢往外繞圈，磅秤到 ${q.g} 就停。`:`水壺拿好，按下再倒。讓粉全部濕透，磅秤到 ${q.g} 就停。`,go:`開始倒第 ${n+1} 次`,
   o:{draw:'cone',...M,bed:n?'full':'dry',level:n?r.pour[n-1].lv:0,lcd:q.g+' g'},run:{h:`倒到 ${q.g}g 就停`,p:n===0?'停了就等它響。粉會冒泡膨起來，這是正常的。':n<2?'不要倒在紙上。停了就放下水壺，等它響，再倒下一次。':'停了就放下水壺，等咖啡滴下去。',
    o:{draw:n?'pour':'bloom',...M,level:q.lv,lcd:q.g+' g'}}}))(r.pour[n]),
  {k:'drain',t:r.target+105,up:1,h:'等咖啡滴完',p:'變成一滴一滴，就拿起濾杯，放進空碗。',main:['next','濾杯拿開了'],o:{draw:'cone',...M,bed:'full',level:.72,lcd:''},
   run:{h:'等咖啡滴完',p:`大約 ${mmss(r.target)} 會滴完。變成一滴一滴，就拿起濾杯，放進空碗。`,main:['drained','濾杯拿開了']},end:{h:'滴太久了',p:'不等了。直接拿起濾杯，放進空碗。',main:['drained','濾杯拿開了']}},
  c.iced?{k:'stir',t:20,h:'咖啡倒進冰塊杯',p:'對著冰塊，全部倒進去。拿好湯匙再按。',go:'開始攪拌',o:{ice:1,level:.55,tip:1},run:{h:'一直攪拌',p:'讓冰塊化開一點，咖啡才會冰。',o:{ice:1,level:.85}},end:{h:'可以喝了',p:'先喝幾口，再告訴我好不好喝。',b:'喝過了',o:{ice:1,level:.85}}}
   :{k:'drink',h:pot?'倒進杯子，可以喝了':'可以喝了',p:(pot?'先把咖啡壺晃一晃再倒。':'拿起杯子輕輕晃一晃。')+'很燙，放一下再喝。',b:'喝過了',o:{draw:'cone',...M,cone:0,level:.72}},
  {k:'taste',o:{ice:1,level:.85}}]},
 cold:(c,r)=>[
  {h:'濾掛包整包放進瓶子',p:'用乾淨、有蓋的瓶子。拆掉外袋就好，裡面的濾包不要撕開，紙耳朵壓平。',b:'放進去了',o:{jar:1,bag:1}},
  {h:'放上磅秤，按歸零',p:'瓶子和濾包一起放上去，蓋子先不要蓋。',b:'已經歸零',o:{jar:1,bag:1,lcd:'0 g'}},
  {h:`倒冷開水到 ${r.water}g`,p:'用可以直接喝的冷水。濾包浮起來就用乾淨湯匙壓一下。',b:'倒好了',o:{jar:1,bag:1,level:.9,stream:1,lcd:r.water+' g'}},
  {h:'蓋緊，輕輕搖 10 下',p:'讓咖啡粉全部濕透。',b:'搖好了',o:{jar:1,bag:1,level:.9,lid:1,dark:1}},
  {k:'fridge',h:'放進冰箱冷藏',o:{fridge:1}},
  {k:'night',o:{fridge:1}},
  {h:'拿掉濾包',p:'夾出來直接丟掉，不要擠壓。蓋上蓋子輕輕晃幾下。',b:'拿掉了',o:{jar:1,level:.85,dark:1}},
  {k:'taste',o:{ice:1,level:.85}}]
};
let drawn=0; // 每張圖的裁切各用自己的編號，同一頁有好幾杯才不會互相影響
const OUT=6,lastOf=(v,c)=>flow[v](c,recipe(c)).length-1,CROP='56 76 208 190';
const MODE={ice:'濾掛冰咖啡',cold:'冷泡'},modeOf=l=>l.mode==='hand'?(l.iced?'手沖，冰的':'手沖，熱的'):MODE[l.mode],HOT=l=>l.mode==='hand'&&!l.iced;
const tone=c=>c.mode==='cold'?'night':HOT(c)?'warm':'ice',RATE={good:'好喝',ok:'普通',bad:'不好喝','':'還沒評分'},WHY={bitter:'太苦或太澀',weak:'太淡',sour:'太酸',none:''};
// 評價和原因連在一起說，例如「普通，太淡」
const verdict=l=>[RATE[l.rate],WHY[l.why]].filter(Boolean).join('，');
// 紀錄上的小圖，顏色和圖案就是評分時點的那一塊。外觀 B 用一個大字
const keyOf=l=>WHY[l.why]?l.why:l.rate,SIGN={good:'好',ok:'普',bad:'不',bitter:'苦',weak:'淡',sour:'酸'};
const mark=(k,c,hot)=>`<span class="k k-${k} ${c}" aria-hidden="true">${skin==='b'?`<b>${SIGN[k]}</b>`:tastePic(k,'84 70 172 190',hot)}</span>`;

/* ---------- 狀態 ---------- */
let up={},said='',page=0,shown='',half=null,logTop=0,gone=null,eye=null,cam=null,tries=0,calm=0;
const btn=(id,t,c='go',x='')=>`<button type="button" id="${id}" class="${c}" ${x}>${t}</button>`;
// 蓋滿整個半版的透明按鈕，點哪裡都算；要單獨點的東西疊在它上面
const hit=(id,t,x='')=>`<button type="button" ${id?`id="${id}"`:''} class="whole" aria-label="${t}" ${x}></button>`;
const act=(a,id,t,c='link')=>`<button type="button" data-a="${a}" data-id="${id}" class="${c}">${t}</button>`;
const nice=s=>s%60?(s>60?Math.floor(s/60)+' 分 ':'')+s%60+' 秒':s/60+' 分鐘';

/* ---------- 首頁 ---------- */
function planHTML(){
  const p=plan(),h=Math.floor(p.left),m=Math.floor((p.left-h)*60);
  if(p.k==='short')return `<p>只剩 ${h} 小時 ${m} 分，冷泡不夠久。今晚不用準備，起床點上面現做。</p>`;
  if(p.k==='early')return `<p>現在有點早，${when(p.from)} 再開始，起床就能喝。想先做也行，${when(p.out)} 要記得拿掉濾包。</p>`+hit('goCold','現在就泡');
  return `<p>現在泡，${when(p.out)} 剛好可以喝。</p>`+hit('goCold','開始冷泡');
}
function brewHTML(b){
  const n=Date.now(),old=n-b.at>24*H;
  const t=old?'已經泡超過 24 小時，建議倒掉重做。':n<b.at+6*H?`正在冰箱裡泡，${when(b.out)} 拿掉濾包就能喝。`:`泡好了，最晚 ${when(Math.max(b.out,b.at+12*H))} 前拿掉濾包。`;
  return `<p>${esc(title(b))}${t}</p>`+(old?'':`<p><b>拿出來了就點這裡。</b></p>`+hit('','拿出來了',`data-a="open" data-id="${b.id}"`))+act('toss',b.id,'倒掉了，重新做一瓶');
}
// 紀錄的包裝照片；沒有照片就畫那一杯的評價，還沒評分就畫一杯咖啡
const face=l=>l.photo?`<img class="face" data-of="${l.id}" loading="lazy" src="/photos/${l.photo}" alt="">`
  :l.rate?mark(keyOf(l),'face',HOT(l)):`<span class="face ${tone(l)}">${wear(l)}</span>`;
const wear=l=>l.mode==='hand'?pic({draw:'cone',level:.6,bed:'dry',mug:l.into==='mug'},'60 74 204 186'):pic(l.mode==='ice'?{ice:1,level:.85}:{jar:1,bag:1,level:.9,lid:1,dark:1},CROP);
const bagPic=`<svg viewBox="74 82 172 110" aria-hidden="true">${bagOn}</svg>`;
function logHTML(){
  const a=list().filter(l=>l.status==='done'),tab=(k,t)=>btn('as-'+k,t,'as',`aria-pressed="${look===k}"`);
  const row=l=>look==='album'?`<span class="pack">${face(l)}${l.photo&&l.rate?mark(keyOf(l),'tag',HOT(l)):''}</span><b class="nm">${esc(title(l))}</b><span class="meta">${verdict(l)}</span><span>${day(l.at)}${isHand(l)?`，${modeOf(l)}`:''}</span>`
    :`${l.photo?face(l):`<span class="face ${tone(l)}">${isHand(l)?wear(l):bagPic}</span>`}<span><b class="nm">${esc(title(l))}</b><span class="meta">${verdict(l)}</span><span>${day(l.at)}，${modeOf(l)}</span></span>${l.rate?mark(keyOf(l),'tag',HOT(l)):''}`;
  return (gone?`<p class="note undo">已刪除「${esc(title(gone))}」 ${btn('undo','復原','link')}</p>`:'')+
   (a.length?`<div class="looks">${tab('album','相簿')}${tab('list','列表')}</div><ul class="${look}">${a.map(l=>`<li>${act('cup',l.id,row(l),'cell')}</li>`).join('')}</ul>`
   :`<p style="margin-top:14px">還沒有紀錄。泡完第一杯，包裝照片、參數和你的評價就會出現在這裡。</p>`)+`<p class="tools">紀錄和照片都存在這支手機裡，換手機前先匯出備份。</p><div class="do tools">${btn('skin','換外觀','link')}${btn('gear',gear.how?'換磨豆機':'設定磨豆機','link')}${btn('export','匯出備份','link')}${btn('import','匯入備份','link')}${btn('check','檢查更新','link')}</div>${said?`<p class="note" role="status">${esc(said)}</p>`:''}`;
}
const oldOf=l=>l.roasted?`烘好第 ${Math.max(0,Math.floor((l.at-new Date(l.roasted+'T00:00'))/864e5))} 天`:'';
/* 一杯的細節：從紀錄點進來 */
function one(){
  const l=logs[S.id],r=recipe(l),d=(t,v)=>`<div><dt>${t}</dt><dd>${v}</dd></div>`;
  app.innerHTML=`<main class="step log one"><div class="bar">${btn('back','返回','link')}</div><div class="main form">${l.photo?act('photo',l.id,face(l),'peek'):face(l)}<div class="txt">
   <h2 tabindex="-1">${esc(title(l))}</h2>
   <p class="meta">${esc([when(l.at),modeOf(l),l.shop,l.roast,oldOf(l)].filter(Boolean).join('，'))}</p>
   ${l.rate?`<div class="k k-${keyOf(l)} said"><div><b>${RATE[l.rate]}${WHY[l.why]?`，${WHY[l.why]}`:''}</b>${l.note?`<p>${esc(l.note)}</p>`:''}</div>${l.photo&&skin==='a'?mark(keyOf(l),'tag',HOT(l)):''}</div>`:`<p>還沒評分</p>${l.note?`<p>${esc(l.note)}</p>`:''}`}
   <dl class="sum">${isHand(l)?d(l.how==='pre'?'咖啡粉':'豆子',l.dose+'g')+(l.how==='pre'?'':d(l.how==='blade'?'磨多久':'刻度',l.grind==null?'中細':Hand.say(l,l.grind)))+d('熱水',r.hot+'g')+(l.iced?d('冰塊',r.ice+'g'):'')+d('水溫',l.temp+' 度')+d('滴完',l.secs?mmss(l.secs):'沒量到'):d('咖啡粉',l.dose+'g')+(l.mode==='ice'?d('水溫',l.temp+' 度')+d('熱水',r.hot+'g')+d('冰塊',r.ice+'g'):d('冷開水',r.water+'g'))}</dl>
   ${S.err?`<p class="note" role="alert">${esc(S.err)}</p>`:''}${act('again',l.id,'再泡這包','go')}<div class="do">${act('rate',l.id,l.rate?'改評價':'說說好不好喝')}${act('snap',l.id,l.photo?'換照片':'拍照片')}${l.photo&&l.photo[0]!=='c'?act('trim',l.id,'裁掉背景'):''}${act('del',l.id,'刪除')}</div></div></div></main>`;
}
function home(){
  const b=brewing(),u=list().find(l=>l.status==='done'&&!l.rate&&Date.now()-l.at<48*H);
  const old=[...app.querySelectorAll('.pane')].map(e=>e.scrollTop),was=old.length?old:[0,logTop],n=list().filter(l=>l.status==='done').length;
  app.innerHTML=`<main class="pages"><div class="pager" id="pager"><nav class="tabs">${btn('tab0','<span>泡咖啡</span>','tab')}${btn('tab1',`<span>喝過的咖啡${n?' '+n:''}</span>`,'tab')}</nav><div class="pane home"><section class="ice">${homeArt()}<div class="num" aria-hidden="true"><b>10<small>分鐘起</small></b></div><div class="txt"><h2>現在就喝</h2><p>濾掛包 10 分鐘，咖啡豆 15 分鐘。要有磅秤，沖冰的還要冰塊。</p>${hit('goIce2','現在就喝')}${halfway()?btn('resume','剛才沖到一半，接著沖','link'):u?act('rate',u.id,esc(title(u))+'還沒評分，說說好不好喝'):''}</div></section>
  <section class="night">${pic({jar:1,bag:1,level:.9,lid:1,dark:1},CROP)}<div class="num" aria-hidden="true"><b>8<small>小時</small></b></div><div class="txt"><h2>明早再喝</h2>${b?brewHTML(b):`<p>濾掛包冷泡，不要熱沖後冰到隔天，那樣容易變苦澀。</p><label for="drink">幾點要喝<input type="time" id="drink" value="${drinkAt}"></label><div id="plan" class="txt">${planHTML()}</div>`}</div></section></div>
  <section class="pane log" aria-label="喝過的咖啡">${logHTML()}</section></div>
  <div id="up" class="up" role="status">${upHTML()}</div></main>`;
  // 重畫後留在原來那一頁、原來的捲動位置
  const g=$('pager');g.scrollLeft=page*g.clientWidth;g.querySelectorAll('.pane').forEach((e,i)=>{e.scrollTop=was[i]||0});
  g.addEventListener('scroll',()=>{if(!g.isConnected||!g.clientWidth)return;const i=Math.round(g.scrollLeft/g.clientWidth);if(i!==page){page=i;markTab()}},{passive:true});
  markTab();
}
/* 有新版本：首頁底部出現一條，按了就下載，再由手機的安裝畫面接手 */
const newer=(a,b)=>{const p=v=>String(v).replace(/^v/,'').split('.').map(Number),x=p(a),y=p(b);for(let i=0;i<3;i++){const d=(x[i]||0)-(y[i]||0);if(d)return d>0}return false};
function upHTML(){
  if(!up.v)return '';
  const t={get:`下載中 ${up.pct||0}%`,ready:'新版本下載好了',open:'下載好了，按手機跳出的「更新」。',fail:'沒有更新成功，確認網路後再試一次。'}[up.st]||`有新版本 ${esc(up.v)}`;
  return `<div><b>${t}</b>${!up.st&&up.notes?`<p>${esc(up.notes)}</p>`:''}</div>`+(up.st==='get'?'':btn(up.st==='ready'||up.st==='open'?'install':'update',{ready:'安裝',open:'再開一次',fail:'重試'}[up.st]||'更新','go'));
}
let looked=0;
const lookUp=()=>{up.seen=1;looked=Date.now();N&&N.checkUpdate(false)};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&up.seen&&Date.now()-looked>12*H)lookUp()});
const drawUp=()=>{const e=$('up');if(e)e.innerHTML=upHTML()};
function sawRelease(x){
  const has=newer(x.v,x.now);
  if(has&&!(up.st&&up.st!=='fail'&&up.v===x.v.replace(/^v/,'')))up={seen:1,v:x.v.replace(/^v/,''),notes:String(x.notes||'').trim().slice(0,120)};
  if(!has&&up.st!=='get')up={seen:1};
  if(x.ask)said=has?`有新版本 ${up.v}，按下面的「更新」。`:`已經是最新版（${x.now}）。`;
  if(S.v==='home')x.ask?home():drawUp();
}
/* 左右滑：第一頁泡咖啡，第二頁喝過的咖啡 */
const markTab=()=>[0,1].forEach(i=>$('tab'+i).setAttribute('aria-current',i===page));
const slide=i=>{const g=$('pager');g.scrollTo({left:i*g.clientWidth,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})};
function bigPhoto(l){const d=document.createElement('dialog');d.className='big';d.innerHTML=img(l,'')+btn('shut','關閉','sub');d.onclick=d.onclose=()=>d.remove();document.body.append(d);d.showModal()}

/* ---------- 選咖啡、讀包裝、確認參數 ---------- */
const shell=(inner,left,cls='form')=>{app.innerHTML=`<main class="step ${S.mode==='cold'?'night':'ice'}"><div class="bar">${btn('quit','回首頁','link')}</div><div class="main ${cls}">${left}<div class="txt">${inner}</div></div></main>`};
/* 現在就喝：濾掛還是豆子，加上喝過的，都在同一頁。喝過的一點就走，不用再回答是哪一種 */
const block=(id,cl,o,big,p,crop='56 20 208 240')=>`<button type="button" id="${id}" class="band k ${cl}" aria-label="${big}，${p}">${skin==='b'?'':pic(o,crop)}<b class="ans">${big}</b><span class="hint">${p}</span></button>`;
const topBar=(h,p,b=btn('back','返回','link'))=>`<div class="top"><div class="bar">${b}</div><h2 id="ask" tabindex="-1">${h}</h2>${p?`<p>${p}</p>`:''}</div>`;
function pickNow(){
  const seen={},old=list().filter(l=>{const k=isHand(l)+beanKey(l);return l.name&&!seen[k]&&(seen[k]=1)}).slice(0,6);
  app.innerHTML=`<main class="rate pickrate">${topBar('這次泡哪一包？',S.err?esc(S.err):'',btn('quit','回首頁','link'))}
  <div class="bands">${block('kindDrip','q-ice',{bagOn:1},'濾掛包','大約 10 分鐘','66 78 188 184')}${block('kindBean','q-warm',{draw:'pouch'},'咖啡豆','大約 15 分鐘','76 36 168 226')}</div>
  <div class="again">${old.length?`<p>喝過的，點了直接泡</p>${old.map(l=>act('use',l.id,`${l.photo?face(l):`<span class="face ${tone(l)}">${isHand(l)?wear(l):bagPic}</span>`}<span><b class="nm">${esc(title(l))}</b><span>${isHand(l)?'咖啡豆':'濾掛包'}，${l.rate?'上次'+verdict(l):'沒評分'}</span></span>`,'row')).join('')}`:''}
  <div class="self"><b>沒有包裝，自己填</b><div class="selfs">${btn('manual','濾掛包','q-ice')}${btn('selfBean','咖啡豆','q-warm')}</div></div></div></main>`;
}
/* 器材只問一次，之後從確認頁那一排或紀錄最下面換。S.g 是選到一半的，全部選完才換掉舊的 */
const HOWS=[['hand','q-ice','手搖','用手轉的','84 16 180 244'],['elec','q-warm','電動','有刻度可以轉','84 16 152 244'],['blade','q-pale','刀片','按著就一直轉','84 6 152 254'],['pre','q-dark','沒有','買店家磨好的粉','84 36 152 224']];
const ASKS=g=>['how',...(g.how==='hand'||g.how==='elec'?['mill',...(g.mill&&Hand.MILLS[g.mill].per?[]:['base'])]:[]),'into'];
function gearPage(){
  const g=S.g,m=Hand.MILLS[g.mill],page=(c,x)=>{app.innerHTML=`<main class="rate gear ${c}">${x}</main>`};
  if(S.ask==='how')return page('hows',topBar('用什麼磨豆子？','')+`<div class="bands">${HOWS.map(([k,c,t,p,v])=>block('g-how-'+k,c,{draw:k},t,p,v)).join('')}</div>`);
  if(S.ask==='mill')return page('mills',topBar('是哪一台？','選了就知道刻度要從多少開始。')+`<div class="again">${Object.entries(Hand.MILLS).filter(e=>e[1].how===g.how).map(([k,x])=>`<button type="button" id="g-mill-${k}" class="row"><b>${x.name}</b></button>`).join('')}</div>${foot('g-mill-','不在上面')}`);
  if(S.ask==='base')return page('base',topBar(m?'平常刻度是多少？':'手沖用什麼刻度？',m?'這是常見的起點。你平常手沖有固定的刻度，就改成你的。':g.how==='hand'?'轉到最緊，再往回數到你平常用的格數。不知道就跳過，我教你用看的。':'轉盤上你平常用的數字。不知道的話，最大是 8 就填 3.5，最大是 40 就填 15。')
    +`<form class="again" id="f"><label for="c-base"><span>${m?m.name:g.how==='hand'?'從最緊往回幾格':'轉盤上的數字'}</span><input class="fld" id="c-base" type="number" inputmode="decimal" min="0.5" max="400" step="any" value="${g.base??''}"></label></form><div>${m?'':alt('g-base-no','不知道，先跳過')}${foot('g-base-ok','就用這個')}</div>`);
  page('into',topBar('咖啡滴到哪裡？','濾杯要架得穩，選你平常用的。')+`<div class="bands">${block('g-into-pot','q-ice',{draw:'cone',level:.6,bed:'dry'},'咖啡壺','滴完再倒','60 74 204 186')}${block('g-into-mug','q-warm',{draw:'cone',mug:1,bed:'dry'},'杯子','直接滴進去','60 74 204 186')}</div>`);
}
const askGear=x=>{S={v:'gear',mode:'hand',ask:'how',g:{...gear},...x};show()};
function gearNext(){ // 往下一題；都答完就存起來，回到原來要做的事
  const a=ASKS(S.g),i=a.indexOf(S.ask);calm=Date.now()+400;
  if(i<a.length-1){S={...S,ask:a[i+1]};return show()}
  gear=gearOf(S.g);const {back,use,scan}=S;
  if(back)S={...back};else if(use&&logs[use])return openEdit(bean(logs[use]),'old');else if(scan)S={v:scan,mode:'hand',...(scan==='edit'?{c:bean({iced:true}),from:'hand',tip:''}:{})};else{page=1;return goHome()}
  show();
}
const gearBack=()=>{const a=ASKS(S.g),i=a.indexOf(S.ask);if(i>0)S={...S,ask:a[i-1]};else if(S.back)S=S.back;else if(S.use||S.scan)S={v:'pick',mode:'hand'};else{page=1;return goHome()}show()};
const gearName=()=>{const m=Hand.MILLS[gear.mill];return(m?m.name:{hand:'手搖磨豆機',elec:'電動磨豆機',blade:'刀片磨豆機',pre:'店家磨好的粉'}[gear.how])};
/* 豆子的確認頁：不問粉水比和水溫，由焙度和上次的評價決定。冰的熱的在最下面選，選了就開始 */
const halfHTML=iced=>{const {c}=dial(bean(S.c),iced),r=recipe(c);return `熱水 ${r.hot}g<br>${iced?`冰塊 ${r.ice}g`:c.temp+' 度'}`};
function editBean(){
  const c=S.c,f=(k,t,x)=>`<label for="c-${k}">${t}<input class="fld" id="c-${k}" data-k="${k}" value="${esc(c[k])}" ${x}></label>`,two=[true,false].map(i=>dial(bean(c),i)).filter(x=>x.last).sort((a,b)=>b.last.at-a.last.at),tip=S.tip||(two[0]?(two[0].c.iced?'冰的：':'熱的：')+two[0].tip:'');
  app.innerHTML=`<main class="step beanform"><div class="bar">${btn('quit','回首頁','link')}</div><div class="main form"><div class="txt"><h2 tabindex="-1">${S.from==='photo'?'我讀到這些，對嗎？':S.from==='old'?'再泡這包':'填一下袋子上的字'}</h2>${tip?`<p class="note">${esc(tip)}</p>`:''}
  <form class="txt" id="f">${f('name','咖啡名稱','maxlength="80"')}${(S.names||[]).length>1?`<div class="chips"><small>名稱不對？點一個換掉</small>${S.names.map((n,i)=>`<button type="button" class="chip" data-n="${i}">${esc(n)}</button>`).join('')}</div>`:''}
  <div class="two">${f('dose',gear.how==='pre'?'咖啡粉（g）':'豆子（g）','type="number" inputmode="decimal" min="5" max="30" step=".5"')}<label for="c-roast">焙度<select class="fld" id="c-roast" data-k="roast"><option value="">不知道</option>${Object.keys(ROAST).map(r=>`<option ${r===c.roast?'selected':''}>${r}</option>`).join('')}</select></label></div>
  <button type="button" id="gear" class="rowlink"><span><b>${esc(gearName())}</b><span>滴到${gear.into==='pot'?'咖啡壺':'杯子'}，不對就點這裡換</span></span></button>
  ${f('shop','店家或品牌','maxlength="60"')}${f('roasted','烘豆日期','type="date"')}</form>${btn('repick','換一包','link')}</div>${c.photo?`<figure class="shot">${img(c,'')}<figcaption><span class="do">${btn('snap','換照片','link')}${btn('nophoto','不要存','link')}</span></figcaption></figure>`:noShot()}</div>
  <div class="halves"><button type="button" id="pourIce" class="half q-ice"><b>沖冰的</b><span id="s-ice">${halfHTML(true)}</span></button><button type="button" id="pourHot" class="half q-warm"><b>沖熱的</b><span id="s-hot">${halfHTML(false)}</span></button></div></main>`;
}
// 克數沒填好就先停下來
function badField(){const bad=[...document.querySelectorAll('#f input[type=number]')].find(e=>!e.value||+e.value<+e.min||+e.value>+e.max);if(bad){bad.focus();bad.reportValidity()}return bad}
function startHand(iced){if(badField())return;S.c=dial(bean(S.c),iced).c;S.id='';half=null;go('hand',0)}
function pick(){
  if(S.mode!=='cold')return pickNow();
  const seen={},old=list().filter(l=>l.name&&!isHand(l)&&!seen[beanKey(l)]&&(seen[beanKey(l)]=1)).slice(0,4);
  shell(`<h2 tabindex="-1">這次泡哪一包？</h2>${S.err?`<p class="note" role="alert">${esc(S.err)}</p>`:'<p>掃包裝上有寫克數和沖煮建議的那一面。</p>'}
   ${btn('scan','掃描包裝')}${btn('manual','沒有包裝，自己填','sub')}
   ${old.length?`<div class="old"><p>或選喝過的</p>${old.map(l=>act('use',l.id,`${img(l)}<span>${esc(title(l))}<br><small>${esc([l.shop,l.roast,'上次'+(l.rate?verdict(l):'沒評分')].filter(Boolean).join('，'))}</small></span>`,'x')).join('')}</div>`:''}`,pic({jar:1,bag:1},CROP));
}
/* 掃描：鏡頭畫面在網頁底下，手機每秒送來幾次讀到的字 */
const FINDB={name:['名稱',v=>v],roast:['焙度',v=>v],roasted:['烘豆日',v=>v.slice(5).replace('-','/')],dose:['一杯克數',v=>v+' g']},finds=()=>S.mode==='hand'?FINDB:FIND;
const FIND={dose:['克數',v=>v+' g'],ratio:['粉水比',v=>'1:'+v],temp:['水溫',v=>v+' 度'],roast:['焙度',v=>v]};
function scan(){
  document.documentElement.classList.add('live');
  if(!eye){eye={t:Scan.tracker(S.mode==='hand'),got:{},zoom:2,torch:false};N&&N.scanStart()}
  app.innerHTML=`<main class="scan"><div class="bar">${btn('back','返回','link')}</div><div class="aim" id="aim" aria-label="鏡頭畫面，點一下對焦"></div>
  <div class="sheet"><h2 tabindex="-1">對著包裝慢慢移動</h2><p id="hint">${S.mode==='hand'?'掃有寫焙度的那一面。':'掃有寫克數的那一面。'}離 20 公分左右，不用按快門。</p><dl class="find" id="find">${findHTML()}</dl>
  <div class="cam">${btn('torch','補光','sub','aria-pressed="false"')}${btn('zoom','放大 2 倍','sub')}${btn('gallery','選照片','sub')}</div>${btn('done','用讀到的資料')}</div></main>`;
}
const findHTML=()=>Object.entries(finds()).map(([k,[t,f]])=>{const v=eye.got[k];return `<div class="${v!=null?'hit':''}"><dt>${t}</dt><dd>${v!=null?esc(f(v)):'找找看'}</dd></div>`}).join('');
function sawLines(lines){
  if(S.v!=='scan'||!eye)return;
  eye.t.add(lines);const F=Object.keys(finds()),g=eye.t.get();if(S.mode==='hand')g.name=eye.t.names()[0];const n=F.filter(k=>g[k]!=null).length,was=F.filter(k=>eye.got[k]!=null).length;
  eye.got=g;$('find').innerHTML=findHTML();
  if(n>was)beep(1);
  if(n===4&&!eye.end)eye.end=setTimeout(finishScan,700);
}
function stopScan(){if(eye||cam){clearTimeout(eye?eye.end:cam.late);eye=cam=null;N&&N.scanStop()}document.documentElement.classList.remove('live')}
function finishScan(){
  if(!eye)return;const t=eye.t,g=t.get(),names=t.names(),flat=Scan.norm(t.text()).replace(/\s+/g,'').toLowerCase();stopScan();
  const B=S.mode==='hand',old=list().find(l=>isHand(l)===B&&l.name.length>1&&flat.includes(Scan.norm(l.name).replace(/\s+/g,'').toLowerCase()));
  const lost=['dose','ratio','temp','roast'].filter(k=>g[k]==null);if(!old&&!names.length&&lost.length===4){S={v:'pick',mode:S.mode,err:'沒有讀到字。換個亮一點的地方再掃一次，或自己填。'};return show()}
  const kind=Scan.parse(t.text()).kind,warn=B&&kind==='drip'?'這包看起來是濾掛包。是的話，按下面的「換一包」，再選濾掛包。':!B&&kind==='bean'&&S.mode==='ice'?'這包看起來是咖啡豆。是的話，按下面的「換一包」，再選咖啡豆。':'';
  if(B)return openEdit(bean({iced:true,name:old?old.name:names[0]||'',shop:old?old.shop:'',roast:g.roast||(old?old.roast:''),roasted:g.roasted||'',dose:g.dose??(old?old.dose:15),bagT:g.temp,bagR:g.ratio,photo:(N&&N.savePhoto())||(old?old.photo:'')}),'photo',old?[]:names,warn);
  openEdit(bean({name:old?old.name:names[0]||'',shop:old?old.shop:'',roast:g.roast||'',dose:g.dose??10,ratio:g.ratio??15,temp:g.temp??tempOf(g.roast),miss:lost,photo:(N&&N.savePhoto())||(old?old.photo:'')}),'photo',old?[]:names,warn);
}
/* 拍包裝正面。S.was 是原來的確認頁，S.id 是要換照片的紀錄，兩個只會有一個。
   cam 是這次開的鏡頭：n 是編號，手機回來的結果編號不同就不理；off 是鏡頭沒開成；photo 是拍好還沒決定要不要用的，已經裁掉背景；full 是沒裁的原圖，whole 是現在看原圖 */
function openCam(){clearTimeout(cam&&cam.late);cam={n:++tries,torch:false,busy:false,err:'',off:false,photo:''};N&&N.snapStart(cam.n)}
// 以前的照片裁掉背景：手機裁好會送 shot 回來，再讓人看過
function trimOld(l){clearTimeout(cam&&cam.late);cam={n:++tries,late:setTimeout(()=>sawShot({n:cam&&cam.n,err:'手機沒有反應，照片沒有動。'}),10000)};app.querySelector('[data-a=trim]').textContent='裁切中';N&&N.trim(cam.n,l.photo)}
function snap(){
  if(!cam)openCam();
  const {photo,full,whole,busy,err,off}=cam,bar=`<div class="bar">${btn('back','返回','link')}</div>`,dim=x=>x?'disabled':'';
  document.documentElement.classList.toggle('live',!photo);
  app.innerHTML=photo?`<main class="scan look">${bar}<img src="/photos/${whole?full:photo}" alt="${full&&!whole?'裁好的照片':'原本的照片'}"><div class="sheet"><h2 tabindex="-1">這張可以嗎？</h2>${full?`<p>${whole?'這是原圖，背景會一起存。':'只留下包裝，背景裁掉了。'}</p>`:''}${btn('usePhoto','用這張')}<div class="cam two">${full?btn('whole',whole?'看裁好的':'看原圖','sub'):''}${btn('retake','重拍','sub')}</div></div></main>`
  :`<main class="scan">${bar}<div class="aim" id="aim" aria-label="鏡頭畫面，點一下對焦"></div>
  <div class="sheet"><h2 tabindex="-1">${busy?'先別動，拍照中':'拍包裝正面'}</h2>${err?`<p class="note" role="alert">${esc(err)}</p>`:'<p>把包裝放進框裡，框外不會拍進去。</p>'}
  <div class="cam snap">${btn('torch','補光','sub',`aria-pressed="${cam.torch}" ${dim(off)}`)}${off?btn('retake','重試'):btn('shutter','拍照','go',dim(busy))}${btn('album','選照片','sub',dim(busy))}</div></div></main>`;
}
function shoot(){
  if(!cam||cam.busy||cam.off)return;
  const a=$('aim').getBoundingClientRect(),n=cam.n;cam.busy=true;cam.err='';
  cam.late=setTimeout(()=>sawShot({n,err:'相機沒有反應，再試一次。',off:true}),10000);
  N&&N.snap(n,a.left/innerWidth,a.top/innerHeight,a.right/innerWidth,a.bottom/innerHeight);snap();
}
function sawShot(x){
  if(S.v==='one'&&cam&&x.n===cam.n){ // 以前的照片裁好了，或裁不出來
    clearTimeout(cam.late);const l=logs[S.id];if(!x.photo){S={...S,err:String(x.err||'')};return show(false)}
    S={v:'snap',id:l.id};cam={n:cam.n,torch:false,photo:x.photo,full:l.photo};calm=Date.now()+350;return show();
  }
  if(S.v!=='snap'||!cam||x.n!==cam.n||cam.photo||cam.off)return;
  clearTimeout(cam.late);cam={...cam,busy:false,err:String(x.err||''),off:!!x.off,photo:x.photo||'',full:x.full||''};
  if(cam.photo||cam.off){N&&N.scanStop();cam.torch=false;calm=Date.now()+350}
  snap();
}
// 離開拍照，回到原來的地方；有 photo 才換照片，其他都不動
function leaveSnap(photo){
  const {was,id}=S;calm=Date.now()+350;
  if(was){S=photo?{...was,c:{...was.c,photo}}:was;return show()}
  if(photo&&logs[id])logs[id]={...logs[id],photo};
  if(logs[id])S={v:'one',id};else{page=1;S={v:'home'}}show();
}
// 帶入同一包、同一種做法的上次評價
function openEdit(c,from,names=[],warn=''){
  if(isHand(c)){S={v:'edit',mode:'hand',c,from,tip:warn,names};return show()}
  let tip='';const k=beanKey(c),l=c.name&&list().find(x=>x.mode===S.mode&&x.rate&&beanKey(x)===k);
  if(l){const n=tune(l);
    if(S.mode==='ice'){tip=n.temp<l.temp?`上次說${WHY[l.why]}，這次水溫降到 ${n.temp} 度。`:n.temp>l.temp?`上次說${WHY[l.why]}，這次水溫升到 ${n.temp} 度。`:l.rate==='good'?'上次你說好喝，照上次的參數。':'沿用上次的參數。'}
    else tip=n.ratio>l.ratio?'上次說太苦或太澀，這次水多一點。':n.ratio<l.ratio?'上次說太淡，這次水少一點。':l.rate==='good'?'上次你說好喝，照上次的參數。':'沿用上次的參數。';
    c={...c,temp:n.temp,ratio:n.ratio,dose:l.dose,miss:[]};
  }
  S={v:'edit',mode:S.mode,c,from,tip:warn||tip,names};show();
}
const miss=k=>S.c.miss.includes(k)?`<small id="m-${k}">沒讀到，先用常見值</small>`:'';
const sumHTML=()=>{const c=bean(S.c),r=recipe(c);return (S.mode==='ice'?[['熱水',r.hot+'g'],['冰塊',r.ice+'g'],['第一次倒',r.pour[0].g+'g'],['開蓋放涼',mmss(r.wait)]]:[['冷開水',r.water+'g'],['冷藏','8 到 12 小時']]).map(x=>`<div><dt>${x[0]}</dt><dd>${x[1]}</dd></div>`).join('')};
function edit(){
  if(S.mode==='hand')return editBean();
  const c=S.c,f=(k,t,a,b,st,u)=>`<label for="c-${k}">${t}<input class="fld" id="c-${k}" data-k="${k}" type="number" inputmode="decimal" min="${a}" max="${b}" step="${st}" value="${esc(c[k])}">${miss(k)}</label>`;
  shell(`<h2 tabindex="-1">${S.from==='photo'?'我讀到這些，對嗎？':S.from==='old'?'再泡這包':'填一下包裝上的字'}</h2>${S.tip?`<p class="note">${esc(S.tip)}</p>`:''}
  <form class="txt" id="f"><label for="c-name">咖啡名稱<input class="fld" id="c-name" data-k="name" maxlength="80" value="${esc(c.name)}">${c.miss.includes('name')?'<small id="m-name">沒讀到，填了才能記住你的口味</small>':''}</label>
  ${(S.names||[]).length>1?`<div class="chips"><small>名稱不對？點一個換掉</small>${S.names.map((n,i)=>`<button type="button" class="chip" data-n="${i}">${esc(n)}</button>`).join('')}</div>`:''}
  <label for="c-shop">店家或品牌<input class="fld" id="c-shop" data-k="shop" maxlength="60" value="${esc(c.shop)}"></label>
  <div class="two">${f('dose','咖啡粉（g）',5,30,.5)}${f('ratio','粉水比 1 比',10,20,.1)}
  <label for="c-roast">焙度<select class="fld" id="c-roast" data-k="roast"><option value="">不知道</option>${Object.keys(ROAST).map(r=>`<option ${r===c.roast?'selected':''}>${r}</option>`).join('')}</select>${c.miss.includes('roast')?'<small id="m-roast">沒讀到</small>':''}</label>
  ${S.mode==='ice'?f('temp','水溫（度）',80,96,1):''}</div></form>
  <dl class="sum" id="sum" aria-live="polite">${sumHTML()}</dl>${btn('begin','參數對，開始做')}${btn('repick','換一包','sub')}`,
  c.photo?`<figure class="shot">${img(c,'')}<figcaption>這張會跟著紀錄存起來。<span class="do">${btn('snap','換照片','link')}${btn('nophoto','不要存','link')}</span></figcaption></figure>`:noShot());
}
const noShot=()=>`<div class="shot">${S.mode==='hand'?pic({draw:'pouch'},'76 36 168 226'):pic(S.mode==='ice'?{ice:1,level:.85}:{jar:1,bag:1,level:.9,lid:1,dark:1},CROP)}${btn('snap','拍包裝照片','sub')}</div>`;

/* ---------- 引導步驟 ---------- */
const barHTML=L=>`<div class="bar">${btn('back',S.jump?'回首頁':'上一步','link')}<ol aria-label="第 ${S.i+1} 步，共 ${L.length} 步">${L.map((_,i)=>`<li class="${i<=S.i?'on':''}"></li>`).join('')}</ol>${S.jump?'':btn('quit','離開','link')}</div>`;
const halfway=()=>half&&Date.now()-half.at<20*6e4; // 沖到一半按了離開，20 分鐘內可以接著沖
const sec=()=>S.t0?Math.floor((Date.now()-S.t0)/1000):0;
const phase=s=>!s.t||!S.t0?'':sec()<s.t?'run':s.late&&sec()>=s.t+(s.lt||LATE)?'late':'end';
const foot=(id,t,c='')=>`<button type="button" id="${id}" class="foot ${c}"><b class="ans">${t}</b></button>`;
const alt=(id,t)=>`<button type="button" id="${id}" class="foot alt">${t}</button>`;
const left01=s=>(100*(s.up?Math.min(1,sec()/(s.t-105)):1-sec()/s.t)).toFixed(1)+'%';
function step(){
  const L=flow[S.v](S.c,recipe(S.c),S.n),s=L[S.i];if(s.k==='taste')return taste(L);
  shown=phase(s);const v={...s,...(s[shown]||(shown&&s.run))},o=v.o;
  let h=v.h,p=v.p||'',acts;
  if(s.k==='fridge'){const q=plan();
    p=`放好再按，我會記下時間。${when(q.k==='short'?Date.now()+8*H:q.out)} 拿出來。`;acts=foot('fridge','放進冰箱了');
  }else if(s.k==='night'){
    h=`${when(logs[S.id].out)} 拿出來`;
    p=S.rang?'鬧鐘設好了，到時候手機會響。拿出來時打開 App，接著做最後兩步。':'按一下，我幫你在手機的時鐘裡設好鬧鐘。';
    acts=alt('next','我已經拿出來了')+(S.rang?foot('home','完成，回首頁'):alt('home','不用鬧鐘')+foot('alarm',`設 ${hm(logs[S.id].out)} 的鬧鐘`));
  }else if(s.go&&!shown)acts=`<button type="button" id="start" class="foot tick"><svg viewBox="0 0 48 56" aria-hidden="true"><path d="M17 4h14M24 5v9M40 13l4 4"/><circle cx="24" cy="33" r="18"/><path d="M24 33V22"/></svg><span><b>${s.go}</b><span>計時 ${nice(s.t)}</span></span></button>`;
  else acts=(v.alt?alt(...v.alt):'')+(shown==='run'?`<div class="foot run" id="run" style="--p:${left01(s)}"><div class="clock" id="clock" role="timer">${mmss(s.up?sec():s.t-sec())}</div></div>`:'')+(v.main?foot(...v.main):v.b&&(shown||!s.t)?foot('next',v.b):'');
  app.innerHTML=`<main class="step guide ${tone({...S.c,mode:S.v})}" style="--lv:${((S.i+1)/L.length).toFixed(3)}">${barHTML(L)}
  <div class="main go-step">${pic(o)}<div class="txt">${o.lcd||o.big?`<div class="lcd" aria-hidden="true">${o.lcd||o.big}</div>`:''}<div class="txt" aria-live="polite"><h2 tabindex="-1">${h}</h2>${s.kit?`<dl class="kit">${s.kit.map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`:''}<p>${p}</p></div></div></div><div class="acts">${acts}</div></main>`;
}
/* 評分：跟首頁一樣，一個答案一整塊，點哪裡都算 */
const CUT='92 88 136 170';
// [編號, 外觀 B 放到最大的字, 接在後面的字, 說明]
const ASK=[['r-good','好喝','','一下就喝完了'],['r-ok','普通','','喝得下去'],['r-bad','不好喝','','不想再喝一口']];
const WHYS=[['w-bitter','太苦','或太澀','喝完嘴巴乾乾的'],['w-weak','太淡','','像在喝水'],['w-sour','太酸','','酸到皺眉頭'],['w-none','','說不上來','先記著，做法不變']];
const bands=(a,c,hot)=>`<div class="bands ${c}" role="group" aria-labelledby="ask">${a.map(([id,big,rest,p])=>{const k=id.slice(2);return `<button type="button" id="${id}" class="band k k-${k}" aria-label="${big+rest}，${p}">${skin==='b'?'':tastePic(k,CUT,hot)}<b class="ans">${big}<small>${rest}</small></b><span class="hint">${p}</span></button>`}).join('')}</div>`;
// S.re 是重新評價時選到一半的答案，選完才換掉舊的，中途離開舊評價還在
function taste(L){
  const l={...logs[S.id],...S.re},cold=l.mode==='cold',hand=isHand(l),wrap=(c,x)=>{app.innerHTML=`<main class="rate ${cold?'night':'ice'} ${c}">${x}</main>`};
  const top=(h,p)=>`<div class="top">${barHTML(L)}<h2 id="ask" tabindex="-1">${h}</h2><p>${p}</p></div>`;
  if(!l.rate)return wrap('',top('好喝嗎？',`先喝幾口<span class="cut">${esc(title(l))}</span>再回答。${cold?'加冰塊也可以，今天喝完。':''}`)+bands(ASK,'ask',HOT(l)));
  if(l.rate!=='good'&&!l.why)return wrap('',top('哪裡不對？',`你說${RATE[l.rate]}，選最明顯的一個。`)+bands(WHYS,'why',HOT(l)));
  // 記好了：上面是你說的，中間是下次會改什麼，下面整塊是存好
  const n=tune(l),r=recipe({...l,...n}),hot=n.temp!==l.temp,wet=n.ratio!==l.ratio,k=l.why||l.rate;
  const less={bitter:'比較不苦',weak:'會濃一點',sour:'比較不酸'}[l.why];
  const from=cold?recipe(l).water:l.temp,to=cold?r.water:n.temp,u=cold?'g':'度',what=cold?'冷開水':'水溫';
  const same=(h,p)=>`<p>下次泡這包</p><h3>${h}</h3><p>${p}</p>`;
  const turn=(a,b,u,label)=>`<div class="turn ${String(a)[2]&&String(b)[2]?'long':''}" role="img" aria-label="從 ${a} ${u}改成 ${b} ${u}"><s>${a}</s><svg viewBox="0 0 44 40" aria-hidden="true"><path d="M3 20h36M24 5l15 15-15 15"/></svg><b>${b}</b><small>${u}</small></div>`;
  const nextHand=()=>{
    const g=Hand.mill(l),f=n.fine>l.fine?'磨細一點':'磨粗一點',so=less||(n.fine>l.fine?'會滴慢一點':'會滴快一點'),old=recipe(l),b=n.by;
    if(l.rate==='good')return same('都不要改',`${l.grind==null?'':`${l.how==='blade'?'磨':'刻度'} ${Hand.say(l,l.grind)}，`}水溫 ${l.temp} 度，水和豆子也一樣。`);
    if(b==='grind')return n.grind==null||g.per?same(f,`${n.grind==null?'':`從 ${Hand.say(l,l.grind)}改成 ${Hand.say(l,n.grind)}，`}${so}。`):`<p>下次泡這包，${g.how==='blade'?'總共磨':'刻度改成'}</p>${turn(l.grind,n.grind,g.unit)}<p>${f}，${so}。</p>`;
    if(b==='temp')return `<p>下次泡這包，水溫改成</p>${turn(l.temp,n.temp,'度')}<p>開蓋放涼 ${nice(r.wait)}，${so}。</p>`;
    if(b==='ratio')return `<p>下次泡這包，熱水改成</p>${turn(old.hot,r.hot,'g')}<p>${l.iced&&r.ice!==old.ice?`冰塊也改成 ${r.ice}g，`:'水少一點，'}會濃一點。</p>`;
    if(b==='again')return same('先照舊','同樣的做法你說過好喝。再沖一次，還是不好喝就改。');
    return b==='end'?same('已經調到底了','參數先不改，可能是這包豆子不合你的口味。'):same('先不改','下次喝出哪裡不對再告訴我。');
  };
  const next=hand?nextHand():l.rate==='good'?`<p>下次泡這包，${what}一樣</p><div class="turn"><b>${from}</b><small>${u}</small></div><p>其他參數也都一樣。</p>`:
    hot||wet?`<p>下次泡這包，${what}改成</p><div class="turn ${String(from)[2]?'long':''}" role="img" aria-label="從 ${from} ${u}改成 ${to} ${u}"><s>${from}</s><svg viewBox="0 0 44 40" aria-hidden="true"><path d="M3 20h36M24 5l15 15-15 15"/></svg><b>${to}</b><small>${u}</small></div><p>${hot?`開蓋放涼 ${nice(r.wait)}`:n.ratio<l.ratio?'水少一點':'水多一點'}，${less}。</p>`:
    l.why==='none'?same('先不改','下次喝出哪裡不對再告訴我。'):
    cold&&l.why==='sour'?same('多冰兩小時','參數先不改，泡滿 10 小時以上。'):same('已經調到底了','參數先不改，可能是這包豆子不合你的口味。');
  wrap('done',`<div class="top k k-${k}">${barHTML(L)}<div class="back">${hit('redo','按錯了，重選')}${skin==='b'?(SIGN[k]?`<b class="sign" aria-hidden="true">${SIGN[k]}</b>`:''):tastePic(k,CUT,HOT(l))}<p>記好了，你說</p><h2 tabindex="-1">${RATE[l.rate]}${l.rate==='good'?'':`<br>${WHY[l.why]||'說不上來'}`}</h2><p class="tap" aria-hidden="true">按錯了，重選</p></div></div>
  <div class="next"><div aria-live="polite">${next}${l.name?'':'<p>沒填名稱，下次要自己選這筆。</p>'}</div><label for="note">想記下來的話<textarea class="fld" id="note" rows="1" maxlength="500" placeholder="例如：有柑橘味，冰塊再少一點">${esc(l.note)}</textarea></label></div>
  <button type="button" id="home" class="band save"><b class="ans">存好，回首頁</b></button>`);
}
const VIEW={home,one,pick,scan,snap,edit,gear:gearPage,ice:step,cold:step,hand:step};
const at=()=>flow[S.v](S.c,recipe(S.c),S.n)[S.i];
// 等它滴完的時候人不在，回來才按的時間不準
const away=()=>{if(S.v==='hand'&&at().k==='drain')S.gap=true};
function show(focus=true){if(S.v!=='scan'&&S.v!=='snap')stopScan();N&&N.keepOn(S.v!=='home');VIEW[S.v]();keep();if(focus){scrollTo(0,0);const h=app.querySelector('h2[tabindex]');if(h)h.focus({preventScroll:true})}}
function go(v,i,x={}){S={v,i,mode:v,c:S.c,id:S.id,t0:0,n:0,b0:S.b0||0,...x};calm=Date.now()+400;show()} // 換步驟後停一下才收下一次點按，連點不會跳步
const goHome=()=>{S={v:'home'};show()};
const newLog=(mode,x)=>{const id=S.id||'l'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);S.id=id;logTop=0;put(cup({...bean(S.c),miss:[],id,at:Date.now(),mode,...x}))};

/* ---------- 操作 ---------- */
const useBean=l=>{S={v:'pick',mode:'hand'};if(!gear.how||!gear.into)return askGear(l?{use:l.id}:{scan:'scan'});l?openEdit(bean(l),'old'):press.scan()};
const press={
  kindDrip:()=>{S={v:'scan',mode:'ice'};show()},kindBean:()=>useBean(),selfBean:()=>{if(!gear.how||!gear.into)return askGear({scan:'edit'});S={v:'edit',mode:'hand',c:bean({iced:true}),from:'hand',tip:''};show()},
  gear:()=>askGear(S.v==='edit'?{back:S}:{}),pourIce:()=>startHand(true),pourHot:()=>startHand(false),short:()=>{S={v:'edit',mode:'hand',c:S.c,from:'old',tip:'改好克數，再從下面開始。水和冰塊會跟著重算。'};show();$('c-dose').focus()},
  'g-base-ok':()=>{const e=$('c-base');if(!e.value||!e.checkValidity()){e.focus();e.reportValidity();return}S.g={...S.g,base:+e.value};gearNext()},'g-base-no':()=>{S.g={...S.g,base:null};gearNext()},
  drained:()=>{const t=S.gap?0:sec();if(logs[S.id])put({...logs[S.id],secs:t});go(S.v,S.i+1)},
  goIce:()=>{S={v:'pick',mode:'ice'};show()},goIce2:()=>press.goIce(),goCold:()=>{S={v:'pick',mode:'cold'};show()},
  scan:()=>{S={v:'scan',mode:S.mode};show()},done:finishScan,gallery:()=>N&&N.pickImage(),
  snap:()=>{S={v:'snap',mode:S.mode,was:S};show()},shutter:shoot,usePhoto:()=>leaveSnap(cam.whole?cam.full:cam.photo),whole:()=>{cam.whole=!cam.whole;snap()},
  retake:()=>{openCam();show()},album:()=>{calm=Date.now()+1000;N&&N.snapPick(cam.n)},
  torch:()=>{const e=eye||cam;e.torch=!e.torch;N&&N.torch(e.torch);$('torch').setAttribute('aria-pressed',e.torch)},
  zoom:()=>{eye.zoom=eye.zoom>=3?1:eye.zoom+1;N&&N.zoom(eye.zoom);$('zoom').textContent=`放大 ${eye.zoom} 倍`},
  tab0:()=>slide(0),tab1:()=>slide(1),nophoto:()=>{S.c={...S.c,photo:''};show(false)},
  skin:()=>{skin=skin==='a'?'b':'a';wearSkin();keep();home()},
  export:()=>{keep();N&&N.exportLogs()},import:()=>N&&N.importLogs(),
  check:()=>{said='檢查中';home();N&&N.checkUpdate(true)},update:()=>{up={...up,st:'get',pct:0};drawUp();N&&N.update()},install:()=>N&&N.install(),
  alarm:()=>{const d=new Date(logs[S.id].out);if(!N||N.alarm(d.getHours(),d.getMinutes(),'冷泡咖啡好了，拿掉濾包')){S.rang=true;show()}else{const p=app.querySelector('.go-step p');p.textContent='這支手機沒辦法代設，請自己到時鐘設一個。'}},
  manual:()=>{S={v:'edit',mode:S.mode==='hand'?'ice':S.mode,c:bean({}),from:'hand',tip:''};show()},repick:()=>{S={v:'pick',mode:S.mode};show()},
  begin:()=>{if(S.v==='gear')return press['g-base-ok']();if(S.mode==='hand')return document.activeElement.blur();
    if(badField())return $('sum').scrollIntoView({block:'nearest'});
    S.c=bean(S.c);S.id='';half=null;go(S.mode,0)},
  next:()=>{if(S.v==='cold'&&S.i===OUT&&logs[S.id])put({...logs[S.id],status:'done'});
    const L=flow[S.v](S.c,recipe(S.c)),re=S.again&&L[S.i].k==='boil';go(S.v,re?L.findIndex(s=>s.k==='wait'):S.i+1,{jump:S.jump})}, // 重新煮水後直接回到放涼，不用再沖一次濾紙
  back:()=>{if(S.v==='snap')return leaveSnap();if(S.v==='gear')return gearBack();if(S.v==='pick'||S.v==='home'||S.v==='one')return goHome();if(S.v==='scan'||S.v==='edit'){S={v:'pick',mode:S.mode};return show()}if(S.jump)return goHome();
    if(S.t0&&at().k!=='drain')return go(S.v,S.i,{n:S.n,again:S.again});if(S.n)return go(S.v,S.i,{n:S.n-1}); // 計時中按上一步，先回到這一步按下前
    if(S.i)return go(S.v,S.i-1,{n:flow[S.v](S.c,recipe(S.c))[S.i-1].k==='pour'?2:0});S={v:'edit',mode:S.v,c:S.c,from:'old',tip:''};show()},
  home:goHome,quit:()=>{away();half=(S.v==='ice'||S.v==='hand')&&S.i&&S.i<lastOf(S.v,S.c)?{...S,at:Date.now()}:null;goHome()},
  resume:()=>{if(!halfway())return goHome();const {at,...x}=half;half=null;S=x;calm=Date.now()+400;show()},
  start:()=>{S.t0=Date.now();if(at().k==='pour'&&!S.n)S.b0=S.t0;calm=S.t0+400;step();keep()},
  skip:()=>{S.t0=Date.now()-1e3*at().t;calm=Date.now()+400;step();keep()},reboil:()=>go(S.v,flow[S.v](S.c,recipe(S.c)).findIndex(s=>s.k==='boil'),{again:true}),
  fridge:()=>{const p=plan(),n=Date.now();newLog('cold',{status:'brewing',out:p.k==='short'?n+8*H:p.out});go('cold',5)},
  redo:()=>{S.re={rate:'',why:''};show()},
  'as-album':()=>{look='album';keep();home()},'as-list':()=>{look='list';keep();home()},undo:()=>{put(gone);gone=null;home()}
};
const on={
  open:l=>{S={c:bean(l),id:l.id};go('cold',OUT,{jump:true})},
  toss:l=>{drop(l.id);home()},
  rate:l=>{S={c:bean(l),id:l.id};go(l.mode,lastOf(l.mode,l),{jump:true,...(l.rate?{re:{rate:'',why:''}}:{})})},
  again:l=>{if(isHand(l))return useBean(l);S={mode:l.mode};openEdit({...bean(l),ratio:l.baseRatio},'old')},
  use:l=>{if(isHand(l))return useBean(l);S={mode:S.mode==='cold'?'cold':'ice'};openEdit({...bean(l),ratio:l.baseRatio},'old')},
  photo:bigPhoto,
  cup:l=>{logTop=app.querySelector('.log').scrollTop;S={v:'one',id:l.id};show()},
  snap:l=>{S={v:'snap',mode:l.mode,id:l.id};show()},
  trim:trimOld,
  del:l=>{gone=l;drop(l.id);page=1;goHome()}
};
app.addEventListener('click',e=>{
  if(e.target.id==='aim'){N&&N.focus(e.clientX/innerWidth,e.clientY/innerHeight);const a=e.target;a.style.setProperty('--x',e.offsetX+'px');a.style.setProperty('--y',e.offsetY+'px');a.classList.remove('tap');void a.offsetWidth;a.classList.add('tap');return}
  const b=e.target.closest('button');if(!b||Date.now()<calm)return;wake();said='';
  if(b.dataset.n){S.c={...S.c,name:S.names[b.dataset.n],miss:S.c.miss.filter(x=>x!=='name')};$('c-name').value=S.c.name;return}
  if(b.dataset.a){const l=logs[b.dataset.id];if(l)on[b.dataset.a](l);return}
  const l=logs[S.id];
  if(b.id.startsWith('r-')){const a={rate:b.id.slice(2),why:''};if(S.re&&a.rate!=='good')S.re=a;else{delete S.re;put({...l,...a})}calm=Date.now()+350;show()}
  else if(b.id.startsWith('w-')){const a={...S.re,why:b.id.slice(2)};delete S.re;put({...l,...a});calm=Date.now()+350;show()}
  else if(press[b.id])press[b.id]();
  else if(b.id.startsWith('g-')){ // 器材的答案。換一種磨法或換一台，後面的就重來
    const [,k,v]=b.id.split('-'),m=Hand.MILLS[v];S.g=k==='how'?(S.g.how===v?S.g:{how:v,mill:'',base:null,into:S.g.into}):k==='mill'?(S.g.mill===v&&S.g.base!=null?S.g:{...S.g,mill:v,base:m?m.at:null}):{...S.g,[k]:v};gearNext();
  }
});
app.addEventListener('error',e=>{ // 照片檔不在了：換成畫的那杯，留下拍照的按鈕
  const t=e.target,l=logs[t.dataset.of],peek=t.closest('.peek'),re=app.querySelector('.one [data-a=snap]'),fig=t.closest('.shot');if(t.tagName!=='IMG')return;
  if(fig)fig.outerHTML=noShot();else if(l){(peek||t).outerHTML=face({...l,photo:''});if(re)re.textContent='拍照片'}else t.remove();
},true);
// 離開 App 再回來，手機會自己關掉補光
document.addEventListener('visibilitychange',()=>{if(document.hidden)away();const e=eye||cam,b=$('torch');if(!document.hidden&&e&&b){e.torch=false;b.setAttribute('aria-pressed',false)}});
app.addEventListener('submit',e=>{e.preventDefault();press.begin()});
let noteT;
app.addEventListener('input',e=>{
  const t=e.target,k=t.dataset.k;
  if(t.id==='drink'){if(/^\d\d:\d\d$/.test(t.value)){drinkAt=t.value;keep();$('plan').innerHTML=planHTML()}}
  else if(t.id==='note'){const id=S.id,v=t.value;logs[id]={...logs[id],note:v};keep();clearTimeout(noteT);noteT=setTimeout(()=>logs[id]&&put(logs[id]),700)}
  else if(k){
    S.c={...S.c,[k]:t.value,miss:S.c.miss.filter(x=>x!==k)};const m=$('m-'+k);if(m)m.remove();
    if(k==='ratio')S.c.baseRatio=t.value;
    if(k==='roast'&&$('c-temp')&&(S.c.miss.includes('temp')||S.from==='hand')&&!S.hot){S.c.temp=tempOf(t.value);$('c-temp').value=S.c.temp}
    if(k==='temp')S.hot=true;
    if($('sum'))$('sum').innerHTML=sumHTML();else if($('s-ice')){$('s-ice').innerHTML=halfHTML(true);$('s-hot').innerHTML=halfHTML(false)}
  }
});
let last=-1,ticks=0;wake();
setInterval(()=>{
  if(S.v==='home'){if(++ticks%150===0){const p=$('plan');if(p&&!p.contains(document.activeElement))p.innerHTML=planHTML()}return}
  if(!S.t0)return;
  const s=flow[S.v](S.c,recipe(S.c),S.n)[S.i],f=phase(s);
  if(s.k==='pour'&&f==='end'){ // 倒完一次就停下來，等人按下一次
    if(S.n<2){beep(2);go(S.v,S.i,{n:S.n+1})}else{beep(3);newLog(S.v,{status:'done'});
      // 手沖接著算總時間：以第三次該開始的秒數為準，晚按的部分不算；晚太多那杯就不採用
      const r=recipe(S.c);go(S.v,S.i+1,S.v==='hand'?{t0:S.t0-r.third*1e3,gap:!S.b0||S.t0-S.b0>(r.third+60)*1e3||sec()>s.t+20}:{})}
  }else if(f!==shown){if(shown==='run')beep(3);step()}
  else if(f==='run'&&sec()!==last){last=sec();$('clock').textContent=mmss(s.up?last:s.t-last);$('run').style.setProperty('--p',left01(s))}
},200);

/* ---------- 手機送來的事件（Bridge 呼叫） ---------- */
window.fromNative=(type,x)=>{
  if(type==='lines')sawLines(x);
  else if(type==='image'){if(S.v==='scan'){const L=x||[];eye.t=Scan.tracker(S.mode==='hand');eye.t.add(L);eye.t.add(L);finishScan()}}
  else if(type==='shot')sawShot(x);
  else if(type==='scanError'){if(S.v!=='scan'&&S.v!=='pick')return;S={v:'pick',mode:S.mode||'ice',err:x};show()}
  else if(type==='insets'){const s=document.documentElement.style;s.setProperty('--st',x.t+'px');s.setProperty('--sb',x.b+'px');if(!up.seen)lookUp()}
  else if(type==='release')sawRelease(x);
  else if(type==='update'){up={...up,...x};drawUp();if(x.st==='ready'&&S.v==='home'&&!document.hidden)press.install()} // 正在沖就不打斷，回首頁再裝
  else if(type==='said'){said=x;if(S.v==='home')home()}
  else if(type==='import'){try{const n=Object.keys(logs).length;restore(x,true);wearSkin();keep();said=`匯入完成，多了 ${Object.keys(logs).length-n} 筆紀錄。原本就有的沒有動。`}catch(e){said='這個檔案不是咖啡紀錄的備份。'}if(S.v==='home')home()}
};
// 返回鍵：回 false 代表已經在首頁，讓系統關閉 App
window.onBack=()=>{const d=document.querySelector('dialog');if(d){d.remove();return true}if(S.v==='home'){if(!page)return false;slide(0);return true}press.back();return true};

/* ---------- 啟動：20 分鐘內被系統關掉就接著做 ---------- */
{
  let m={};try{m=restore(N?N.load():localStorage.getItem('drip-guide'))}catch(e){}
  let d=m.state||{};if(d.v==='snap')d=d.was||{v:'one',id:d.id}; // 拍照拍到一半：回確認頁或那一杯，照片沒換
  if(d.v==='one'&&logs[d.id]){page=1;if(Date.now()-m.savedAt<20*6e4)S={v:'one',id:d.id}}
  const mode=pickOf(d.mode,['ice','cold','hand']);
  if(mode&&Date.now()-m.savedAt<20*6e4){
    if(d.v==='pick'||d.v==='scan'||d.v==='gear')S={v:'pick',mode};
    else if(d.v==='edit'&&d.c&&(mode!=='hand'||gear.how&&gear.into))S={v:'edit',mode,c:bean(d.c),from:pickOf(d.from,['photo','old','hand'],'hand'),tip:String(d.tip||''),names:Array.isArray(d.names)?d.names.map(String):[]};
    else if(flow[d.v]&&d.c&&isHand(d.c)===(d.v==='hand')&&Number.isInteger(d.i)&&d.i>=0&&d.i<=lastOf(d.v,bean(d.c))&&(!(d.v==='cold'?d.i>4:['drain','drink','taste'].includes(flow[d.v](bean(d.c),recipe(bean(d.c)))[d.i].k))||logs[d.id]))
      S={b0:num(d.b0,0,9e15,0),gap:!!d.gap,again:!!d.again,v:d.v,mode:d.v,i:d.i,c:bean(d.c),id:logs[d.id]?d.id:'',t0:num(d.t0,0,9e15,0),n:Math.floor(num(d.n,0,2,0)),jump:!!d.jump,rang:!!d.rang,...(d.re?{re:{rate:pickOf(d.re.rate,['good','ok','bad'],''),why:''}}:{})};
  }
  if(N&&Object.keys(logs).length)N.keepPhotos(JSON.stringify([...Object.values(logs),S.c||{}].map(l=>l.photo).filter(Boolean))); // 清掉沒用到的照片
  away();wearSkin();show(false);
}

})();
