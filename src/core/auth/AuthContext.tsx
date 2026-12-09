import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { appConfig, hasSupabaseConfig } from '../config/env'
import { supabase } from '../supabase/client'
import { currentAccessBlock, signInWithPassword, signOut as remoteSignOut, touchLoginSession } from './authService'
import { clearAccessBlock, rememberAccessBlock } from './networkAccess'
import { invalidateEmployeesCache } from '../../features/employees/employeesCache'
import { clearUserCache } from '../data/userCache'
import { forgetCachedReads } from '../data/readCache'
import { loadCurrentDemoAccess } from '../tenant/tenantService'
import { ROLES } from '../permissions/roles'
import { OWNER_PREVIEW_USER,isOwnerPreview } from '../preview/ownerPreview'
import type { AuthContextValue, AuthSession, AuthUser, DemoAccess, Profile } from './authTypes'

const AuthContext = createContext<AuthContextValue | null>(null)
const DEMO_USER: Readonly<Profile> = Object.freeze({
  id: 'demo-user',
  email: 'demo@limoxis-observer.local',
  fullName: 'Demo Administrator',
  role: ROLES.DEMO,
  isDemo: true,
})

interface AuthState {
  session: AuthSession | null
  profile: Profile | null
  loading: boolean
}

export function AuthProvider({ children }: { children?: ReactNode }) {
  const helpPreviewMode=typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('helpPreview')==='1'&&window.self!==window.top
  const initial: AuthState=helpPreviewMode
    ? (isOwnerPreview()?{session:{access_token:'help-preview',user:OWNER_PREVIEW_USER},profile:OWNER_PREVIEW_USER,loading:false}:{session:{access_token:'help-preview',user:DEMO_USER},profile:DEMO_USER,loading:false})
    : {session:null,profile:null,loading:hasSupabaseConfig}
  const [authState,setAuthState]=useState<AuthState>(initial)
  const stateRef=useRef(initial)
  const transitionRef=useRef(0)
  const listenerTimerRef=useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(()=>{stateRef.current=authState},[authState])

  const loadProfile = useCallback(async (user: AuthUser | null | undefined): Promise<Profile | null> => {
    const client = supabase
    if (!client || !user) return null
    // A Demo evaluator works in their real Demo organization (isDemo is only the
    // browser-only sample login). Their Demo's dates and state come from
    // current_demo_access, for the Demo bar and the "Demo ended" screen. It is
    // read alongside the profile, not after it (sign-in waits on both).
    const demoAccessRead=Promise.resolve().then(loadCurrentDemoAccess).catch(()=>[])
    // An account created active with a temporary password (platform-create-active-users)
    // must set its own password first. Read on its own so that a database without the
    // column (migration not yet applied) still signs everyone in.
    const mustChangeRead=Promise.resolve().then(()=>client.from('profiles').select('must_change_password').eq('id',user.id).maybeSingle()).then(result=>Boolean(result?.data?.must_change_password),()=>false)
    const { data, error } = await client
      .from('profiles')
      .select('id, full_name, username, contact_email, phone, job_title, is_platform_owner, is_demo, demo_entitlement_id')
      .eq('id', user.id)
      .maybeSingle()
    if (error) throw error
    let demoAccess: DemoAccess[]=[]
    if(data&&!data.is_platform_owner){
      demoAccess=await demoAccessRead as DemoAccess[]
    }
    const mustChangePassword=await mustChangeRead
    return data
      ? { id: data.id, email: user.email, fullName: data.full_name, username: data.username, contactEmail: data.contact_email, phone: data.phone, jobTitle: data.job_title, isPlatformOwner: data.is_platform_owner, isDemo: false, demoEntitlementId:data.demo_entitlement_id||null, demoAccess, mustChangePassword }
      : { id: user.id, email: user.email, fullName: user.email, isPlatformOwner: false, isDemo:false }
  }, [])

  const hydrateSession=useCallback(async(nextSession: AuthSession | null | undefined,{force=false}:{force?:boolean}={}): Promise<Profile | null>=>{
    const transition=++transitionRef.current
    if(!nextSession?.user){
      forgetCachedReads()
      if(transition===transitionRef.current)setAuthState({session:null,profile:null,loading:false})
      return null
    }
    const current=stateRef.current
    if(!force&&current.session?.access_token===nextSession.access_token&&current.profile?.id===nextSession.user.id){
      if(current.loading)setAuthState({...current,loading:false})
      return current.profile
    }
    if(current.profile?.id&&current.profile.id!==nextSession.user.id)forgetCachedReads()
    try{
      const nextProfile=await loadProfile(nextSession.user)
      if(transition!==transitionRef.current)return nextProfile
      setAuthState({session:nextSession,profile:nextProfile,loading:false})
      return nextProfile
    }catch(error){
      if(transition===transitionRef.current)setAuthState({session:nextSession,profile:null,loading:false})
      throw error
    }
  },[loadProfile])

  useEffect(() => {
    if (helpPreviewMode) return undefined
    if (!supabase) {
      setAuthState({session:null,profile:null,loading:false})
      return undefined
    }

    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      hydrateSession(data.session,{force:true}).catch(()=>{})
    })

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if(!mounted)return
      // Another person may sign in on the same tab: nothing read under the last session is kept.
      if(event==='SIGNED_IN'||event==='SIGNED_OUT')invalidateEmployeesCache()
      if(listenerTimerRef.current)clearTimeout(listenerTimerRef.current)
      listenerTimerRef.current=setTimeout(()=>{
        listenerTimerRef.current=null
        if(!mounted)return
        hydrateSession(nextSession).catch(()=>{})
      },0)
    })

    return () => {
      mounted = false
      transitionRef.current+=1
      if(listenerTimerRef.current){clearTimeout(listenerTimerRef.current);listenerTimerRef.current=null}
      listener.subscription.unsubscribe()
    }
  }, [hydrateSession, helpPreviewMode])

  const login = useCallback(async (identifier: string, password: string) => {
    const data = await signInWithPassword(identifier, password)
    clearAccessBlock()
    const nextSession = (data?.session ?? data ?? null) as AuthSession | null
    if(nextSession?.user)await hydrateSession(nextSession,{force:true})
    return data
  }, [hydrateSession])
  const loginDemo = useCallback(() => {
    transitionRef.current+=1
    setAuthState({session:{ access_token: 'demo', user: DEMO_USER },profile:DEMO_USER,loading:false})
  }, [])
  const logout = useCallback(async () => {
    invalidateEmployeesCache()
    clearUserCache()
    forgetCachedReads()
    if(listenerTimerRef.current){clearTimeout(listenerTimerRef.current);listenerTimerRef.current=null}
    if (authState.profile?.isDemo) {
      transitionRef.current+=1
      setAuthState({session:null,profile:null,loading:false})
      return
    }
    await remoteSignOut()
    await hydrateSession(null)
  }, [authState.profile?.isDemo,hydrateSession])

  // While the app is open, every 2 minutes (and when the tab comes back): "this session is alive". When the
  // Platform Owner ended the session (Ιστορικό & υγεία › Συνδέσεις) the answer is false and the app signs out.
  const signedInUserId=authState.session?.user?.id&&!authState.profile?.isDemo&&!helpPreviewMode?authState.session.user.id:null
  useEffect(()=>{
    if(!signedInUserId||!hasSupabaseConfig)return undefined
    let stopped=false
    const check=async()=>{
      if(stopped||document.visibilityState==='hidden')return
      const alive=await touchLoginSession().catch(()=>true)
      // The heartbeat has just recorded where the user is: outside the hospital's address or network → signed out.
      const block=alive&&!stopped?await currentAccessBlock().catch(()=>null):null
      if((alive&&!block)||stopped)return
      stopped=true
      if(block)rememberAccessBlock(block)
      else try{window.sessionStorage.setItem('limoxis.sessionEnded','1')}catch{/* storage unavailable */}
      clearUserCache()
      forgetCachedReads()
      try{await remoteSignOut()}catch{/* the session is already gone */}
      await hydrateSession(null)
    }
    void check()
    const timer=window.setInterval(()=>void check(),120000)
    const onVisible=()=>{if(document.visibilityState==='visible')void check()}
    document.addEventListener('visibilitychange',onVisible)
    return()=>{stopped=true;window.clearInterval(timer);document.removeEventListener('visibilitychange',onVisible)}
  },[signedInUserId,helpPreviewMode,hydrateSession])

  // The temporary password was replaced (ForcePasswordChangePage): the app opens.
  const markPasswordChanged = useCallback(() => {
    setAuthState(current=>current.profile?{...current,profile:{...current.profile,mustChangePassword:false}}:current)
  }, [])

  const value = useMemo<AuthContextValue>(() => ({
    session:authState.session,
    user: authState.session?.user ?? null,
    profile:authState.profile,
    loading:authState.loading,
    isAuthenticated: Boolean(authState.session?.user),
    isDemoSession: Boolean(authState.profile?.isDemo),
    hasSupabaseConfig,
    allowDemo: appConfig.allowDemo,
    login,
    loginDemo,
    logout,
    markPasswordChanged,
  }), [authState, login, loginDemo, logout, markPasswordChanged])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}

// The signed-in account where there may be none above (a screen rendered on its own): null instead of an error.
export function useOptionalAuth() {
  return useContext(AuthContext)
}
