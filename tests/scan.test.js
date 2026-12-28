const {test}=require('node:test'),eq=require('node:assert').deepStrictEqual,{Scan}=require('../app/src/main/assets/scan.js');
const T=(name,text,want)=>test(name,()=>{const p=Scan.parse(text);eq(Object.fromEntries(Object.keys(want).map(k=>[k,p[k]])),want)});
T('一般包裝','衣索比亞 耶加雪菲\n淺中焙\n內容量 10g\n粉水比 1:15\n水溫 90-92°C',{dose:10,ratio:15,temp:91,roast:'淺中焙'});
T('全形與公克','１２公克±５％\n粉水比１：１６\n９２℃',{dose:12,ratio:16,temp:92});
T('由水量推粉水比','10g/包 x 10包\n注水 150ml',{dose:10,ratio:15});
T('水量用 g','每包11g 熱水 165g',{dose:11,ratio:15});
T('時間不是粉水比','悶蒸 30 秒，總時間 1:45',{ratio:null});
T('營養標示不是克數','每100公克 熱量 5大卡',{dose:null});
T('焙度刻度不猜','淺焙 中焙 深焙',{roast:null});
T('中深焙','中深焙',{roast:'中深焙'});T('中焙','中度烘焙',{roast:'中焙'});T('淺焙','淺烘焙',{roast:'淺焙'});T('深焙','深焙',{roast:'深焙'});
T('英文','LIGHT ROAST 10 g Ratio 1:15.5 93°C',{dose:10,ratio:15.5,temp:93,roast:'淺焙'});
T('medium light','Medium-Light Roast',{roast:'淺中焙'});
T('度數','水溫88~92度',{temp:90});
test('要看到兩次才鎖定，偶爾讀錯不影響',()=>{const k=Scan.tracker();k.add([{t:'10g',h:9},{t:'果丁丁',h:40}]);eq(k.get().dose,null);k.add([{t:'10g',h:9},{t:'果丁丁',h:40}]);k.add([{t:'16g',h:9}]);eq(k.get().dose,10);eq(k.names(),['果丁丁'])});

// 咖啡豆的袋子：整包重量不是一杯的克數，時間表不是粉水比
const B=(name,text,want)=>test('豆袋：'+name,()=>{const p=Scan.parse(text,true);eq(Object.fromEntries(Object.keys(want).map(k=>[k,p[k]])),want)});
B('半磅日曬','衣索比亞 耶加雪菲 日曬\n烘焙度：中淺\n海拔 1800-2000m\n淨重 227g\n烘焙日期 2026/12/10\nNT$ 450',{dose:null,ratio:null,temp:null,roast:'淺中焙',roasted:'2026-12-10'});
B('水洗不是水量','哥倫比亞 薇拉 水洗 227g\n中焙\n建議粉量 15g 水溫 90°C',{dose:15,ratio:null,temp:90,roast:'中焙',kind:'bean'});
B('分段時間表','肯亞 AA\n淺焙 200g\n咖啡粉 15g 水量 240g\n0:00 悶蒸 30g\n0:30 注水至 120g\n1:15 注水至 240g\n2:15 完成',{dose:15,ratio:16});
B('烘豆溫度','台灣 古坑\n入豆溫 180度 一爆 195度 下豆溫 98度\n淺中焙 227g',{temp:null,roast:'淺中焙'});
B('試飲包和民國日期','試飲包 咖啡豆 20g\n印尼 曼特寧 深焙\n烘焙日 115.12.20',{dose:null,roasted:'2026-12-20',roast:'深焙'});
B('營養標示','阿里山 蜜處理 中焙\n重量 半磅(227公克)\n每份 10公克 本包裝含22份',{dose:null,roast:'中焙'});
B('分不出月日就不猜','Whole Bean 8oz / 227g\nRoasted on 12.10.2026\nBrew 1:16 93C',{roasted:null,ratio:16,temp:93,kind:'bean'});
B('盒裝濾掛認得出來','濾掛咖啡 10入\n10g x 10包 淨重100g\n中焙 熱水 150ml',{kind:'drip'});
test('豆袋名稱切掉重量，不收價格和海拔',()=>{const k=Scan.tracker(true),L='巴西 喜拉朵 一磅 454g\n深焙\n海拔 1200m\nNT$800'.split('\n').map(t=>({t,h:20}));k.add(L);k.add(L);eq(k.names(),['巴西 喜拉朵'])});
