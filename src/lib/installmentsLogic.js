// Money enters/leaves the public API in EGP. Calculations use integer piastres.
export const roundMoney = value => Number(Number(value).toFixed(2));
const cents = value => Math.round(roundMoney(value) * 100);
export function todayInEgypt(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
export function parseDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('أدخل تاريخاً صحيحاً');
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error('أدخل تاريخاً صحيحاً');
  return date;
}
export function addDays(value, days) {
  const date = parseDate(value); date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function generateInstallmentsSchedule({ totalAmount, downPayment = 0, installmentsCount, startDate }) {
  if (![totalAmount, downPayment].every(v => Number.isFinite(Number(v)))) throw new Error('المبالغ غير صحيحة');
  const total = cents(totalAmount), down = cents(downPayment), count = Number(installmentsCount);
  if (total <= 0 || total > 999999999999 || down < 0 || down >= total) throw new Error('المقدم يجب أن يكون أقل من الإجمالي، والإجمالي أكبر من صفر');
  if (!Number.isInteger(count) || count < 1 || count > 600) throw new Error('عدد الأقساط من 1 إلى 600');
  const financed = total - down, base = Math.floor(financed / count);
  if (base < 1) throw new Error('المبلغ الممول لا يكفي لأقساط موجبة');
  const first = parseDate(startDate);
  return Array.from({ length: count }, (_, index) => {
    const monthStart = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + index, 1));
    const lastDay = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0)).getUTCDate();
    monthStart.setUTCDate(Math.min(first.getUTCDate(), lastDay));
    return { installment_number: index + 1, due_date: monthStart.toISOString().slice(0, 10), amount_due: (index === count - 1 ? financed - base * (count - 1) : base) / 100, amount_paid: 0, status: 'pending' };
  });
}
export function computeInstallmentStatus(installment, todayStr = todayInEgypt()) {
  const due = cents(installment.amount_due), paid = cents(installment.amount_paid || 0);
  return paid >= due ? 'paid' : paid > 0 ? 'partial' : installment.due_date < todayStr ? 'overdue' : 'pending';
}
export function calculateInstallmentAfterPayment(installment, paymentAmount, todayStr = todayInEgypt()) {
  const payment = cents(paymentAmount), due = cents(installment.amount_due), paid = cents(installment.amount_paid || 0);
  if (!Number.isFinite(payment) || payment <= 0) throw new Error('المبلغ يجب أن يكون أكبر من صفر');
  if (paid + payment > due) throw new Error('المبلغ أكبر من المتبقي على القسط');
  const result = { ...installment, amount_paid: (paid + payment) / 100 };
  return { amount_paid: result.amount_paid, remaining_amount: (due - paid - payment) / 100, status: computeInstallmentStatus(result, todayStr) };
}
export function computeContractStatus(contract, installments) {
  if (contract.status === 'defaulted') return 'defaulted';
  return installments.length > 0 && installments.filter(i=>!i.superseded_at).every(i => cents(i.amount_paid) >= cents(i.amount_due)) ? 'completed' : 'active';
}
export function remainingAmount(installment) { return Math.max(0, cents(installment.amount_due) - cents(installment.amount_paid || 0)) / 100; }
export function buildDashboardData(installments, payments, todayStr = todayInEgypt()) {
  const month = todayStr.slice(0, 7), end = addDays(todayStr, 7);
  const open = installments.filter(i => !i.superseded_at && remainingAmount(i) > 0);
  const sumRemaining = rows => rows.reduce((sum, i) => sum + cents(remainingAmount(i)), 0) / 100;
  const paymentMonth = value => todayInEgypt(new Date(value)).slice(0, 7);
  return {
    totalReceivable: sumRemaining(open),
    expectedThisMonth: sumRemaining(open.filter(i => i.due_date.startsWith(month))),
    overdueTotal: sumRemaining(open.filter(i => i.due_date < todayStr)),
    collectedThisMonth: payments.filter(p => paymentMonth(p.paid_at) === month).reduce((s, p) => s + cents(p.amount), 0) / 100,
    overdue: open.filter(i => i.due_date < todayStr), dueToday: open.filter(i => i.due_date === todayStr),
    upcoming7Days: open.filter(i => i.due_date > todayStr && i.due_date <= end)
  };
}
export function buildReminderMessage({ customer, shop, amount, date, template }) {
  const values = { customer, shop, amount: roundMoney(amount).toFixed(2), date };
  return (template?.trim() || 'أهلاً {customer}، تذكير من {shop} بقسط قيمته {amount} جنيه مستحق بتاريخ {date}. شكراً لتعاونك.').replace(/\{(customer|shop|amount|date)\}/g, (_, name) => values[name] ?? '');
}
export function normalizeEgyptPhone(phone) {
  const arabic = '٠١٢٣٤٥٦٧٨٩', persian = '۰۱۲۳۴۵۶۷۸۹';
  let value = String(phone).replace(/[٠-٩]/g, d => arabic.indexOf(d)).replace(/[۰-۹]/g, d => persian.indexOf(d)).replace(/[\s()+-]/g, '');
  if (value.startsWith('0020')) value = value.slice(2);
  if (/^01[0125]\d{8}$/.test(value)) value = `20${value.slice(1)}`;
  if (!/^201[0125]\d{8}$/.test(value)) throw new Error('أدخل رقم موبايل مصري صحيحاً مثل 01012345678');
  return value;
}
export async function recordInstallmentPayment(client, { installmentId, amount, paymentMethod = 'cash', notes = '', requestId = crypto.randomUUID() }) {
  const { data, error } = await client.rpc('record_installment_payment', { p_installment_id: installmentId, p_amount: roundMoney(amount), p_payment_method: paymentMethod, p_notes: notes, p_payment_id: requestId });
  if (error) throw error;
  return data;
}
