import { AppBar } from './components/AppBar'
import { BlockEditor } from './screens/BlockEditor'
import { useCoachAccess } from './coach/useCoachAccess'
import { CoachLocked } from './components/CoachLocked'
import { ConfirmHost } from './components/ConfirmDialog'
import { useAuth } from './hooks/useAuth'
import { useGate } from './hooks/useGate'
import { useSeed } from './hooks/useSeed'
import { isFocusRoute, isPublicRoute, isStandaloneRoute, useRoute } from './routes'
import { useSyncRunner } from './sync/useSync'
import { AuthScreen } from './screens/AuthScreen'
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
  if (isStandaloneRoute(route) || (gate === 'landing' && !isPublicRoute(route))) {
    let page = <WelcomeScreen auth={auth} />
    switch (route.name) {
      case 'signIn':
      case 'signUp':
      case 'reset':
        page = <AuthScreen key={route.name} mode={route.name} auth={auth} />
        break
    }
    return (
      <main className="public">
        {page}
        <ConfirmHost />
      </main>
    )
  }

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

  return (
    <main className={`app${isFocusRoute(route) ? '' : ' app--tabs'}`}>
      <AppBar route={route} />
      {seedError ? <p className="banner">Couldn&apos;t load the plan: {seedError}</p> : screen}
      <ConfirmHost />
    </main>
  )
}
