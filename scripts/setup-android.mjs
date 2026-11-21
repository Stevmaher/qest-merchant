import {existsSync} from 'node:fs';
import {readFile,writeFile,copyFile,readdir,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
// Native sources are generated from the pinned Capacitor Android template.
// Run after npm ci; does not create accounts, sign an APK, or change Supabase.
if(!existsSync('android')){const r=spawnSync('npx',['cap','add','android'],{stdio:'inherit'});if(r.status)process.exit(r.status);}
const root='android/app/src/main/res';
async function walk(path){for(const e of await readdir(path,{withFileTypes:true})){const p=path+'/'+e.name;if(e.isDirectory())await walk(p);else if(e.name.endsWith('.png')&&(e.name.startsWith('ic_launcher')||e.name==='splash.png'))await copyFile('public/brand/waad-512.png',p);}}
await walk(root);
for(const name of ['ic_launcher','ic_launcher_round'])await writeFile(`${root}/mipmap-anydpi-v26/${name}.xml`,'<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/ic_launcher_background"/><foreground android:drawable="@mipmap/ic_launcher_foreground"/></adaptive-icon>\n');
await writeFile(`${root}/values/ic_launcher_background.xml`,'<?xml version="1.0" encoding="utf-8"?>\n<resources><color name="ic_launcher_background">#103D32</color></resources>\n');
const path='android/app/build.gradle';let s=await readFile(path,'utf8');s=s.replace(/versionCode \d+/,'versionCode 12').replace(/versionName "[^"]+"/,'versionName "1.2.0"');await writeFile(path,s);
console.log('Waad Android project ready. Requires JDK 21 and Android SDK 36. Run npm run android:sync next.');
