import { AuthProvider } from './features/auth/hooks/useAuth'
import { AppRouter } from './app/router/AppRouter'
export default function App() { return <AuthProvider><AppRouter/></AuthProvider> }
