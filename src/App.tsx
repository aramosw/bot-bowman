import { AppBar } from './components/AppBar'
import { useSeed } from './hooks/useSeed'
import { useRoute } from './routes'
import { Dashboard } from './screens/Dashboard'
import { PlanScreen } from './screens/PlanScreen'
import { TemplateEditor } from './screens/TemplateEditor'

export default function App() {
  const route = useRoute()
  const seedError = useSeed()

  let screen
  switch (route.name) {
    case 'plan':
      screen = <PlanScreen />
      break
    case 'template':
      screen = <TemplateEditor key={route.templateId} templateId={route.templateId} />
      break
    default:
      screen = <Dashboard />
  }

  return (
    <main className="app">
      <AppBar route={route} />
      {seedError ? <p className="banner">Couldn&apos;t load the plan: {seedError}</p> : screen}
    </main>
  )
}
