CREATE TABLE IF NOT EXISTS catalogs(kind text NOT NULL, code text NOT NULL, name text NOT NULL, active boolean default true, PRIMARY KEY(kind,code));
CREATE TABLE IF NOT EXISTS admins(id serial primary key,email text unique not null,name text not null,hash text not null,role text not null,active boolean default true);
CREATE TABLE IF NOT EXISTS sessions(token text primary key,admin_id int references admins,expires timestamptz not null);
CREATE TABLE IF NOT EXISTS settings(id int primary key, data jsonb not null);
CREATE TABLE IF NOT EXISTS scholarships(id serial primary key,slug text unique not null,title text not null,category text not null,year text not null,publication text not null,open_at timestamptz not null,deadline_at timestamptz not null,result_at timestamptz,published_at timestamptz,closed boolean default false,deleted boolean default false,views int default 0,cloned_from int references scholarships,data jsonb not null,created_at timestamptz default now());
CREATE TABLE IF NOT EXISTS applications(id serial primary key,scholarship_id int not null references scholarships,student_id text not null,email text not null,code text unique not null,token text unique not null,data jsonb not null,status text default 'RECEIVED',note_internal text default '',note_to_student text default '',consent_at timestamptz not null default now(),created_at timestamptz default now(),updated_at timestamptz default now(),unique(scholarship_id,student_id));
CREATE TABLE IF NOT EXISTS files(id serial primary key,scholarship_id int references scholarships,application_id int references applications on delete cascade,field text not null,name text not null,mime text not null,bytes bytea not null);
CREATE TABLE IF NOT EXISTS status_logs(id serial primary key,application_id int references applications on delete cascade,admin_id int references admins,previous text,current text,note text,created_at timestamptz default now());
CREATE TABLE IF NOT EXISTS audit(id serial primary key,admin_id int references admins,action text,entity text,created_at timestamptz default now());
CREATE TABLE IF NOT EXISTS attempts(ip text not null,created_at timestamptz default now());
CREATE TABLE IF NOT EXISTS outbox(id serial primary key,recipient text,subject text,body text,created_at timestamptz default now(),sent_at timestamptz);
CREATE INDEX IF NOT EXISTS applications_lookup ON applications(student_id,email);
CREATE INDEX IF NOT EXISTS scholarship_list ON scholarships(publication,deadline_at);
CREATE TABLE IF NOT EXISTS subscribers(
 id serial PRIMARY KEY,email text UNIQUE NOT NULL,category_codes text[] NOT NULL DEFAULT '{}',
 pending_codes text[],confirmation text UNIQUE,expires timestamptz,unsubscribe_token text UNIQUE,
 created_at timestamptz DEFAULT now()
);
ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS confirmed_at timestamptz;
CREATE TABLE IF NOT EXISTS reminder_logs(
 scholarship_id int REFERENCES scholarships, milestone_days int NOT NULL,
 sent_count int DEFAULT 0, sent_at timestamptz,
 PRIMARY KEY(scholarship_id,milestone_days)
);
ALTER TABLE outbox ADD COLUMN IF NOT EXISTS subscriber_id int REFERENCES subscribers ON DELETE SET NULL;
ALTER TABLE outbox ADD COLUMN IF NOT EXISTS scholarship_id int REFERENCES scholarships;
ALTER TABLE outbox ADD COLUMN IF NOT EXISTS milestone_days int;
ALTER TABLE outbox ADD COLUMN IF NOT EXISTS retry_at timestamptz;
CREATE INDEX IF NOT EXISTS outbox_pending ON outbox(id) WHERE sent_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS mail_once ON outbox(subscriber_id,scholarship_id,milestone_days);
CREATE TABLE IF NOT EXISTS resources(
 id serial PRIMARY KEY,kind text NOT NULL,title text NOT NULL,description text NOT NULL,
 sponsor text,link text,deadline date,category text,year text,published boolean DEFAULT false,
 filename text,document bytea,updated_at timestamptz DEFAULT now()
);


-- Keep historical public results visible. Never derive new public results from internal drafts.
ALTER TABLE applications ADD COLUMN IF NOT EXISTS public_status text;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS public_note text NOT NULL DEFAULT '';
ALTER TABLE applications ADD COLUMN IF NOT EXISTS result_pending boolean NOT NULL DEFAULT false;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS result_notify boolean NOT NULL DEFAULT true;
CREATE TABLE IF NOT EXISTS student_events(
 id serial PRIMARY KEY, application_id int NOT NULL REFERENCES applications ON DELETE CASCADE,
 status text NOT NULL,note text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_events_app ON student_events(application_id,id);
INSERT INTO student_events(application_id,status,note,created_at)
 SELECT id,status,coalesce(note_to_student,''),updated_at FROM applications
 WHERE public_status IS NULL AND (status<>'RECEIVED' OR coalesce(note_to_student,'')<>'');
UPDATE applications SET public_status=status,public_note=coalesce(note_to_student,'') WHERE public_status IS NULL;
ALTER TABLE applications ALTER COLUMN public_status SET DEFAULT 'RECEIVED';
ALTER TABLE applications ALTER COLUMN public_status SET NOT NULL;
ALTER TABLE outbox ADD COLUMN IF NOT EXISTS event_id int REFERENCES student_events ON DELETE CASCADE;
ALTER TABLE outbox ADD COLUMN IF NOT EXISTS channel text;
ALTER TABLE outbox ADD COLUMN IF NOT EXISTS attempts int NOT NULL DEFAULT 0;
ALTER TABLE outbox ADD COLUMN IF NOT EXISTS last_error text;
ALTER TABLE outbox ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;
CREATE INDEX IF NOT EXISTS outbox_events ON outbox(event_id);

-- Undated reference notices stay closed unless FIT intake is explicitly enabled.
CREATE TABLE IF NOT EXISTS scholarship_imports(name text primary key, imported_at timestamptz default now());
ALTER TABLE scholarships ALTER COLUMN open_at DROP NOT NULL, ALTER COLUMN deadline_at DROP NOT NULL;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='scholarships'::regclass AND conname='scholarship_window_v2') THEN
 ALTER TABLE scholarships DROP CONSTRAINT IF EXISTS scholarship_window;
 ALTER TABLE scholarships ADD CONSTRAINT scholarship_window_v2 CHECK (
 (open_at IS NOT NULL AND deadline_at IS NOT NULL)
 OR ((closed IS TRUE OR data @> '{"fit_intake":true}') AND data ? 'source' AND open_at IS NULL AND deadline_at IS NULL));
 END IF;
END $$;

ALTER TABLE admins ADD COLUMN IF NOT EXISTS last_login_at timestamptz;
ALTER TABLE scholarships ADD COLUMN IF NOT EXISTS created_by int REFERENCES admins(id);
ALTER TABLE scholarships ADD COLUMN IF NOT EXISTS updated_at timestamptz;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS ip_address inet;
CREATE TABLE IF NOT EXISTS summary_days(day date PRIMARY KEY);
CREATE INDEX IF NOT EXISTS applications_created ON applications(created_at);
CREATE INDEX IF NOT EXISTS attempts_ip ON attempts(ip);
