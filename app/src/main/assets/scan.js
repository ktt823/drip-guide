// 從包裝文字找出沖煮資訊。純函式，不依賴瀏覽器，tests/scan.test.js 直接測。
(function(root){
const ROASTS=[['淺中焙',/(淺中|中淺|浅中|中浅)度?(烘焙|焙)|medium[\s-]*light|light[\s-]*medium/i],['中深焙',/中深度?(烘焙|焙)|medium[\s-]*dark/i],
  ['淺焙',/(?<![中])[淺浅輕]度?(烘焙|焙)|(?<!medium[\s-]*)light[\s-]*roast/i],['深焙',/(?<![中])[深重]度?(烘焙|焙)|(?<!medium[\s-]*)dark[\s-]*roast/i],['中焙',/(?<![淺浅深])中度?(烘焙|焙)|medium[\s-]*roast/i]];
const N='(\\d+(?:\\.\\d+)?)(?:\\s*[-~–—至到]\\s*(\\d+(?:\\.\\d+)?))?';
const norm=t=>String(t).normalize('NFKC').replace(/[∶﹕]/g,':').replace(/[〜∼]/g,'~').replace(/[oO](?=\d*\s*(?:g|ml|cc|克|°))/g,'0');
const mid=m=>{const a=+m[1],b=m[2]?+m[2]:a;return Math.round((a+b)/2*10)/10};
function first(t,re,a,b){for(const m of t.matchAll(re)){const v=mid(m);if(v>=a&&v<=b)return v}return null}
const KIND=t=>/每包|濾掛|掛耳|耳掛|drip\s*(bag|coffee)|\d\s*(?:g|克|公克)?\s*[x×*]\s*\d+|\d\s*入/i.test(t)?'drip':/咖啡豆|原豆|whole\s*bean|[半一]磅|1\/[24]\s*磅|\d\s*(?:oz|lb|磅)|(?<!\d)[1-9]\d\d\s*(?:g(?![a-z])|克|公克)(?!水)/i.test(t.replace(/水(?!洗)[^\d\n]{0,6}\d+/g,' '))?'bean':'';
const DAY=/(?:烘焙日?期?|roast(?:ed)?(?:\s*(?:on|date))?)[^\d\n]{0,6}(\d{2,4})[.\/年-]\s*(\d{1,2})[.\/月-]\s*(\d{1,4})/i;
function born(t){const m=t.match(DAY);if(!m)return null;let [y,a,b]=m.slice(1).map(Number);
  if(m[3].length===4)return a>12&&y<=12?iso(b,y,a):y>12?iso(b,a,y):null; // 12.10.2026 分不出月日，不猜
  return iso(y<100?y+2000:y<1000?y+1911:y,a,b)}
const iso=(y,m,d)=>m>=1&&m<=12&&d>=1&&d<=31&&y>=2020&&y<2100?`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`:null;
function parse(text,beans=false){
  let t=norm(text);const r={dose:null,ratio:null,temp:null,roast:null,water:null,roasted:born(t),kind:KIND(t)};
  if(/(?<!\d)(?:0|[2-9]):[0-5]\d(?!\d)/.test(t))t=t.replace(/^.*(?<!\d)1:[0-5]\d(?!\d).*$/gm,l=>/比|ratio/i.test(l)?l:l.replace(/1:[0-5]\d/,' ')); // 有時間表，1:15 是一分十五秒
  t=t.replace(/^.*(?:豆溫|一爆|二爆).*$/gm,l=>l.replace(/\d+\s*(?:°|℃|度)/g,' '));
  const all=t;if(beans)t=t.split('\n').filter(l=>!/每份|本包裝|熱量|淨重|內容量|net/i.test(l)).map(l=>/粉|每杯|建議|dose|brew/i.test(l)?l:l.replace(/\d+(?:\.\d+)?\s*(?:g(?![a-z])|克|公克)/gi,x=>/水(?!洗)/.test(l)?x:' ')).join('\n'); // 豆袋上的重量是整包，不是一杯
  r.dose=first(t,new RegExp('(?<![\\d.:每])'+N+'\\s*(?:g(?![a-z])|克|公克)(?!(?:的|熱|冷)?水)','gi'),6,25);
  r.ratio=first(t,new RegExp('(?<!\\d)1\\s*[:比]\\s*'+N+'(?![\\d:])','g'),10,20);
  const c=first(t,new RegExp('(?<!\\d)'+N+'\\s*(?:°\\s*C?|℃|度(?!焙|烘)|C\\b)','gi'),78,100);r.temp=c&&Math.min(96,Math.max(80,Math.round(c)));
  r.water=first(t,new RegExp('(?<!\\d)'+N+'\\s*(?:ml|cc|毫升)','gi'),100,400)
    ??first(t,new RegExp('水(?!洗)[^\\d\\n]{0,6}'+N+'\\s*(?:g|克|公克)','gi'),100,400);
  if(!r.ratio&&r.dose&&r.water){const q=Math.round(r.water/r.dose*10)/10;if(q>=10&&q<=20)r.ratio=q}
  const hit=ROASTS.filter(x=>x[1].test(all.replace(/(?:烘焙|焙)度\s*:?\s*(中淺|淺中|中深|極淺|淺|中|深)(?![\u4e00-\u9fff])/g,'$1焙')));if(hit.length===1)r.roast=hit[0][0]; // 印了整排焙度刻度就不猜
  return r;
}
const DULL=/^[\d\s.,:%\/~x×°+-]+$|\d\s*(g|ml|cc|克|公克|毫升|°|℃|度)|1\s*[:比]\s*\d|有效|保存|日期|製造|成分|營養|熱量|地址|電話|客服|http|www|\.com|條碼|步驟|沖煮|沖泡|注水|悶蒸|撕開|掛耳|濾掛|drip\s*bag|net\s*w|roast|烘焙|焙$/i;
// 連續多張畫面投票：同一個值看到兩次才算數
const TOO=/海拔|標高|altitude|masl|\d\s*m\b|公尺|NT\s*\$|\$\s*\d|\d\s*元|杯測|agtron|焙度|豆溫|^\d:\d\d|重量|淨重|內容量|whole\s*bean|咖啡豆$|^[半一]磅$/i,cut=s=>s.replace(/\s*(?:[半一]磅|\d+(?:\.\d+)?\s*(?:oz|lb|磅)|(?<!\d)[1-9]\d\d\s*(?:g|克|公克)).*$/i,'').trim();
function tracker(beans=false){
  const votes={dose:{},ratio:{},temp:{},roast:{},roasted:{}},names={};let all='';
  return{
    add(lines){
      const text=lines.map(l=>l.t).join('\n');all=(all+'\n'+text).slice(-6000);const p=parse(text,beans);
      for(const k in votes)if(p[k]!=null)votes[k][p[k]]=(votes[k][p[k]]||0)+1;
      for(const l of lines){let s=norm(l.t).trim();if(beans){if(TOO.test(s))continue;s=cut(s)}if(s.length<2||s.length>30||DULL.test(s))continue;const n=names[s]||(names[s]={n:0,h:0});n.n++;n.h=Math.max(n.h,l.h||0)}
    },
    get(){const o={};for(const k in votes){const e=Object.entries(votes[k]).sort((a,b)=>b[1]-a[1])[0];o[k]=e&&e[1]>=2?(k==='roast'||k==='roasted'?e[0]:+e[0]):null}return o},
    names(){return Object.entries(names).filter(e=>e[1].n>=2).sort((a,b)=>b[1].h*Math.min(b[1].n,6)-a[1].h*Math.min(a[1].n,6)).slice(0,6).map(e=>e[0])},
    text:()=>all
  };
}
root.Scan={parse,tracker,norm};
})(typeof module!=='undefined'?module.exports:window);
