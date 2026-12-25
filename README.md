# 濾掛引導

掃描濾掛咖啡包裝，算出水量和冰塊，再一步一步帶你做冰手沖或隔夜冷泡；喝完記下好不好喝，下次自動調整。

- 介面在 `app/src/main/assets/`（一般網頁），兩種外觀 A、B 都在 `style.css`，App 首頁最下方可以切換。
- 手機功能在 `app/src/main/java/app/dripguide/`：`Scanner.kt` 是鏡頭和讀字，`MainActivity.kt` 是鬧鐘、存檔和備份。
- 讀字用 ML Kit 中文模型，在手機上執行，不需要 API 金鑰。
- 掃描時會自動留下讀到最多字的那一格當包裝照片；確認頁和每筆紀錄都可以另外拍包裝正面換掉它。
- 照片會自動轉正、裁掉背景，只留包裝（`Trim.kt`，在手機上算）。裁不準可以換回原圖，以前的照片在那一杯裡按「裁掉背景」。
- 喝過的咖啡可以用相簿或列表看，點進去是那一杯的照片、參數和評價。
- 紀錄和照片存在手機裡，可以匯出、匯入備份（一個 zip）。

## 測試

```bash
node --test tests/*.test.js
```

```bash
node tests/flow.js
```

```bash
./gradlew testReleaseUnitTest
```

第二個需要 Playwright，會模擬手機功能跑完整個流程。第三個測試裁照片。

## 打包

```bash
./gradlew assembleDebug
```

推上 GitHub 會自動打包。在存放庫的 Settings、Secrets and variables、Actions 設好 `DRIP_KEYSTORE_BASE64` 和 `DRIP_KEYSTORE_PASSWORD`，出來的就是簽好章、可以直接安裝的 APK。

設好密鑰後，只要改 `app/build.gradle.kts` 的 `versionCode`、`versionName` 和 `NEWS.md`（這版改了什麼，一句話），推上 main 就會發布新版本。App 每次打開會檢查，有新版本就在首頁通知。存放庫要是公開的，App 才看得到。

在自己電腦打包時，正式版簽章用環境變數 `DRIP_KEYSTORE`（金鑰檔路徑）和 `DRIP_KEYSTORE_PASSWORD`。金鑰不進版本庫，遺失就不能更新已安裝的 App。

標題字型是 Noto Sans TC 的子集，授權見 `licenses/`。
