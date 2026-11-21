export default function SubscriptionPanel({merchant}){
 const pro=merchant.plan_tier==='pro'&&merchant.pro_until&&new Date(merchant.pro_until)>new Date();
 return <section className="panel no-print"><h2>حالة اشتراك وعد</h2><span className="badge">{pro?'Pro مفعّل':'الخطة المجانية'}</span><p>تاريخ انتهاء Pro: {merchant.pro_until?new Date(merchant.pro_until).toLocaleString('ar-EG',{timeZone:'Africa/Cairo'}):'لا يوجد اشتراك مدفوع'}</p><p>اطلب الاشتراك من قسم التحويل اليدوي في الإعدادات. إنشاء الطلب أو رفع الإيصال لا يفعّل الاشتراك. تفعيل Pro يتم يدويًا من الإدارة لمدة محددة، ومن غير تجديد تلقائي.</p><p>لا تحوّل قبل مراجعة المبلغ والمستفيد والشروط في طلبك. بياناتك لا تُحذف عند انتهاء Pro.</p><small dir="ltr">معرّف المحل: {merchant.id}</small></section>;
}
