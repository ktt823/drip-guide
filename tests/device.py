"""在虛擬手機上實際操作 App：開啟、鏡頭、讀照片、引導、返回、被系統關掉後接續、設鬧鐘。
截圖會以 base64 印在紀錄裡（SHOT 名稱 內容）。"""
import base64, io, re, subprocess, sys, time
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from PIL import Image

APP = 'app.dripguide'
fails = []


def adb(*a, raw=False):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=120)
    return r.stdout if raw else r.stdout.decode(errors='replace').strip()


def sh(c):
    return adb('shell', c)


def nodes():
    sh('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml')
    try:
        root = ET.fromstring(adb('exec-out', 'cat', '/sdcard/u.xml', raw=True))
    except ET.ParseError:
        return []
    out = []
    for n in root.iter('node'):
        t = n.get('text') or n.get('content-desc') or ''
        x1, y1, x2, y2 = map(int, re.findall(r'-?\d+', n.get('bounds')))
        out.append((t, x1, y1, x2, y2, n.get('class'), n.get('resource-id')))
    return out


def text():
    return ' | '.join(n[0] for n in nodes() if n[0])


def wait(want, sec=30):
    end = time.time() + sec
    while time.time() < end:
        t = text()
        if re.search(want, t):
            return t
        time.sleep(1)
    return ''


def tap(want, sec=20):
    """找到按鈕就按；在畫面外就往下捲。"""
    end = time.time() + sec
    while time.time() < end:
        hit = [n for n in nodes() if re.search(want, n[0]) and n[4] > n[2]]
        ok = [n for n in hit if n[4] - n[2] > 40 and 100 < (n[2] + n[4]) // 2 < H - 130]
        if ok:
            n = ok[-1]
            sh(f'input tap {(n[1] + n[3]) // 2} {(n[2] + n[4]) // 2}')
            time.sleep(1.2)
            return True
        sh(f'input swipe {W // 2} {H * 3 // 4} {W // 2} {H * 2 // 5} 300')
        time.sleep(.7)
    print('  找不到按鈕', want, '畫面：', text()[:300])
    return False


def shot(name):
    im = Image.open(io.BytesIO(adb('exec-out', 'screencap', '-p', raw=True))).convert('RGB')
    im.thumbnail((540, 1200))
    b = io.BytesIO()
    im.save(b, 'JPEG', quality=70)
    print('SHOT', name, base64.b64encode(b.getvalue()).decode())


def check(name, ok, more=''):
    print('OK  ' if ok else 'FAIL', name, '' if ok else more[:400], flush=True)
    if not ok:
        fails.append(name)
        shot('fail%d' % len(fails))


pid = lambda: sh(f'pidof {APP}')
launch = lambda: sh(f'am start -W -n {APP}/.MainActivity')

adb('root'); time.sleep(3); adb('wait-for-device')
W, H = map(int, re.findall(r'(\d+)x(\d+)', sh('wm size'))[-1])
# 調到晚上 9 點左右的時區，冷泡流程才會出現「開始冷泡」
off = (21 - datetime.now(timezone.utc).hour + 12) % 24 - 12
sh('cmd time_zone_detector set_auto_detection_enabled false')
sh(f"cmd time_zone_detector suggest_manual_time_zone --zone_id Etc/GMT{'-' if off >= 0 else '+'}{abs(off)}")
print('手機時間', sh('date'))
adb('push', 'tests/pack.jpg', '/sdcard/Pictures/pack.jpg')
sh('content call --uri content://media --method scan_volume --arg external_primary')
print(adb('install', '-r', 'app/build/outputs/apk/release/app-release.apk'))
adb('logcat', '-c')

launch()
check('首頁打得開', bool(wait('現在就喝', 60)), text()); shot('home')

tap('^開始冰手沖$'); tap('^掃描包裝$')
if wait('While using the app|對著包裝', 15) and 'While using' in text():
    tap('While using the app')
check('鏡頭掃描畫面', bool(wait('對著包裝慢慢移動')), text())
time.sleep(8); check('掃描 8 秒後還在', bool(pid()) and '對著包裝' in text(), text()); shot('scan')
print('  使用中的相機：', re.findall(r'Client package: *(\S+)|PACKAGE (\S+)', sh('dumpsys media.camera'))[:2])

tap('^選照片$'); time.sleep(4); shot('picker')
pics = [n for n in nodes() if re.search('Photo taken|Media taken|照片', n[0]) and n[2] > 200]
if pics:
    n = pics[0]; sh(f'input tap {(n[1] + n[3]) // 2} {(n[2] + n[4]) // 2}')
t = wait('我讀到這些', 40)
check('照片讀得到字', bool(t), text()); print('  讀到：', t[:700]); shot('edit')
vals = [n[0] for n in nodes() if n[5].endswith('EditText')]
print('  欄位：', vals)
check('克數、粉水比、水溫都對', {'10', '15'} <= set(vals) and bool({'90', '91', '92'} & set(vals)), str(vals))

tap('參數對，開始做'); tap('^開始煮了$'); wait('冰塊好了'); shot('ice')
check('第二步是秤冰塊', '冰塊好了' in text(), text())
sh('input keyevent BACK'); check('返回鍵回上一步', bool(wait('先煮一壺水')), text())
tap('^開始煮了$'); wait('冰塊好了')
sh(f'am force-stop {APP}'); time.sleep(1); launch()
check('整個關掉再開，接著同一步', bool(wait('冰塊好了')), text())

r = sh("ps -A -o PID,NAME | grep -i sandboxed | awk '{print $1}'").split()
print('  網頁引擎行程', r)
before = pid(); sh('kill -9 ' + ' '.join(r)); time.sleep(3)
check('網頁引擎被關掉，App 不閃退並接著同一步', bool(r) and pid() == before and bool(wait('冰塊好了')), f'{before} {pid()} {text()}')

tap('^離開$'); wait('明早再喝')
tap('^(開始冷泡|現在就泡)$'); tap('沒有包裝，自己填'); tap('參數對，開始做')
for b in ('放進去了', '已經歸零', '倒好了', '搖好了', '放進冰箱了'):
    tap('^' + b + '$')
shot('night'); tap('^設 .* 的鬧鐘$')
check('鬧鐘設得成', bool(wait('鬧鐘設好了')), text())
print('  下一個鬧鐘：', re.findall(r'(?:Next wakeup|triggerTime|mNextAlarmClock).*', sh('dumpsys alarm | grep -i -A3 "next alarm clock"'))[:2], sh('settings get system next_alarm_formatted'))
if not pid() or APP not in sh('dumpsys activity activities | grep -i ResumedActivity'):
    launch()
tap('完成，回首頁'); check('首頁顯示正在冷泡', bool(wait('正在冰箱裡泡')), text()); shot('brewing')
sh('input keyevent BACK'); time.sleep(2)
check('首頁按返回會離開 App', APP not in sh('dumpsys activity activities | grep -i ResumedActivity'))

crash = [l for l in adb('logcat', '-d').splitlines() if re.search(r'FATAL EXCEPTION|ANR in app\.dripguide|Fatal signal.*dripguide', l)]
check('沒有當機紀錄', not crash, '\n'.join(crash))
print('失敗：' + '、'.join(fails) if fails else '全部通過')
sys.exit(bool(fails))
