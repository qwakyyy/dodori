import { useState } from 'react'
import { addUse, db, saveMyExample } from './db.js'
import { formatDate } from './format.js'
import { GRADUATE_DAYS, STAGES, stageOf, usedDays } from './stages.js'

export default function Practice({ words, onEdit }) {
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit(e, word) {
    e.preventDefault()
    const form = e.currentTarget
    const value = form.elements.text.value.trim()
    // required는 공백만 입력한 경우를 통과시킨다.
    if (!value) {
      setNotice('')
      setError('내용을 적어주세요.')
      return
    }
    const before = stageOf(word)
    try {
      await (before === 'collected' ? saveMyExample : addUse)(word.id, value)
      const saved = await db.words.get(word.id)
      const after = stageOf(saved)
      setError('')
      setNotice(
        after === before
          ? `'${word.word}' 기록했어요. 지금까지 ${usedDays(saved)}일 썼어요.`
          : `'${word.word}' ${STAGES[before].icon} → ${STAGES[after].icon} ${STAGES[after].name} 단계가 됐어요!`,
      )
      form.reset()
    } catch (err) {
      console.error(err)
      setNotice('')
      setError('저장하지 못했어요. 적은 내용은 그대로 있으니 다시 시도해주세요.')
    }
  }

  if (!words) return null
  if (words.length === 0) {
    return <p className="empty">써볼 단어가 없어요. <a href="#collect">단어 모으기</a>에서 먼저 모아보세요.</p>
  }

  const groups = Object.groupBy(words, stageOf)
  const mine = (groups.using?.length ?? 0) + (groups.graduated?.length ?? 0)

  return (
    <>
      <p className="score">내 말에 들어온 단어 <strong>{mine}</strong> / {words.length}</p>
      <div className="notice" role="status">{notice}</div>
      {error && <p className="notice" role="alert">{error}</p>}

      {Object.entries(STAGES).map(([stage, { icon, name, guide }]) => groups[stage] && (
        <section key={stage} aria-labelledby={`stage-${stage}`}>
          <h2 id={`stage-${stage}`}>{icon} {name} {groups[stage].length}</h2>
          <p className="hint">{guide}</p>
          <ul>
            {groups[stage].map((w) => (
              <li key={w.id}>
                <details name="practice">
                  <summary>
                    <b>{w.word}</b>
                    {stage === 'using' && <span>{usedDays(w)}/{GRADUATE_DAYS}일</span>}
                  </summary>
                  <p>{w.pos && `[${w.pos}] `}{w.meaning}</p>
                  {w.example && <p className="example">{w.example}</p>}
                  {w.myExample && <p className="example"><b>내 예문</b> {w.myExample}</p>}
                  {w.uses?.length > 0 && (
                    <ul className="uses" aria-label="써본 기록">
                      {w.uses.map((u) => <li key={u.at}><time dateTime={new Date(u.at).toISOString()}>{formatDate(u.at)}</time> {u.text}</li>)}
                    </ul>
                  )}
                  {stage !== 'graduated' && (
                    <form onSubmit={(e) => handleSubmit(e, w)}>
                      <label>
                        {stage === 'collected' ? '내 예문' : '어디서 어떻게 썼나요?'}
                        <textarea
                          name="text"
                          rows="2"
                          required
                          placeholder={stage === 'collected' ? '내 이야기로 한 문장 써보세요' : '친구랑 카톡하다가'}
                        />
                      </label>
                      <button type="submit">{stage === 'collected' ? '예문 저장' : '실제로 써봤어요'}</button>
                    </form>
                  )}
                  <button className="quiet" aria-label={`${w.word} 수정`} onClick={() => onEdit(w)}>수정</button>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
