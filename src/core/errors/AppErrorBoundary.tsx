import { Component, type ErrorInfo, type ReactNode } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Button } from '../../design-system/Button'
import { currentBrand } from '../brand/brand'

// A browser that blocks site data (strict privacy settings, some private modes,
// embedded third-party frames) makes every localStorage access throw. That is
// not an application fault, so tell the user how to fix it instead of showing
// the generic crash card.
function isBrowserStorageBlocked(error: unknown): boolean {
  const cause = ((error as { cause?: unknown } | null)?.cause ?? error) as { name?: string; message?: string } | null
  if (cause?.name === 'SecurityError') return true
  return /localStorage|sessionStorage|access is denied for this document/i.test(String(cause?.message || ''))
}

interface BoundaryState {
  error: unknown
}

export class AppErrorBoundary extends Component<{ children?: ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null }

  static getDerivedStateFromError(error: unknown): BoundaryState {
    return { error }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    globalThis.console?.error?.('Limoxis Observer render failure', error, info)
  }

  reload = () => {
    globalThis.location?.reload?.()
  }

  render() {
    if (!this.state.error) return this.props.children

    const english = typeof document !== 'undefined' && document.documentElement.lang === 'en'
    const storageBlocked = isBrowserStorageBlocked(this.state.error)
    const title = storageBlocked
      ? (english ? 'Browser storage is blocked' : 'Το πρόγραμμα περιήγησης μπλοκάρει την αποθήκευση δεδομένων')
      : (english ? 'Something went wrong' : 'Παρουσιάστηκε πρόβλημα')
    const message = storageBlocked
      ? (english
        ? `${currentBrand().name} needs to store data on this device. Allow cookies and site data for this site (or leave private browsing), then reload.`
        : `Το ${currentBrand().name} χρειάζεται να αποθηκεύει δεδομένα σε αυτή τη συσκευή. Επιτρέψτε τα cookies και τα δεδομένα ιστότοπου για αυτή τη σελίδα (ή βγείτε από την ιδιωτική περιήγηση) και επαναφορτώστε.`)
      : (english
        ? 'The application could not display this screen. Your stored records have not been changed.'
        : 'Η εφαρμογή δεν μπόρεσε να εμφανίσει αυτή την οθόνη. Οι αποθηκευμένες εγγραφές σας δεν έχουν τροποποιηθεί.')
    return <main className="app-error-boundary" role="alert">
      <div className="app-error-card">
        <TriangleAlert aria-hidden="true" size={32}/>
        <div>
          <h1>{title}</h1>
          <p>{message}</p>
        </div>
        <Button onClick={this.reload}>
          {english?'Reload application':'Επαναφόρτωση εφαρμογής'}
        </Button>
      </div>
    </main>
  }
}

// One screen failing must not take the whole application down: the menu stays usable,
// "Try again" re-renders the screen, and moving to another screen clears the error.
interface ScreenBoundaryProps {
  children?: ReactNode
  // Μια νέα τιμή (π.χ. άλλη διαδρομή) καθαρίζει το σφάλμα.
  resetKey?: unknown
}

interface ScreenBoundaryState extends BoundaryState {
  resetKey?: unknown
}

export class ScreenErrorBoundary extends Component<ScreenBoundaryProps, ScreenBoundaryState> {
  state: ScreenBoundaryState = { error: null, resetKey: this.props.resetKey }

  static getDerivedStateFromError(error: unknown): Partial<ScreenBoundaryState> {
    return { error }
  }

  static getDerivedStateFromProps(props: ScreenBoundaryProps, state: ScreenBoundaryState): ScreenBoundaryState | null {
    return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    globalThis.console?.error?.('Limoxis Observer screen failure', error, info)
  }

  retry = () => this.setState({ error: null })

  render() {
    if (!this.state.error) return this.props.children
    if (isBrowserStorageBlocked(this.state.error)) throw this.state.error
    const english = typeof document !== 'undefined' && document.documentElement.lang === 'en'
    return <section className="screen-error-boundary" role="alert">
      <div className="app-error-card">
        <TriangleAlert aria-hidden="true" size={32}/>
        <div>
          <h1>{english ? 'This screen could not be displayed' : 'Η οθόνη δεν μπόρεσε να εμφανιστεί'}</h1>
          <p>{english
            ? 'Your stored records have not been changed. Try again, or open another screen from the menu.'
            : 'Οι αποθηκευμένες εγγραφές σας δεν έχουν τροποποιηθεί. Δοκιμάστε ξανά ή ανοίξτε άλλη οθόνη από το μενού.'}</p>
        </div>
        <Button onClick={this.retry}>{english ? 'Try again' : 'Δοκιμή ξανά'}</Button>
      </div>
    </section>
  }
}
