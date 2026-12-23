export function parseClipTime(value) {
  const match=String(value ?? '').trim().match(/^(\d{1,4}):([0-5]\d)$/);
  if(!match)return null;
  return Number(match[1])*60+Number(match[2]);
}
export function formatClipTime(value) {
  const total=Math.max(0,Math.floor(Number(value)||0));
  return String(Math.floor(total/60))+':'+String(total%60).padStart(2,'0');
}
