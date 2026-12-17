import { useEffect, useRef, useState } from 'react'
import { editWord } from './db.js'
import { formatDate, readForm } from './format.js'

export default function EditDialog({ word, onClose }) {
  const dialog = useRef(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    const { uses, ...fields } = splitUses(readForm(e.currentTarget))
    if (!fields.word || !fields.meaning) {
      setError('단어와 뜻을 적어주세요.')
      return
    }
    try {
      await editWord(word.id, { ...fields, uses })
      dialog.current.close()
    } catch (err) {
      console.error(err)
      setError('저장하지 못했어요. 적은 내용은 그대로 있으니 다시 시도해주세요.')
    }
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="edit-title">
      <form onSubmit={handleSubmit}>
        <h2 id="edit-title">단어 수정</h2>
        <label>단어<input name="word" defaultValue={word.word} required autoComplete="off" /></label>
        <label>품사<input name="pos" defaultValue={word.pos} autoComplete="off" placeholder="명사" /></label>
        <label>뜻<textarea name="meaning" rows="2" defaultValue={word.meaning} required /></label>
        <label>어디서 봤나요?<input name="source" defaultValue={word.source} autoComplete="off" /></label>
        <label>예문<textarea name="example" rows="2" defaultValue={word.example} /></label>
        <label>주제<input name="topic" list="topics" defaultValue={word.topic} autoComplete="off" /></label>
        {word.myExample && (
          <label>내 예문<textarea name="myExample" rows="2" defaultValue={word.myExample} /></label>
        )}
        {word.uses?.length > 0 && (
          <fieldset>
            <legend>써본 기록</legend>
            <p className="hint">내용을 비우면 그 기록은 지워져요.</p>
            {word.uses.map((u) => (
              <label key={u.at}>{formatDate(u.at)}<input name={`use-${u.at}`} defaultValue={u.text} autoComplete="off" /></label>
            ))}
          </fieldset>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="quiet" onClick={() => dialog.current.close()}>취소</button>
          <button type="submit">저장</button>
        </div>
      </form>
    </dialog>
  )
}

// 'use-시각' 칸만 uses로 모은다.
function splitUses(values) {
  const fields = { uses: {} }
  for (const [name, value] of Object.entries(values)) {
    if (name.startsWith('use-')) fields.uses[name.slice(4)] = value
    else fields[name] = value
  }
  return fields
}
