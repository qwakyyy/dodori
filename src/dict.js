// 국립국어원 한국어기초사전 오픈 API. 브라우저 직접 호출(CORS)을 허용해서 서버가 필요 없다.
// ponytail: 인증키가 배포된 JS에 그대로 보인다. 한도(하루 5만 건)를 도용당하면 Edge Function 뒤로 옮길 것.
const KEY = import.meta.env.VITE_KRDICT_KEY

// 접사의 붙임표와 띄어쓰기는 무시하고 비교한다.
const normalize = (s) => s.replace(/[-^\s]/g, '')
const text = (el, tag) => el.querySelector(`:scope > ${tag}`)?.textContent.trim() ?? ''

// 동음이의어와 다의어를 모두 펼쳐서 [{ id, word, supNo, origin, pos, meaning }]로 돌려준다.
export async function lookup(word, signal) {
  if (!KEY) throw new Error('사전 인증키(VITE_KRDICT_KEY)가 없어요.')

  const params = new URLSearchParams({ key: KEY, q: word, num: 100 })
  const res = await fetch(`https://krdict.korean.go.kr/api/search?${params}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  })
  if (!res.ok) throw new Error('사전이 응답하지 않아요.')

  const xml = new DOMParser().parseFromString(await res.text(), 'text/xml')
  const code = xml.querySelector('error_code')?.textContent.trim()
  if (code === '020' || code === '021') throw new Error('사전 인증키가 올바르지 않아요.')
  if (code === '010') throw new Error('오늘 사전 검색 한도를 다 썼어요.')
  if (code || !xml.querySelector('channel')) throw new Error('사전 응답을 읽지 못했어요.')

  return [...xml.querySelectorAll('item')]
    .filter((item) => normalize(text(item, 'word')) === normalize(word))
    .flatMap((item) =>
      [...item.querySelectorAll(':scope > sense')].map((sense) => ({
        id: `${text(item, 'target_code')}-${text(sense, 'sense_order')}`,
        word: text(item, 'word'),
        supNo: Number(text(item, 'sup_no')) || null,
        origin: text(item, 'origin'),
        pos: text(item, 'pos').replace('품사 없음', ''),
        meaning: text(sense, 'definition'),
      })),
    )
    // '배- (배고, 배는데…) → 배다'처럼 품사 없이 기본형만 가리키는 항목은 뜻이 아니다.
    .filter((s) => s.pos || !s.meaning.includes('→'))
}
