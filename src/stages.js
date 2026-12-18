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
