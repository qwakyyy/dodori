// 폼에 적은 값을 앞뒤 공백 없이 { name: value }로 모은다.
export const readForm = (form) =>
  Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, value.trim()]))

// 올해면 '12월 13일', 지난 해면 '2025년 12월 13일'
export function formatDate(ms) {
  const date = new Date(ms)
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
  return date.toLocaleDateString('ko-KR', { year, month: 'long', day: 'numeric' })
}
