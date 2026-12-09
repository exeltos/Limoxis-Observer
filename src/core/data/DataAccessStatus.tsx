import { useEffect,useState } from 'react'
import { Button } from '../../design-system/Button'

// Ένα γεγονός limoxis:data-operation του repository.
interface DataOperation {
  table?: string
  operation?: string
  status?: 'loading' | 'saving' | 'success' | 'error'
  retry?: () => unknown
}

// «Αποθήκευση…»/«Φόρτωση…» only for an operation still running after this long: a local (demo, preview) write ends at
// once and shows nothing; the label goes as soon as the operation ends (it used to stay 900 ms after the end, so the
// demo data a screen writes on opening kept «Αποθήκευση…» on screen).
export const DATA_STATUS_DELAY_MS=400

export function DataAccessStatus(){
  const [state,setState]=useState<DataOperation | null>(null)
  useEffect(()=>{
    let timer: ReturnType<typeof setTimeout> | undefined
    // The operations still running, by table and kind: one ending does not hide another that is still saving.
    const running=new Map<string,DataOperation>()
    const showRunning=()=>{const last=[...running.values()].pop();setState(last??null)}
    const onOperation=(event: Event)=>{
      clearTimeout(timer)
      const next=(event as CustomEvent<DataOperation | null>).detail
      const key=`${next?.table??''}:${next?.operation??''}`
      if(!next){running.clear();setState(null);return}
      if(next.status==='saving'||next.status==='loading'){running.set(key,next);timer=setTimeout(showRunning,DATA_STATUS_DELAY_MS);return}
      running.delete(key)
      if(next.status==='error'){setState(next);return}
      if(running.size)timer=setTimeout(showRunning,DATA_STATUS_DELAY_MS)
      else setState(null)
    }
    window.addEventListener('limoxis:data-operation',onOperation)
    return ()=>{clearTimeout(timer);window.removeEventListener('limoxis:data-operation',onOperation)}
  },[])
  if(!state)return null
  const greek=document.documentElement.lang!=='en'
  if(state.status==='loading')return <div className="data-access-state loading" role="status">{greek?'Φόρτωση δεδομένων…':'Loading data…'}</div>
  if(state.status==='saving')return <div className="data-access-state saving" role="status">{greek?'Αποθήκευση…':'Saving…'}</div>
  if(state.status==='error')return <div className="data-access-state error" role="alert">
    <span>{greek?'Η αποθήκευση/φόρτωση απέτυχε. Τα δεδομένα δεν θεωρούνται αποθηκευμένα.':'Load/save failed. Data is not considered saved.'}</span>
    {state.retry&&<Button variant="secondary" onClick={()=>state.retry?.()}>{greek?'Επανάληψη':'Retry'}</Button>}
  </div>
  return null
}
