plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// 簽章資料只從環境變數讀，不進版本庫。沒有設定時 release 不簽章。
val keyFile: String? = System.getenv("DRIP_KEYSTORE")

android {
    namespace = "app.dripguide"
    compileSdk = 35
    defaultConfig {
        applicationId = "app.dripguide"
        minSdk = 26
        targetSdk = 35
        versionCode = 11
        versionName = "1.10"
        ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a") }
    }
    signingConfigs {
        if (keyFile != null) create("own") {
            storeFile = file(keyFile)
            storePassword = System.getenv("DRIP_KEYSTORE_PASSWORD")
            keyAlias = "drip"
            keyPassword = System.getenv("DRIP_KEYSTORE_PASSWORD")
        }
    }
    buildTypes { release { signingConfig = signingConfigs.findByName("own") } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    val camerax = "1.4.2"
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.webkit:webkit:1.13.0")
    implementation("androidx.exifinterface:exifinterface:1.3.7")
    implementation("androidx.camera:camera-camera2:$camerax")
    implementation("androidx.camera:camera-lifecycle:$camerax")
    implementation("androidx.camera:camera-view:$camerax")
    implementation("com.google.mlkit:text-recognition-chinese:16.0.1") // 模型包在 App 裡，不必連網
    testImplementation("junit:junit:4.13.2")
}
