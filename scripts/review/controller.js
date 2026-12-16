// Approval belongs to one case and one state transition. Reloads and duplicate clicks
// can only read the current state. The frontend never supplies a command or file.
export function reviewQueue(cases, execute, changed = () => {}) {
  if (!cases.length) throw Error('No tests to review')
  let current = 0, revision = 0, state = 'ready', result = null, running
  let frames = []
  const log = []
  const snapshot = () => ({ current, revision, state, result, frames, log:[...log] })
  function record(action, extra = {}) {
    revision++
    log.push({ id:cases[current].id, title:cases[current].title, action, time:new Date().toISOString(), ...extra })
    changed(snapshot())
  }
  function act(action, version) {
    if (version !== revision || state === 'complete' || state === 'running') return false
    if (action === 'run' && ['ready','held','failed','passed'].includes(state)) {
      state = 'running'
      result = null
      frames = []
      const test = cases[current]
      const started = performance.now()
      record('approved-run')
      const runId = revision
      const capture = frame => {
        if (revision !== runId || state !== 'running') return
        frames = [...frames,frame]
        changed(snapshot())
      }
      running = Promise.resolve().then(()=>execute(test,capture)).then(data=>{
        result = { ...data, duration:Math.round(performance.now()-started) }
        state = 'passed'
        record('passed',{ result })
      },error=>{
        state = 'failed'
        result = { summary:String(error.message).slice(0,800), duration:Math.round(performance.now()-started) }
        record('failed',{ result })
      })
      return true
    }
    if (action === 'hold' && state === 'passed') {
      state = 'held'
      record('rejected')
      return true
    }
    if (action === 'accept' && state === 'passed') {
      const previous = cases[current++]
      state = current === cases.length ? 'complete' : 'ready'
      revision++
      log.push({ id:previous.id, title:previous.title, action:'accepted', time:new Date().toISOString() })
      result = null
      frames = []
      changed(snapshot())
      return true
    }
    return false
  }
  return { snapshot, act, settled:()=>running }
}
