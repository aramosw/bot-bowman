import { AppBar, sectionOf } from './components/AppBar'
import { AnalyticsScreen } from './screens/AnalyticsScreen'
import { BlockEditor } from './screens/BlockEditor'
import { useCoachAccess } from './coach/useCoachAccess'
import { CoachLocked } from './components/CoachLocked'
import { sceneOf, Stands } from './components/pool/Stands'
import { WaterProvider } from './components/pool/Water'
import { ConfirmHost } from './components/ConfirmDialog'
import { useAuth } from './hooks/useAuth'
import { useGate } from './hooks/useGate'
import { useSeed } from './hooks/useSeed'
import { isFocusRoute, isPublicRoute, isStandaloneRoute, useRoute } from './routes'
import { useSyncRunner } from './sync/useSync'
import { CalendarScreen } from './screens/CalendarScreen'
import { CoachScreen } from './screens/CoachScreen'
import { ConversationScreen, DebriefScreen } from './screens/ConversationScreen'
import { EvidenceScreen } from './screens/EvidenceScreen'
import { GuideScreen } from './screens/GuideScreen'
import { GymLogger } from './screens/GymLogger'
import { NewLogScreen } from './screens/NewLogScreen'
import { NigglesScreen } from './screens/NigglesScreen'
import { PlanScreen } from './screens/PlanScreen'
import { ReadinessScreen } from './screens/ReadinessScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { StartScreen } from './screens/StartScreen'
import { SwimSheet } from './screens/SwimSheet'
import { TemplateEditor } from './screens/TemplateEditor'
import { TestWeekScreen } from './screens/TestWeekScreen'
import { LandingBar, WelcomeScreen } from './screens/WelcomeScreen'

export default function App() {
  const route = useRoute()
  const seedError = useSeed()
  const auth = useAuth()
  useSyncRunner(auth)
  const gate = useGate(auth)
  const coachAccess = useCoachAccess(auth)

  // Signed-out visitors see the landing page in place of any app screen (AUTH-7).
  if (gate === 'checking' && !isPublicRoute(route)) return <main className="public" />
  if (gate === 'landing' && route.name === 'guide') {
    return (
      <main className="public">
        <div className="landing">
          <LandingBar signedIn={false} />
          <GuideScreen auth={auth} />
        </div>
      </main>
    )
  }
  // The landing page stays on screen for the sign-in pages: the pool pans across to its end deck.
  if (isStandaloneRoute(route) || (gate === 'landing' && !isPublicRoute(route))) {
    const panel = route.name === 'signIn' || route.name === 'signUp' || route.name === 'reset' ? route.name : null
    return (
      <main className="public">
        <WelcomeScreen auth={auth} panel={panel} />
        <ConfirmHost />
      </main>
    )
  }
  // A printable sheet: just the page, no app around it.
  if (route.name === 'print') return <SwimSheet key={route.plannedSessionId} plannedSessionId={route.plannedSessionId} />

  let screen
  switch (route.name) {
    case 'plan':
      screen = <PlanScreen />
      break
    case 'template':
      screen = <TemplateEditor key={route.templateId} templateId={route.templateId} />
      break
    case 'block':
      screen = <BlockEditor key={route.blockId} blockId={route.blockId} />
      break
    case 'log':
      screen = <GymLogger key={route.plannedSessionId} plannedSessionId={route.plannedSessionId} />
      break
    case 'session':
      screen = <GymLogger key={route.sessionId} sessionId={route.sessionId} />
      break
    case 'readiness':
      screen = <ReadinessScreen />
      break
    case 'analytics':
      screen = <AnalyticsScreen key={route.blockId ?? ''} blockId={route.blockId} />
      break
    case 'tests':
      screen = <TestWeekScreen key={route.weekPlanId} weekPlanId={route.weekPlanId} />
      break
    case 'newLog':
      screen = <NewLogScreen />
      break
    case 'settings':
      screen = <SettingsScreen auth={auth} />
      break
    case 'niggles':
      screen = <NigglesScreen />
      break
    case 'coach':
      screen = <CoachScreen />
      break
    case 'chat':
      screen = <ConversationScreen key={route.conversationId} conversationId={route.conversationId} />
      break
    case 'debrief':
      screen = <DebriefScreen key={route.sessionId} sessionId={route.sessionId} />
      break
    case 'evidence':
      screen = <EvidenceScreen />
      break
    case 'start':
      screen = <StartScreen auth={auth} />
      break
    case 'guide':
      screen = <GuideScreen auth={auth} />
      break
    case 'calendar':
      screen = <CalendarScreen view={route.view} date={route.date} />
      break
    default:
      screen = <CalendarScreen />
  }

  // The coach's screens need coach access (AUTH-8); the rest of the app doesn't.
  if (route.name === 'coach' || route.name === 'chat' || route.name === 'debrief') {
    if (coachAccess === 'checking') screen = <p className="muted">Loading…</p>
    else if (coachAccess !== 'open') screen = <CoachLocked signedOut={coachAccess === 'signed-out'} />
  }

  // The water, the deck with the screen on it, then the gear and the stands: at least a phone's height,
  // so a short screen still reaches the stands at the bottom.
  return (
    <WaterProvider>
      <div className={`shell${isFocusRoute(route) ? ' shell--focus' : ''}`}>
        <AppBar route={route} />
        <main className="app app--enter" key={sectionOf(route)}>{seedError ? <p className="banner">Couldn&apos;t load the plan: {seedError}</p> : screen}</main>
        <Stands scene={sceneOf(route)} />
        <ConfirmHost />
      </div>
    </WaterProvider>
  )
}
