// 생애주기는 따로 저장하지 않고 기록(내 예문, 써본 날)에서 계산한다.
export const GRADUATE_DAYS = 3

export const STAGES = {
  collected: { icon: '🌱', name: '수집', guide: '이 단어로 내 예문을 하나 써보세요.' },
  taming: { icon: '🌿', name: '길들이기', guide: '말이나 글에 실제로 써보고 기록을 남겨보세요.' },
  using: { icon: '🌳', name: '실전', guide: `서로 다른 ${GRADUATE_DAYS}일에 써보면 졸업이에요.` },
  graduated: { icon: '🎓', name: '졸업', guide: '이제 내 말이 된 단어예요.' },
}

export const usedDays = (word) => new Set(word.uses?.map((u) => new Date(u.at).toDateString())).size

export function stageOf(word) {
  const days = usedDays(word)
  if (days >= GRADUATE_DAYS) return 'graduated'
  if (days > 0) return 'using'
  return word.myExample ? 'taming' : 'collected'
}

// 글에 들어 있는 모은 단어와 그 단어가 든 문장. 동사·형용사는 끝의 '다'를 빼고 찾아서 활용형도 찾는다(언짢았다).
// ponytail: 두 글자 미만 줄기는 아무 데나 걸려서 뺀다('하다' → '하'). 오탐이 거슬리면 형태소 분석으로 바꿀 것.
export function wordsIn(text, words) {
  const flat = text.replace(/\s/g, '')
  const sentences = text.split(/(?<=[.!?。…\n])/)
  return words.flatMap((word) => {
    const letters = [...word.word.replace(/\s/g, '')]
    const stem = (letters.length > 1 && letters.at(-1) === '다' ? letters.slice(0, -1) : letters).join('')
    if (stem.length < 2) return []
    // '하'는 해·했으로 줄어든다. 서먹하다 → 서먹했다
    const has = (s) => (stem.endsWith('하') ? ['하', '해', '했'].some((h) => s.includes(stem.slice(0, -1) + h)) : s.includes(stem))
    if (!has(flat)) return []
    const sentence = sentences.find((s) => has(s.replace(/\s/g, '')))?.trim() ?? text.trim()
    return [{ word, sentence }]
  })
}
