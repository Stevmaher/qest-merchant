import {existsSync} from 'node:fs';
import {readFile,writeFile,copyFile,readdir,rm,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
// Native sources are generated from the pinned Capacitor Android template.
// Run after npm ci; does not create accounts, sign an APK, or change Supabase.
if(!existsSync('android')){const r=spawnSync('npx',['cap','add','android'],{stdio:'inherit'});if(r.status)process.exit(r.status);}
const root='android/app/src/main/res';
async function walk(path){for(const e of await readdir(path,{withFileTypes:true})){const p=path+'/'+e.name;if(e.isDirectory())await walk(p);else if(e.name.endsWith('.png')&&(e.name.startsWith('ic_launcher')))await copyFile('public/brand/waad-512.png',p);}}
await walk(root);
for(const name of ['ic_launcher','ic_launcher_round'])await writeFile(`${root}/mipmap-anydpi-v26/${name}.xml`,'<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/ic_launcher_background"/><foreground android:drawable="@mipmap/ic_launcher_foreground"/></adaptive-icon>\n');
await writeFile(`${root}/values/ic_launcher_background.xml`,'<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="ic_launcher_background">#103D32</color></resources>\n');
// Never use an unbounded square PNG as a full-screen launch background.
// Remove density/orientation bitmap overrides so all screens use the same drawable.
for(const dir of await readdir(root,{withFileTypes:true})){if(!dir.isDirectory()||!dir.name.startsWith('drawable'))continue;await rm(`${root}/${dir.name}/splash.png`,{force:true});}
await writeFile(`${root}/drawable/waad_launch_icon.xml`, `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="120dp" android:height="120dp" android:viewportWidth="240" android:viewportHeight="240">
<path android:fillColor="#103D32" android:pathData="M0,0h240v240h-240z"/>
<path android:pathData="M42,55v97c0,36 34,57 65,38l91,-56V37l-91,56c-31,19 -65,-2 -65,-38Z" android:fillColor="#00000000" android:strokeColor="#F6F3EB" android:strokeWidth="16" android:strokeLineJoin="round"/>
<path android:pathData="M107,93l91,-56v38l-61,38c-30,19 -61,0 -61,-34" android:fillColor="#00000000" android:strokeColor="#B6CCBB" android:strokeWidth="16" android:strokeLineJoin="round"/>
</vector>
`);
await writeFile(`${root}/drawable/splash.xml`, `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
<item android:drawable="@color/waad_launch_background"/>
<item android:width="120dp" android:height="120dp" android:gravity="center" android:drawable="@drawable/waad_launch_icon"/>
</layer-list>
`);
await writeFile(`${root}/values/waad_launch.xml`, `<?xml version="1.0" encoding="utf-8"?>
<resources><color name="waad_launch_background">#F4F5EE</color></resources>
`);
const stylesPath=`${root}/values/styles.xml`;let styles=await readFile(stylesPath,'utf8');
styles=styles.replace(/<style name="AppTheme.NoActionBarLaunch"[^>]*>[\s\S]*?<\/style>/, `<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
<item name="windowSplashScreenBackground">@color/waad_launch_background</item>
<item name="windowSplashScreenAnimatedIcon">@drawable/waad_launch_icon</item>
<item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
<item name="android:windowBackground">@drawable/splash</item>
</style>`);await writeFile(stylesPath,styles);
const javaRoot='android/app/src/main/java/app/waad/ledger';await mkdir(javaRoot,{recursive:true});
await copyFile('android-native/WaadPrinterPlugin.java',javaRoot+'/WaadPrinterPlugin.java');
await writeFile(javaRoot+'/MainActivity.java',`package app.waad.ledger;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
public class MainActivity extends BridgeActivity {
@Override public void onCreate(Bundle state){registerPlugin(WaadPrinterPlugin.class);super.onCreate(state);}
}
`);
const manifestPath='android/app/src/main/AndroidManifest.xml';let manifest=await readFile(manifestPath,'utf8');if(!manifest.includes('android.permission.BLUETOOTH_CONNECT'))manifest=manifest.replace('</manifest>',`<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30"/>
<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30"/>
<uses-permission android:name="android.permission.BLUETOOTH_CONNECT"/>
</manifest>`);if(!manifest.includes('app.waad.ledger'))manifest=manifest.replace('</activity>',`<intent-filter>
<action android:name="android.intent.action.VIEW"/><category android:name="android.intent.category.DEFAULT"/><category android:name="android.intent.category.BROWSABLE"/>
<data android:scheme="app.waad.ledger" android:host="auth" android:path="/callback"/>
</intent-filter></activity>`);
manifest=manifest.replace('android:allowBackup="true"','android:allowBackup="false"');
await writeFile(manifestPath,manifest);
const path='android/app/build.gradle';let s=await readFile(path,'utf8');s=s.replace(/versionCode \d+/,'versionCode 41').replace(/versionName "[^"]+"/,'versionName "2.0.1"');await writeFile(path,s);
console.log('Waad Android project ready. Requires JDK 21 and Android SDK 36. Run npm run android:sync next.');
