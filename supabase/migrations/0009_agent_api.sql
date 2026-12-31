-- Personal agent API (tools/wolf-agent/PLAN.md).
-- A program on the user's own PC (voice assistant, scripts, …) gets a personal API token from
-- Settings → Personal agent. It calls only the SECURITY DEFINER functions below via PostgREST
-- (POST <supabase-url>/rest/v1/rpc/agent_*, header `apikey: <anon key>`, body {"p_token": "...", ...}).
-- anon never gets table access; the token decides whose data and which scopes.
--
-- Rules:
--  * Tokens are stored only as sha256 hashes (the app shows the token once). Format: wolf_ + 43 base64url chars.
--  * Scopes: 'read' (tree, search, read pages), 'write' (create notebooks / sections / pages).
--  * INSERT ONLY. No function can update, delete, rename, move or overwrite user content – the agent only adds
--    new rows (a note for an existing page = a new sub-page under it). The only UPDATE anywhere is the
--    token's own last_used_at. Every write is logged in agent_activity.
--  * Write rate limit per token (agent_auth): 60 writes / 10 minutes, 300 / day – a looping agent can't flood notes.
--  * Text input is "markdown-lite": `# ` `## ` `### ` headings, `- ` / `* ` bullets, `1. ` numbered items,
--    `- [ ] ` / `- [x] ` checklist items, blank line = new paragraph, single newline = line break.
--    It is converted to TipTap JSON here; derived columns (content_text, tags) are filled the same way
--    analyzeDoc() does (agent text never contains page links or images). The app recomputes everything
--    on the next edit anyway.
--  * Errors: HTTP 401 invalid token, 403 missing scope, 404 not found, 429 rate limit, 400 bad input.
--  * Guests (anonymous users) can't create tokens.

-- ---------------------------------------------------------------- tables
create table if not exists public.agent_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null default '',
  token_hash text not null unique,
  scopes text[] not null default array['read', 'write'],
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.agent_tokens drop constraint if exists agent_tokens_check;
alter table public.agent_tokens add constraint agent_tokens_check check (
  token_hash ~ '^[0-9a-f]{64}$'
  and cardinality(scopes) > 0 and scopes <@ array['read', 'write']
  and char_length(name) <= 100
);
create index if not exists agent_tokens_user_idx on public.agent_tokens (user_id);

-- What the agent did (shown in Settings, kept 90 days).
create table if not exists public.agent_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_id uuid references public.agent_tokens(id) on delete set null,
  action text not null, -- create_notebook | create_section | create_page
  notebook_id uuid references public.notebooks(id) on delete set null,
  section_id uuid references public.sections(id) on delete set null,
  page_id uuid references public.pages(id) on delete set null,
  title text not null default '',
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists agent_activity_user_idx on public.agent_activity (user_id, created_at desc);

alter table public.agent_tokens enable row level security;
alter table public.agent_activity enable row level security;
drop policy if exists own_select on public.agent_tokens;
drop policy if exists own_insert on public.agent_tokens;
drop policy if exists own_delete on public.agent_tokens;
create policy own_select on public.agent_tokens for select to authenticated using (user_id = auth.uid());
create policy own_insert on public.agent_tokens for insert to authenticated
  with check (user_id = auth.uid() and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false));
create policy own_delete on public.agent_tokens for delete to authenticated using (user_id = auth.uid());
drop policy if exists own_rows on public.agent_activity;
create policy own_rows on public.agent_activity for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- The owner (the app) can create, list and revoke tokens; the agent itself never touches these tables.
grant select, insert, delete on public.agent_tokens to authenticated;
grant select, delete on public.agent_activity to authenticated;
grant all on public.agent_tokens, public.agent_activity to service_role;
revoke all on public.agent_tokens, public.agent_activity from anon;

-- ---------------------------------------------------------------- internal helpers (not callable by API roles)

-- Resolve a token to its row; raises when invalid, missing the scope (null = any scope) or over the write
-- rate limit. Records the last use (at most once a minute).
create or replace function public.agent_auth(p_token text, p_scope text)
returns public.agent_tokens language plpgsql security definer set search_path = public as $$
declare t public.agent_tokens;
begin
  if p_token is null or p_token !~ '^wolf_[A-Za-z0-9_-]{43}$' then
    raise exception 'invalid token' using errcode = 'PT401';
  end if;
  select * into t from public.agent_tokens
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if not found then raise exception 'invalid token' using errcode = 'PT401'; end if;
  if p_scope is not null and not (p_scope = any (t.scopes)) then
    raise exception 'token lacks the % scope', p_scope using errcode = 'PT403';
  end if;
  if p_scope = 'write' and (
       (select count(*) from public.agent_activity where token_id = t.id and created_at > now() - interval '10 minutes') >= 60
    or (select count(*) from public.agent_activity where token_id = t.id and created_at > now() - interval '1 day') >= 300) then
    raise exception 'write rate limit reached (60 per 10 minutes, 300 per day)' using errcode = 'PT429';
  end if;
  if t.last_used_at is null or t.last_used_at < now() - interval '1 minute' then
    update public.agent_tokens set last_used_at = now() where id = t.id;
  end if;
  return t;
end $$;

-- Paragraph from consecutive lines (single newlines become hard breaks).
create or replace function public.agent_md_para(p_lines text[])
returns jsonb language plpgsql immutable set search_path = public as $$
declare c jsonb := '[]'::jsonb; i int;
begin
  for i in 1 .. coalesce(array_length(p_lines, 1), 0) loop
    if i > 1 then c := c || jsonb_build_array(jsonb_build_object('type', 'hardBreak')); end if;
    if p_lines[i] <> '' then c := c || jsonb_build_array(jsonb_build_object('type', 'text', 'text', p_lines[i])); end if;
  end loop;
  if c = '[]'::jsonb then return jsonb_build_object('type', 'paragraph'); end if;
  return jsonb_build_object('type', 'paragraph', 'content', c);
end $$;

-- Markdown-lite → { "nodes": [TipTap block nodes], "text": plain text, "tags": [#tags] }.
create or replace function public.agent_md(p_text text)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  nodes jsonb := '[]'::jsonb;
  texts text[] := '{}';
  para text[] := '{}';
  list_kind text := null; -- bulletList | orderedList | taskList
  items jsonb := '[]'::jsonb;
  line text;
  m text[];
  plain text;
  tags text[];
begin
  foreach line in array regexp_split_to_array(replace(coalesce(p_text, ''), E'\r', ''), E'\n') || array[''] loop
    line := rtrim(line);
    m := null;
    -- close an open paragraph unless this line continues it
    if cardinality(para) > 0 and (line = '' or line ~ '^(#{1,3}\s|\s*([-*•]|\d+[.)])\s)') then
      nodes := nodes || jsonb_build_array(public.agent_md_para(para));
      texts := texts || array_to_string(para, E'\n');
      para := '{}';
    end if;
    -- close an open list unless this line is an item of the same kind
    if list_kind is not null and not (
         (list_kind = 'taskList' and line ~ '^\s*[-*]\s+\[[ xX]\]\s')
      or (list_kind = 'bulletList' and line ~ '^\s*[-*•]\s' and line !~ '^\s*[-*]\s+\[[ xX]\]\s')
      or (list_kind = 'orderedList' and line ~ '^\s*\d+[.)]\s')) then
      nodes := nodes || jsonb_build_array(jsonb_build_object('type', list_kind, 'content', items));
      list_kind := null;
      items := '[]'::jsonb;
    end if;

    if line = '' then
      continue;
    end if;

    m := regexp_match(line, '^(#{1,3})\s+(.*)$');
    if m is not null then
      nodes := nodes || jsonb_build_array(jsonb_build_object(
        'type', 'heading', 'attrs', jsonb_build_object('level', length(m[1])),
        'content', case when m[2] = '' then '[]'::jsonb else jsonb_build_array(jsonb_build_object('type', 'text', 'text', m[2])) end));
      texts := texts || m[2];
      continue;
    end if;

    m := regexp_match(line, '^\s*[-*]\s+\[([ xX])\]\s+(.*)$');
    if m is not null then
      list_kind := 'taskList';
      items := items || jsonb_build_array(jsonb_build_object(
        'type', 'taskItem', 'attrs', jsonb_build_object('checked', m[1] <> ' '),
        'content', jsonb_build_array(public.agent_md_para(array[m[2]]))));
      texts := texts || m[2];
      continue;
    end if;

    m := regexp_match(line, '^\s*[-*•]\s+(.*)$');
    if m is not null then
      list_kind := 'bulletList';
      items := items || jsonb_build_array(jsonb_build_object(
        'type', 'listItem', 'content', jsonb_build_array(public.agent_md_para(array[m[1]]))));
      texts := texts || m[1];
      continue;
    end if;

    m := regexp_match(line, '^\s*\d+[.)]\s+(.*)$');
    if m is not null then
      list_kind := 'orderedList';
      items := items || jsonb_build_array(jsonb_build_object(
        'type', 'listItem', 'content', jsonb_build_array(public.agent_md_para(array[m[1]]))));
      texts := texts || m[1];
      continue;
    end if;

    para := para || line;
  end loop;

  plain := array_to_string(texts, E'\n');
  -- same tag rule as analyzeDoc(): "#word" after start / whitespace / "("
  tags := array(select distinct lower(x[2])
                  from regexp_matches(plain, '(^|[[:space:](])#([[:alnum:]][[:alnum:]_-]{0,40})', 'g') x);
  return jsonb_build_object('nodes', nodes, 'text', plain, 'tags', to_jsonb(tags));
end $$;

create or replace function public.agent_check_text(p_text text) returns void
language plpgsql immutable as $$
begin
  if char_length(coalesce(p_text, '')) > 50000 then raise exception 'text too long (max 50000 characters)' using errcode = 'PT400'; end if;
end $$;

revoke all on function public.agent_auth(text, text) from public, anon, authenticated;
revoke all on function public.agent_md_para(text[]) from public, anon, authenticated;
revoke all on function public.agent_md(text) from public, anon, authenticated;
revoke all on function public.agent_check_text(text) from public, anon, authenticated;

-- ---------------------------------------------------------------- API: read

-- Who am I (connection test).
create or replace function public.agent_whoami(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.agent_tokens;
begin
  t := public.agent_auth(p_token, null);
  return jsonb_build_object('token_name', t.name, 'scopes', to_jsonb(t.scopes), 'created_at', t.created_at);
end $$;

-- The whole tree: notebooks › sections › pages (titles + ids, no content).
create or replace function public.agent_context(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.agent_tokens; res jsonb;
begin
  t := public.agent_auth(p_token, 'read');
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', n.id, 'title', n.title, 'kind', n.kind,
           'sections', (
             select coalesce(jsonb_agg(jsonb_build_object(
                      'id', s.id, 'title', s.title, 'role', s.role,
                      'pages', (
                        select coalesce(jsonb_agg(jsonb_build_object(
                                 'id', p.id, 'title', p.title, 'parent_id', p.parent_id, 'tags', to_jsonb(p.tags),
                                 'created_at', p.created_at, 'updated_at', p.updated_at)
                               order by p.position, p.created_at), '[]'::jsonb)
                          from public.pages p
                         where p.section_id = s.id and p.deleted_at is null))
                    order by s.position, s.created_at), '[]'::jsonb)
               from public.sections s
              where s.notebook_id = n.id and s.deleted_at is null))
         order by n.position, n.created_at), '[]'::jsonb)
    into res
    from public.notebooks n
   where n.user_id = t.user_id and n.deleted_at is null;
  return jsonb_build_object('notebooks', res);
end $$;

-- Full-text search over titles and text (same matching as search_pages), with a plain-text snippet.
create or replace function public.agent_search(p_token text, p_query text, p_limit int default 10)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.agent_tokens; res jsonb;
begin
  t := public.agent_auth(p_token, 'read');
  with terms as (
    select string_agg(quote_literal(w) || ':*', ' & ') as tsq
      from regexp_split_to_table(lower(trim(coalesce(p_query, ''))), '\s+') w
     where w <> ''
  ), query as (
    select to_tsquery('simple', tsq) as tq from terms where tsq is not null
  ), hits as (
    select p.id, p.title, n.title as notebook, s.title as section, p.updated_at,
           ts_headline('simple', p.content_text, query.tq,
             'MaxWords=30, MinWords=10, StartSel=«, StopSel=», MaxFragments=2') as snippet,
           ts_rank(p.fts, query.tq) as rank
      from public.pages p
      join public.sections s on s.id = p.section_id
      join public.notebooks n on n.id = s.notebook_id
     cross join query
     where p.user_id = t.user_id
       and p.deleted_at is null and s.deleted_at is null and n.deleted_at is null
       and (p.fts @@ query.tq or p.title ilike '%' || trim(p_query) || '%')
     order by rank desc, p.updated_at desc
     limit least(greatest(coalesce(p_limit, 10), 1), 50)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'title', title, 'notebook', notebook, 'section', section,
           'snippet', snippet, 'updated_at', updated_at) order by rank desc, updated_at desc), '[]'::jsonb)
    into res from hits;
  return res;
end $$;

-- One page as plain text (what the editor shows, without formatting).
create or replace function public.agent_read_page(p_token text, p_page_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.agent_tokens; res jsonb;
begin
  t := public.agent_auth(p_token, 'read');
  select jsonb_build_object(
           'id', p.id, 'title', p.title, 'notebook', n.title, 'notebook_id', n.id,
           'section', s.title, 'section_id', s.id, 'parent_id', p.parent_id,
           'tags', to_jsonb(p.tags), 'text', left(p.content_text, 100000),
           'created_at', p.created_at, 'updated_at', p.updated_at)
    into res
    from public.pages p
    join public.sections s on s.id = p.section_id
    join public.notebooks n on n.id = s.notebook_id
   where p.id = p_page_id and p.user_id = t.user_id
     and p.deleted_at is null and s.deleted_at is null and n.deleted_at is null;
  if res is null then raise exception 'page not found' using errcode = 'PT404'; end if;
  return res;
end $$;

-- ---------------------------------------------------------------- API: write (insert only)

create or replace function public.agent_create_notebook(p_token text, p_title text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.agent_tokens; nid uuid; v_title text := left(coalesce(nullif(trim(p_title), ''), 'Notebook'), 200);
begin
  t := public.agent_auth(p_token, 'write');
  insert into public.notebooks (user_id, title, position)
  values (t.user_id, v_title,
          coalesce((select max(position) + 1 from public.notebooks where user_id = t.user_id and deleted_at is null), 0))
  returning id into nid;
  insert into public.agent_activity (user_id, token_id, action, notebook_id, title)
  values (t.user_id, t.id, 'create_notebook', nid, v_title);
  return jsonb_build_object('id', nid, 'title', v_title, 'url', '/n/' || nid);
end $$;

create or replace function public.agent_create_section(p_token text, p_notebook_id uuid, p_title text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.agent_tokens; sid uuid; v_title text := left(coalesce(nullif(trim(p_title), ''), 'Section'), 200);
begin
  t := public.agent_auth(p_token, 'write');
  if not exists (select 1 from public.notebooks
                  where id = p_notebook_id and user_id = t.user_id and deleted_at is null) then
    raise exception 'notebook not found' using errcode = 'PT404';
  end if;
  insert into public.sections (user_id, notebook_id, title, position)
  values (t.user_id, p_notebook_id, v_title,
          coalesce((select max(position) + 1 from public.sections where notebook_id = p_notebook_id and deleted_at is null), 0))
  returning id into sid;
  insert into public.agent_activity (user_id, token_id, action, notebook_id, section_id, title)
  values (t.user_id, t.id, 'create_section', p_notebook_id, sid, v_title);
  return jsonb_build_object('id', sid, 'title', v_title, 'url', '/s/' || sid);
end $$;

create or replace function public.agent_create_page(
  p_token text, p_section_id uuid, p_title text, p_text text default '', p_parent_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t public.agent_tokens;
  pid uuid;
  nb uuid;
  md jsonb;
  v_title text := left(coalesce(trim(p_title), ''), 200);
  doc jsonb;
begin
  t := public.agent_auth(p_token, 'write');
  perform public.agent_check_text(p_text);
  select s.notebook_id into nb
    from public.sections s join public.notebooks n on n.id = s.notebook_id
   where s.id = p_section_id and s.user_id = t.user_id and s.deleted_at is null and n.deleted_at is null;
  if nb is null then raise exception 'section not found' using errcode = 'PT404'; end if;
  if p_parent_id is not null and not exists (
       select 1 from public.pages where id = p_parent_id and section_id = p_section_id and deleted_at is null) then
    raise exception 'parent page not found in this section' using errcode = 'PT404';
  end if;
  md := public.agent_md(p_text);
  doc := jsonb_build_object('type', 'doc', 'content',
           case when md -> 'nodes' = '[]'::jsonb then jsonb_build_array(jsonb_build_object('type', 'paragraph'))
                else md -> 'nodes' end);
  insert into public.pages (user_id, section_id, parent_id, title, content, content_text, tags, position)
  values (t.user_id, p_section_id, p_parent_id, v_title, doc, md ->> 'text',
          array(select jsonb_array_elements_text(md -> 'tags')),
          coalesce((select max(position) + 1 from public.pages
                     where section_id = p_section_id and parent_id is not distinct from p_parent_id
                       and deleted_at is null), 0))
  returning id into pid;
  insert into public.agent_activity (user_id, token_id, action, notebook_id, section_id, page_id, title, detail)
  values (t.user_id, t.id, 'create_page', nb, p_section_id, pid, v_title, left(md ->> 'text', 300));
  return jsonb_build_object('id', pid, 'title', v_title, 'url', '/p/' || pid);
end $$;

-- ---------------------------------------------------------------- grants for the API functions
do $$
declare f text;
begin
  foreach f in array array[
    'agent_whoami(text)',
    'agent_context(text)',
    'agent_search(text, text, int)',
    'agent_read_page(text, uuid)',
    'agent_create_notebook(text, text)',
    'agent_create_section(text, uuid, text)',
    'agent_create_page(text, uuid, text, text, uuid)'
  ] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------- housekeeping: activity older than 90 days
select cron.unschedule(jobid) from cron.job where jobname = 'wolf-notes-purge-agent-activity';
select cron.schedule('wolf-notes-purge-agent-activity', '30 2 * * *',
  $$delete from public.agent_activity where created_at < now() - interval '90 days'$$);
