import { AppBar } from './components/AppBar'
import { useRoute } from './routes'
import { Dashboard } from './screens/Dashboard'

export default function App() {
  const route = useRoute()

  let screen
  switch (route.name) {
    default:
      screen = <Dashboard />
  }

  return (
    <main className="app">
      <AppBar route={route} />
      {screen}
    </main>
  )
}
