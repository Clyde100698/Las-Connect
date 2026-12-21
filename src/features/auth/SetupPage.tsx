import { PublicFrame } from '../../components/Layout'
import { Card } from '../../components/ui'

export function SetupPage() {
  return (
    <PublicFrame>
      <Card>
        <h1 className="text-2xl font-bold">Setup needed</h1>
        <p className="mt-2">This app is not connected to its database yet.</p>
        <ol className="mt-4 list-decimal space-y-2 pl-5">
          <li>Copy <code>.env.example</code> to <code>.env</code>.</li>
          <li>Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> from Supabase: the project URL and the publishable key.</li>
          <li>Restart the app. On a hosting service, add the same two values as environment variables and deploy again.</li>
        </ol>
        <p className="mt-4 text-muted">The README has the full setup steps.</p>
      </Card>
    </PublicFrame>
  )
}
