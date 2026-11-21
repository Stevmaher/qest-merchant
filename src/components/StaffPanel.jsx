import {useEffect,useState} from 'react';
import {runOperation,errorMessage} from '../lib/api';
import {Alert,Button,Field} from './ui';
export function StaffInvitations({onJoined}){
 const [rows,setRows]=useState([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{let alive=true;runOperation('pending_staff_invitations',{}).then(r=>{if(alive)setRows(r||[]);}).catch(e=>{if(alive)setError(errorMessage(e));});return()=>{alive=false;};},[]);
 async function join(id){setBusy(true);try{await runOperation('accept_staff_invitation',{p_id:id});setRows([]);await onJoined();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
 if(!rows.length&&!error)return null;
 return <section className="panel no-print"><h2>دعوات العمل كمحصّل</h2><p>الانضمام يفتح بيانات تحصيل المحل. استخدم حساب موظف مستقل بدون بيانات محل خاصة بك.</p><Alert>{error}</Alert>{rows.map(r=><div key={r.id}><span>{r.shop_name}</span><Button disabled={busy} onClick={()=>join(r.id)}>قبول دعوة التحصيل</Button></div>)}</section>;
}
export default function StaffPanel(){
 const [rows,setRows]=useState({members:[],invitations:[]}),[email,setEmail]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const load=()=>runOperation('staff_list',{}).then(setRows);
 useEffect(()=>{load().catch(e=>setError(errorMessage(e)));},[]);
 async function act(fn){setBusy(true);setError('');setNotice('');try{await fn();await load();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
 async function invite(e){e.preventDefault();await act(async()=>{await runOperation('staff_invite',{p_email:email.trim()});setEmail('');setNotice('تم حفظ الدعوة لمدة 7 أيام. اطلب من الموظف إنشاء حساب بهذا البريد وتأكيده، ثم قبول الدعوة من داخل التطبيق. لم تُرسل رسالة بريد تلقائياً.');});}
 return <section className="panel no-print"><h2>فريق التحصيل</h2><p>المحصّل يرى أسماء العملاء وأرقامهم وأقساطهم، ويسجّل الدفعات فقط. لا يرى الربح أو النسخ الاحتياطية أو الملاحظات الخاصة. المنع مفروض من الخادم.</p><form onSubmit={invite}><Field label="بريد الموظف" type="email" dir="ltr" required value={email} onChange={e=>setEmail(e.target.value)}/><Button disabled={busy}>إضافة دعوة محصّل</Button></form><Alert>{error}</Alert><Alert type="success">{notice}</Alert>{rows.members.map(s=><div className="refresh-bar" key={s.user_id}><span dir="ltr">{s.email}</span><span>{s.active?'مفعّل':'تم إيقافه'}</span>{s.active&&<Button disabled={busy} variant="ghost" onClick={()=>act(()=>runOperation('staff_revoke',{p_user_id:s.user_id,p_invitation_id:null}))}>إيقاف الصلاحية</Button>}</div>)}{rows.invitations.map(i=><div className="refresh-bar" key={i.id}><span dir="ltr">{i.email}</span><span>دعوة بانتظار القبول</span><Button variant="ghost" disabled={busy} onClick={()=>act(()=>runOperation('staff_revoke',{p_user_id:null,p_invitation_id:i.id}))}>إلغاء الدعوة</Button></div>)}</section>;
}
