import { withdraw } from './withdraw.ts'

Deno.serve(req => withdraw(req, Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!))
