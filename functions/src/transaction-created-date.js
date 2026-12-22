// Pure calendar helpers shared by the POS listing and its read endpoint.
const formatter = new Intl.DateTimeFormat('en-CA', {timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit',era:'short'});
let timeFormatter;
export function transactionCreatedTime(value) {
  if (value == null || value === '') return '—';
  const date=value?.toDate?value.toDate():new Date(value);
  if(!Number.isFinite(date.getTime()))return '—';
  timeFormatter ||= new Intl.DateTimeFormat('ar-EG',{timeZone:'Africa/Cairo',dateStyle:'medium',timeStyle:'short'});
  return timeFormatter.format(date);
}
export function transactionCreatedDate(value) {
  if (arguments.length === 0) value = new Date();
  if (value == null || value === '') return '';
  const date = value?.toDate ? value.toDate() : new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const parts = Object.fromEntries(formatter.formatToParts(date).map(part=>[part.type,part.value]));
  const year = parts.era === 'BC' ? 1-Number(parts.year) : Number(parts.year);
  return `${String(year).padStart(4,'0')}-${parts.month}-${parts.day}`;
}
export function transactionDayBounds(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key) || key.startsWith('0000')) throw Error('INVALID_PAGE');
  const center = Date.parse(key+'T12:00:00Z');
  if (!Number.isFinite(center) || new Date(center).toISOString().slice(0,10)!==key) throw Error('INVALID_PAGE');
  const target = Number(key.replaceAll('-',''));
  // Find the first instant in/after this local day, including DST midnight gaps.
  const boundary = inclusive => {
    let low=center-36*3600000,high=center+36*3600000;
    while(low<high){const middle=Math.floor((low+high)/2),day=Number(transactionCreatedDate(middle).replaceAll('-',''));
      if(inclusive ? day<target : day<=target)low=middle+1;else high=middle;
    }
    return low;
  };
  return {start:boundary(true),end:boundary(false)};
}
export function compareTransactionText(a,b) {
  const left=Array.from(a),right=Array.from(b);
  for(let i=0;i<Math.min(left.length,right.length);i++){const difference=left[i].codePointAt(0)-right[i].codePointAt(0);if(difference)return difference;}
  return left.length-right.length;
}
