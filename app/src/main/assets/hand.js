// 手沖的配方、磨豆機刻度、依評價調整下次。純函式，不碰畫面，tests/hand.test.js 直接測。
(function(root){
const r5=v=>Math.round(v/5)*5,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),r1=v=>Math.round(v*10)/10;
// 焙度：[熱的 1 比幾, 冰的 1 比幾, 水溫, 比平常磨細幾步]。冰的水少、流得快，再細一步
const ROAST={'淺焙':[16,15,95,1],'淺中焙':[16,15,93,0],'中焙':[16,15,91,0],'中深焙':[15,14,88,0],'深焙':[15,14,85,-1]};
// 這包豆子的起點。袋子上有寫水溫或比例（bagT、bagR）就照袋子
const spec=(c,iced=c.iced)=>{const [h,i,t,f]=ROAST[c.roast]||ROAST['中焙'];return{ratio:c.bagR?clamp(c.bagR-(iced?1:0),10,20):iced?i:h,temp:c.bagT||t,fine:f+(iced?1:0)}};

/* 磨豆機。at 是手沖常見的起點，step 是一步動多少，都是「數字小比較細」。
   zero：從最緊往回數；per：幾格是一圈。起點是各家說明書和玩家的常見值，第一次會讓人改成自己的 */
const MILLS={
  c2:{how:'hand',name:'Timemore C2',at:21,step:1,unit:'格',zero:1},
  c3:{how:'hand',name:'Timemore C3',at:15,step:1,unit:'格',zero:1},
  q2:{how:'hand',name:'1Zpresso Q2',at:21,step:1,unit:'個數字',zero:1,per:10},
  kultra:{how:'hand',name:'1Zpresso K-Ultra',at:8.5,step:.3,unit:''},
  epro:{how:'hand',name:'1Zpresso E-Pro',at:4,step:.3,unit:''},
  jmax:{how:'hand',name:'1Zpresso J-Max',at:270,step:10,unit:'小格',zero:1,per:90},
  xultra:{how:'hand',name:'1Zpresso X-Ultra',at:133,step:5,unit:'小格',zero:1,per:60},
  c40:{how:'hand',name:'Comandante C40',at:24,step:2,unit:'格',zero:1},
  m47:{how:'hand',name:'Kinu M47',at:175,step:5,unit:'線',zero:1,per:50},
  k6:{how:'hand',name:'KINGrinder K6',at:90,step:5,unit:'格',zero:1},
  hario:{how:'hand',name:'Hario Mini Slim',at:10,step:1,unit:'格',zero:1},
  f600:{how:'elec',name:'小飛馬 600N 平刀',at:3.5,step:.5,unit:''},
  f610:{how:'elec',name:'小飛馬 610N 鬼齒',at:4,step:.5,unit:''},
  r220:{how:'elec',name:'小富士 R-220 鬼齒',at:4,step:.5,unit:''},
  encore:{how:'elec',name:'Baratza Encore',at:15,step:2,unit:''}
};
// 這一杯用的磨豆機。刀片式沒有刻度，用轉的總秒數代替，秒數多比較細
function mill(c){
  if(c.how==='blade')return{how:'blade',name:'刀片磨豆機',step:3,unit:'秒',dir:1,base:15,lo:-2,hi:1};
  if(c.how==='pre')return{how:'pre',name:'店家磨好的粉',step:0,dir:-1,base:null,lo:0,hi:0};
  const m=MILLS[c.mill]||{how:c.how,name:c.how==='elec'?'電動磨豆機':'手搖磨豆機',step:c.how==='elec'?(c.base>12?2:.5):c.base>60?5:1,unit:c.how==='elec'?'':'格',zero:c.how!=='elec'};
  return{...m,dir:-1,lo:-4,hi:4,base:c.base??null};
}
const grindOf=(c,fine)=>{const m=mill(c);return m.base==null?null:Math.max(0,r1(m.base+m.dir*m.step*fine))};
const millKey=c=>[c.how,c.mill||'',c.base??''].join('|');
const fit=(c,fine)=>{const m=mill(c);return clamp(fine,m.lo,m.hi)};
// 刻度怎麼念：21 格、8.5、2 圈又 1 個數字
function say(c,v){
  const m=mill(c);if(v==null)return'';if(!m.per)return v+(m.unit?' '+m.unit:'');
  const t=Math.floor(v/m.per),x=r1(v-t*m.per);return(t?t+' 圈':'')+(x?(t?'又 ':'')+x+' '+m.unit:'');
}

/* 一杯的水量和時間 */
function recipe(c){
  const W=r5(c.dose*c.ratio),hot=c.iced?r5(W*.6):W,ice=W-hot,a=Math.min(r5(c.dose*3),r5(hot/2)),b=r5((a+hot)/2);
  const third=45+r5((b-a)/5+25),target=c.iced?120+2*c.dose:120+3*c.dose; // 第三次該從第幾秒開始倒、大約第幾秒滴完
  const kettle=Math.ceil((hot+200)/50)*50,per=9*(kettle-50)/250; // 沖濾紙用掉一些，剩下的水開蓋降一度要幾秒
  return{hot,ice,water:W,cubes:Math.max(2,Math.round(ice/18)),kettle,third,target:Math.round(target/5)*5,
    wait:clamp(Math.round(((100-c.temp)*per-30)/10)*10,30,300), // 沖濾紙、倒粉那段蓋著也會涼，先扣掉
    late:Math.max(80,Math.round(per*6/10)*10),
    pour:[{t:45,g:a,lv:.14},{t:third-45,g:b,lv:.42},{t:r5((hot-b)/5+10),g:hot,lv:.7}]};
}
// 滴完的時間跟預計差多少：-2 快很多、-1 快、0 正常、1 慢、2 慢很多，null 是沒量到
function pace(l){
  if(!l.secs)return null;const d=l.secs-recipe(l).target,k=Math.abs(d);return k<=30?0:Math.sign(d)*(k>60?2:1);
}
/* 下次怎麼調，一次只動一樣。past 是同一包、同一種喝法、同一台磨豆機評過分的，舊的在前，最後一杯就是 l。
   試過不行的那一邊會記住，不會來回跳。by：grind temp ratio 是動了哪樣，again 是先照舊再一次，end 是到底了，'' 是不用改 */
function tune(l,past=[l]){
  const base=spec(l),lim={loG:-99,hiG:99,loT:-99,hiT:999};let good=null,out;
  for(const x of past){
    const p=pace(x)??0,big=Math.abs(p)===2?2:1,n={temp:x.temp,ratio:x.ratio,fine:x.fine,by:''},key=[x.temp,x.ratio,x.fine].join();
    const G=d=>{if(d<0)lim.hiG=Math.min(lim.hiG,x.fine);else lim.loG=Math.max(lim.loG,x.fine);const m=mill(x);
      for(let k=big;k>0;k--){const v=x.fine+d*k;if(v>lim.loG&&v<lim.hiG&&v>=m.lo&&v<=m.hi&&grindOf(x,v)!==0){n.fine=v;n.by='grind';return true}}return false};
    const T=d=>{if(d<0)lim.hiT=Math.min(lim.hiT,x.temp);else lim.loT=Math.max(lim.loT,x.temp);
      for(let k=2;k>0;k--){const v=x.temp+d*k;if(v>lim.loT&&v<lim.hiT&&v>=Math.max(80,base.temp-6)&&v<=Math.min(96,base.temp+6)){n.temp=v;n.by='temp';return true}}return false};
    const Q=()=>{if(x.ratio-1<Math.max(10,base.ratio-3))return false;n.ratio=x.ratio-1;n.by='ratio';return true};
    if(x.rate==='good')good=key;
    else if(x.rate&&good===key){n.by='again';good=null} // 同樣做法上次好喝，可能只是這次手滑
    else if(x.rate){
      good=null;let ok=true;
      if(x.why==='bitter'){if(p<0){lim.hiG=Math.min(lim.hiG,x.fine);ok=T(-1)}else ok=G(-1)||T(-1)}
      else if(x.why==='sour'){if(p>0){lim.loG=Math.max(lim.loG,x.fine);ok=T(1)}else ok=G(1)||T(1)}
      else if(x.why==='weak')ok=(p<0&&G(1))||Q();
      else if(p)ok=G(p<0?1:-1);
      if(!ok)n.by='end';
    }
    out=n;
  }
  return{...out,grind:grindOf(l,out.fine)};
}
root.Hand={ROAST,MILLS,spec,mill,millKey,grindOf,fit,say,recipe,pace,tune};
})(typeof module!=='undefined'?module.exports:window);
