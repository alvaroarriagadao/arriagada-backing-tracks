import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

export type Track = {
  id: string
  name: string
  file_path: string
  file_url: string
  file_size: number
  duration: number
  format: string
  position: number
  created_at: string
}
