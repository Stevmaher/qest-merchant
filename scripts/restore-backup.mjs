import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {restoreBackup} from './backup-core.mjs';
const [path,target,confirmation]=process.argv.slice(2);
if(!path||!target||confirmation!=='--confirm-empty-recovery-project'||!process.env.DATABASE_URL){console.error('Set DATABASE_URL securely, then: node scripts/restore-backup.mjs /path/backup.json MERCHANT_UUID --confirm-empty-recovery-project');process.exit(1);}
const client=new pg.Client({connectionString:process.env.DATABASE_URL});
try{const backup=JSON.parse(await readFile(path,'utf8'));await client.connect();const result=await restoreBackup(client,backup,target);console.log('Recovery transaction committed. Compare these counts and balance with the source:',result);}catch(e){console.error('Recovery failed. No recovery changes committed:',e.message);process.exitCode=1;}finally{await client.end().catch(()=>{});}
