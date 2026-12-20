import { useState } from 'react'
import { addUse, saveDiary, today } from './db.js'
import { wordsIn } from './stages.js'

const dateLabel = (date) => new Date(`${date}T00:00`).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })

// 하루 한 편, 지난 날짜도 고를 수 있다. 일기에 모은 단어를 쓰면 그 단어의 써본 기록에 그 문장이 남는다.
export default function Diary({ words, diary }) {
  const [date, setDate] = useState(today)
  const entry = diary?.find((d) => d.date === date)
  const [draft, setDraft] = useState(null) // 고치기 전에는 저장된 일기를 보여준다.
  const pick = (d) => {
    if (!d) return
    setDate(d)
    setDraft(null)
    setMessage('')
    setError('')
  }
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const text = draft ?? entry?.text ?? ''
  const found = words ? wordsIn(text, words) : []

  async function handleSubmit(e) {
    e.preventDefault()
    if (!text.trim()) {
      setError('일기를 적어주세요.')
      return
    }
    try {
      const saved = await saveDiary(date, text.trim())
      // 같은 일기를 다시 저장해도 이미 남긴 단어는 또 남기지 않는다.
      const fresh = found.filter(({ word }) => !word.uses?.some((u) => u.diary === saved.id))
      for (const { word, sentence } of fresh) await addUse(word.id, sentence, saved.id)
      setDraft(null)
      setError('')
      setMessage(fresh.length ? `저장했어요. ${fresh.map((f) => f.word.word).join(', ')}을(를) 써본 기록에 남겼어요.` : '저장했어요.')
    } catch (err) {
      console.error(err)
      setError('저장하지 못했어요. 적은 내용은 그대로 있으니 다시 시도해주세요.')
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit}>
        <label>
          날짜
          <input type="date" value={date} min="2000-01-01" max={today()} onChange={(e) => pick(e.target.value)} required />
        </label>
        <label>
          {dateLabel(date)}의 일기
          <textarea
            name="diary"
            rows="8"
            value={text}
            onChange={(e) => {
              setDraft(e.target.value)
              setMessage('')
            }}
            placeholder="그날 있었던 일을 모은 단어로 써보세요"
          />
        </label>
        <p className="hint">{found.length > 0 && `쓴 단어: ${found.map((f) => f.word.word).join(', ')}`}</p>
        {error && <p role="alert">{error}</p>}
        <button type="submit">{entry ? '고쳐서 저장' : '저장'}</button>
        <p role="status" className="hint">{message}</p>
      </form>

      <section aria-labelledby="diary-title">
        <h2 id="diary-title">지난 일기{diary && ` ${diary.filter((d) => d.date !== date).length}`}</h2>
        <ul>
          {diary?.filter((d) => d.date !== date).map((d) => (
            <li key={d.id}>
              <h3>
                <button type="button" className="quiet" onClick={() => pick(d.date)} aria-label={`${dateLabel(d.date)} 일기 고치기`}>
                  <time dateTime={d.date}>{dateLabel(d.date)}</time>
                </button>
              </h3>
              <p className="diary-text">{d.text}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
