import { Amount, Wallet, Clock, Bell, ReceiptText } from './ui';
export default function MetricCards({ data }) {
 return <div className="metrics">{[['totalReceivable','إجمالي المتبقي','على جميع العملاء',Wallet],['expectedThisMonth','المتوقع هذا الشهر','المتبقي من أقساط الشهر الحالي',Clock],['overdueTotal','إجمالي المتأخرات','أقساط تحتاج متابعة',Bell],['collectedThisMonth','تحصيل هذا الشهر','من الدفعات المسجلة، بدون المقدم',ReceiptText]].map(([key,title,note,Icon],i)=><section className={`metric ${i===3?'highlight':''}`} key={key}><div className="metric-label">{title}<Icon size={19}/></div><Amount big value={data[key]}/><small>{note}</small></section>)}</div>;
}
