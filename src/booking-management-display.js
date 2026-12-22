const cairo = 'Africa/Cairo';
const dateLabel = new Intl.DateTimeFormat('ar-EG', {timeZone:cairo, dateStyle:'medium'});
const instantLabel = new Intl.DateTimeFormat('ar-EG', {timeZone:cairo, dateStyle:'medium', timeStyle:'short', hour12:true});
const digits = new Intl.NumberFormat('ar-EG', {useGrouping:false});
const minutes = new Intl.NumberFormat('ar-EG', {minimumIntegerDigits:2, useGrouping:false});

export function formatBookingDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value || '—';
  // The date key is a Cairo calendar day. UTC noon keeps that day in Cairo in both seasons.
  const day = new Date(value + 'T12:00:00Z');
  return Number.isFinite(day.getTime()) ? dateLabel.format(day) : value;
}

export function formatBookingTime(value) {
  // Appointment values are already Cairo-local wall times.
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return value || '—';
  const [hour, minute] = value.split(':').map(Number);
  return `${digits.format(hour % 12 || 12)}:${minutes.format(minute)} ${hour < 12 ? '\u0635' : '\u0645'}`;
}

export function formatBookingCreatedAt(value) {
  if (!value) return '—';
  const instant = new Date(value);
  return Number.isFinite(instant.getTime()) ? instantLabel.format(instant) : value;
}
