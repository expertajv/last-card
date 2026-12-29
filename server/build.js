// node build.js : packs rules.js and table.js into one file for the Supabase Edge Function called "table"
const fs = require('fs'), rd = f => fs.readFileSync(__dirname + '/' + f, 'utf8'), wrap = f => `(() => { const module = { exports: {} };\n${rd(f)}\nreturn module.exports; })()`;
fs.writeFileSync(__dirname + '/function.js', `// Made by server/build.js from rules.js and server/table.js. Change those, not this.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
const Rules = ${wrap('../rules.js')};
const makeTable = ${wrap('table.js')};
const secure = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const key = (() => { try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default; } catch { return null; } })() || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const sb = createClient(Deno.env.get('SUPABASE_URL'), key, { auth: { persistSession: false, autoRefreshToken: false } });
const rpc = async (f, a) => { const { data, error } = await sb.rpc(f, a); if (error) throw error; return data; };
const db = { load: c => rpc('game_load', { c }), save: (c, old_v, new_state, new_wait, new_status, msgs) => rpc('game_save', { c, old_v, new_state, new_wait, new_status, msgs }) };
const handle = makeTable(Rules, secure);
const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Content-Type': 'application/json' };
const reply = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: H });
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: H });
  try {
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer /i, ''); if (!jwt) return reply({ error: 'Sign in first' }, 401);
    const { data, error } = await sb.auth.getUser(jwt); if (error || !data?.user) return reply({ error: 'Sign in first' }, 401); // the person is whoever Supabase says they are, never what the request claims
    const text = await req.text(); if (text.length > 2000) return reply({ error: 'Too long' }, 413);
    return reply(await handle(db, data.user.id, JSON.parse(text)));
  } catch (e) { if (e?.said) return reply({ error: e.message }); console.error(e); return reply({ error: 'The table had a problem. Try again.' }, 500); }
});
`);
