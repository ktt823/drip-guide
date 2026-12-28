const {test}=require('node:test'),A=require('node:assert'),eq=A.deepStrictEqual,{Hand:H}=require('../app/src/main/assets/hand.js');
const cup=x=>{const c={roast:'中焙',dose:15,iced:false,how:'hand',mill:'c2',base:21,secs:0,rate:'',why:'',...x},s=H.spec(c);return{...c,temp:x.temp??s.temp,ratio:x.ratio??s.ratio,fine:x.fine??s.fine}};
test('15g 熱的和冰的',()=>{const h=H.recipe(cup({})),i=H.recipe(cup({iced:true}));
  eq([h.pour.map(p=>p.g),h.ice,h.target,h.kettle],[[45,145,240],0,165,450]);eq([i.pour.map(p=>p.g),i.ice,i.target,i.kettle],[[45,90,135],90,150,350])});
test('各種克數、焙度、比例都倒得出來',()=>{for(const iced of[true,false])for(const roast of Object.keys(H.ROAST))for(let dose=5;dose<=30;dose+=.5)for(let k=0;k<4;k++){
  const c=cup({iced,roast,dose}),r=H.recipe({...c,ratio:c.ratio-k}),g=r.pour.map(p=>p.g),m=JSON.stringify([iced,roast,dose,k,r]);
  A(g[0]>0&&g[0]<g[1]&&g[1]<g[2]&&g[2]===r.hot,m);A(r.pour.every(p=>p.t>=10&&p.t<=80),m);A(r.kettle>=r.hot+200,m);A(r.wait>=30&&r.wait<=300,m);
  if(dose>=10)A(r.third+r.pour[2].t<r.target,'倒完才滴完 '+m);A(r.hot+r.ice===r.water,m)}});
test('刻度怎麼念',()=>{const s=(mill,v)=>H.say({how:H.MILLS[mill].how,mill,base:H.MILLS[mill].at},v);eq([s('c2',21),s('q2',21),s('jmax',270),s('m47',175),s('kultra',8.2),s('encore',13)],['21 格','2 圈又 1 個數字','3 圈','3 圈又 25 線','8.2','13'])});
test('細就是數字小，刀片相反',()=>{eq(H.grindOf(cup({}),1),20);eq(H.grindOf(cup({how:'elec',mill:'encore',base:15}),-1),17);eq(H.grindOf({how:'blade'},1),18);eq(H.grindOf({how:'hand',mill:'',base:null},1),null)});
const go=(x,...o)=>{const n=H.tune(cup(x),o.length?o:undefined);return[n.by,n.fine,n.temp,n.ratio]};
test('依味道和時間，一次只動一樣',()=>{
  eq(go({rate:'good'}),['',0,91,16]);
  eq(go({rate:'ok',why:'weak',secs:165}),['ratio',0,91,15]);eq(go({rate:'ok',why:'weak',secs:125}),['grind',1,91,16]);eq(go({rate:'ok',why:'weak',secs:90}),['grind',2,91,16]);
  eq(go({rate:'bad',why:'bitter',secs:165}),['grind',-1,91,16]);eq(go({rate:'bad',why:'bitter',secs:120}),['temp',0,89,16]);
  eq(go({rate:'bad',why:'sour'}),['grind',1,91,16]);eq(go({rate:'bad',why:'sour',secs:230}),['temp',0,93,16]);
  eq(go({rate:'ok',why:'none',secs:240}),['grind',-2,91,16]);eq(go({rate:'ok',why:'none',secs:165}),['',0,91,16]);
  eq(go({how:'pre',rate:'bad',why:'bitter'}),['temp',0,89,16])});
test('好喝過的，先照舊再一次才改',()=>{const g=cup({rate:'good'}),b=cup({rate:'bad',why:'bitter'});eq(H.tune(b,[g,b]).by,'again');eq(H.tune(b,[g,b,b]).by,'grind')});
test('怎麼評都不會回到試過不行的做法，也不會超過範圍',()=>{let seed=7;const rnd=n=>(seed=seed*48271%2147483647)%n;
  for(const how of['hand','blade','pre'])for(let k=0;k<400;k++){let c=cup({how,roast:Object.keys(H.ROAST)[rnd(5)],iced:!!rnd(2)});c.fine=H.fit(c,c.fine);const past=[],seen=new Set();let moves=0;
    for(let i=0;i<40;i++){const target=H.recipe(c).target,l={...c,rate:'bad',why:['bitter','weak','sour','none'][rnd(4)],secs:[0,target,target-45,target-80,target+45,target+80][rnd(6)]};past.push(l);const n=H.tune(l,past),key=x=>[x.temp,x.ratio,x.fine].join();
      const ch=(n.temp!==l.temp)+(n.ratio!==l.ratio)+(n.fine!==l.fine);A(ch<=1);if(ch){seen.add(key(l));A(!seen.has(key(n)),'又回到 '+key(n));moves++}
      const m=H.mill(l);A(n.fine>=m.lo&&n.fine<=m.hi&&n.temp>=80&&n.temp<=96&&n.ratio>=10);c={...c,temp:n.temp,ratio:n.ratio,fine:n.fine}}A(moves<40)}});
