import type { Api } from './api'
import { demoApi } from './demo'
import { supabaseApi } from './supabase'

export const DEMO = import.meta.env.VITE_DEMO === '1'
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
if (!DEMO && !(url && key)) throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (see .env.example)')

export const api: Api = DEMO ? demoApi() : supabaseApi(url!, key!)
