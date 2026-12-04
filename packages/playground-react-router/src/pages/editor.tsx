import { useState } from 'react'
import { useBeforeRouteLeave } from '../router-react'

export default function Editor() {
  const [text, setText] = useState('')
  const [saved, setSaved] = useState('')

  useBeforeRouteLeave(() => {
    if (text !== saved) {
      return window.confirm('You have unsaved changes. Leave anyway?')
    }
  })

  return (
    <section>
      <h2>Editor</h2>
      <textarea value={text} onChange={e => setText(e.target.value)} />
      <p>
        <button onClick={() => setSaved(text)}>Save</button>{' '}
        {text === saved ? 'Saved' : 'Unsaved changes'}
      </p>
    </section>
  )
}
