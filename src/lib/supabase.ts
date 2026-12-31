import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://myzlztbsvugjzbfnypml.supabase.co'
const supabasePublishableKey = 'sb_publishable_c0WHzy4Mdby7Hy2wJcIT4A_nItGwvHo'

export const supabase = createClient(supabaseUrl, supabasePublishableKey)
