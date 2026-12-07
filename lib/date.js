/**
 * HoYoLAB daily check-ins reset at 00:00 UTC+8 (Asia/Shanghai).
 * These helpers ensure client and server dates align with HoYoLAB server time.
 */

export function getHoyolabDateParts(date = new Date()) {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric'
    });
    const parts = formatter.formatToParts(date);
    return {
      year: parseInt(parts.find(p => p.type === 'year').value, 10),
      month: parseInt(parts.find(p => p.type === 'month').value, 10),
      day: parseInt(parts.find(p => p.type === 'day').value, 10)
    };
  } catch (e) {
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate()
    };
  }
}

export function getHoyolabTodayStr(date = new Date()) {
  const { year, month, day } = getHoyolabDateParts(date);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getHoyolabMonthLabel(date = new Date()) {
  const { year, month } = getHoyolabDateParts(date);
  return `${year}-${String(month).padStart(2, '0')}`;
}
