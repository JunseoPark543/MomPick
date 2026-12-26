// 임시 메모리 DB에서만 동작한다. 실제 Supabase나 Docker 주소를 읽지 않는다.
// PGlite 설치 경로는 docs/LAUNCH_CHECK.md 참고. Auth와 Storage는 시험용 최소 구조다.
const { PGlite } = require('@electric-sql/pglite');
const fs=require('fs');
(async()=>{
 const db=new PGlite();
 const exec = async (sql, file) => {
   try {
     await db.exec(sql);
   } catch (error) {
     console.error(file, error.message, error.position);
     throw error;
   }
 };
 await exec(`
 create role anon; create role authenticated; create role service_role bypassrls; create role supabase_admin;
 create schema auth; create schema storage; create schema extensions; create publication supabase_realtime;
 create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, created_at timestamptz default now(),email_confirmed_at timestamptz);
 create table auth.mfa_factors(id uuid, user_id uuid, status text, factor_type text);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}')$$;
 create function auth.role() returns text language sql stable as $$select current_user::text$$;
 grant usage on schema auth,storage to anon,authenticated;
 create table storage.buckets (id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects (bucket_id text,name text,owner uuid,owner_id text);
 alter table storage.objects enable row level security;
 create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
 alter default privileges revoke execute on functions from public;
 `,'schema');
 for(const f of fs.readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')&&!f.includes('instagram')).sort()){
    await exec(fs.readFileSync('supabase/migrations/'+f,'utf8'),f);
 }
 console.log('Applied local non-Instagram migrations');
 for(const f of fs.readdirSync('scripts').filter(f=>f.startsWith('check-trust-')&&f.endsWith('.sql')).sort()){
   await exec(fs.readFileSync('scripts/'+f,'utf8'),f);console.log('PASS',f)
 }
 await db.close()
})().catch(e=>{console.error(e.where?.slice(-260));process.exitCode=1})
