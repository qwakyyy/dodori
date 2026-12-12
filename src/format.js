// 올해면 '12월 13일', 지난 해면 '2025년 12월 13일'
export function formatDate(ms) {
  const date = new Date(ms)
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
  return date.toLocaleDateString('ko-KR', { year, month: 'long', day: 'numeric' })
}
