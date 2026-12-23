CREATE TABLE users(
  id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL CHECK(length(first_name) BETWEEN 2 AND 24),
  birth_year INTEGER, gender TEXT CHECK(gender IN('f','m')),
  job TEXT, neighborhood TEXT, photo_id TEXT,
  levels TEXT NOT NULL DEFAULT '{}',
  free_days TEXT NOT NULL DEFAULT '[]',
  places TEXT NOT NULL DEFAULT '[]',
  answers TEXT NOT NULL DEFAULT '[null,null,null]',
  interests TEXT NOT NULL DEFAULT '[]',
  terms_version TEXT NOT NULL, terms_at INTEGER NOT NULL,
  is_operator INTEGER NOT NULL DEFAULT 0,
  news_seen_id INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, closed_at INTEGER, erased_at INTEGER,
  CHECK(erased_at IS NOT NULL OR (birth_year IS NOT NULL AND gender IS NOT NULL)));

CREATE TABLE invite_codes(
  id TEXT PRIMARY KEY, code_hash TEXT NOT NULL UNIQUE,
  issued_to TEXT, user_id TEXT REFERENCES users(id),
  created_at INTEGER NOT NULL, void_at INTEGER);
CREATE UNIQUE INDEX one_live_code ON invite_codes(user_id) WHERE void_at IS NULL AND user_id IS NOT NULL;

CREATE TABLE sessions(
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  code_id TEXT NOT NULL REFERENCES invite_codes(id),
  created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL);

CREATE TABLE plans(
  id TEXT PRIMARY KEY,
  host_id TEXT NOT NULL REFERENCES users(id),
  activity TEXT NOT NULL CHECK(activity IN('hike','walk','run')),
  place_id TEXT NOT NULL,
  meet_text TEXT NOT NULL CHECK(length(meet_text) BETWEEN 3 AND 120),
  starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL,
  level INTEGER NOT NULL CHECK(level BETWEEN 1 AND 3),
  ascent_m INTEGER, distance_km REAL,
  capacity INTEGER NOT NULL CHECK(capacity BETWEEN 1 AND 100),
  approved_capacity INTEGER NOT NULL DEFAULT 10,
  wanted_capacity INTEGER CHECK(wanted_capacity BETWEEN 11 AND 100),
  auto_accept INTEGER NOT NULL DEFAULT 0,
  women_only INTEGER NOT NULL DEFAULT 0,
  shared_cost INTEGER NOT NULL DEFAULT 0 CHECK(shared_cost BETWEEN 0 AND 20000),
  needs TEXT NOT NULL DEFAULT '[]',
  note TEXT NOT NULL DEFAULT '' CHECK(length(note)<=300),
  safety_ack_at INTEGER,
  review TEXT CHECK(review IN('waiting','returned')), review_note TEXT, review_due_at INTEGER,
  published_at INTEGER,
  cancelled_at INTEGER, cancel_reason TEXT CHECK(cancel_reason IN('weather','cannot_come','too_few','operator')),
  ended_at INTEGER, ended_by TEXT CHECK(ended_by IN('host','auto')),
  chat_notice_at INTEGER, chat_purged_at INTEGER,
  created_at INTEGER NOT NULL,
  CHECK(ends_at>starts_at AND (ends_at+12600)/86400=(starts_at+12600)/86400),
  CHECK((activity='hike' AND ascent_m IS NOT NULL AND ascent_m>=0)
    OR (activity<>'hike' AND distance_km IS NOT NULL AND distance_km>0)),
  CHECK(auto_accept=0 OR capacity>10 OR wanted_capacity IS NOT NULL),
  CHECK(published_at IS NULL OR capacity<=approved_capacity),
  CHECK((cancelled_at IS NULL)=(cancel_reason IS NULL)),
  CHECK(ended_at IS NULL OR (cancelled_at IS NULL AND ended_at>=starts_at)));

CREATE TABLE requests(
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL REFERENCES plans(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  via TEXT NOT NULL DEFAULT 'request' CHECK(via IN('request','invite')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN('pending','accepted','rejected','removed',
    'withdrawn','left','expired','full','blocked','time_conflict','closed')),
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
  remind_at INTEGER NOT NULL, reminded_at INTEGER, decided_at INTEGER);
CREATE UNIQUE INDEX one_active_request ON requests(plan_id,user_id) WHERE status IN('pending','accepted');
CREATE INDEX requests_by_user ON requests(user_id,created_at);

CREATE TABLE time_conflicts(
  plan_id TEXT NOT NULL REFERENCES plans(id), user_id TEXT NOT NULL REFERENCES users(id),
  other_plan_id TEXT NOT NULL REFERENCES plans(id), decide_by INTEGER NOT NULL,
  PRIMARY KEY(plan_id,user_id,other_plan_id));

CREATE TABLE invitations(
  id TEXT PRIMARY KEY, plan_id TEXT NOT NULL REFERENCES plans(id),
  from_id TEXT NOT NULL REFERENCES users(id), to_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN('pending','accepted','declined','closed')),
  created_at INTEGER NOT NULL, decided_at INTEGER);
CREATE UNIQUE INDEX one_live_invite ON invitations(plan_id,from_id,to_id) WHERE status='pending';

CREATE TABLE companions(
  id TEXT PRIMARY KEY,
  user_a TEXT NOT NULL REFERENCES users(id), user_b TEXT NOT NULL REFERENCES users(id),
  a_yes_at INTEGER, b_yes_at INTEGER, a_no_at INTEGER, b_no_at INTEGER,
  UNIQUE(user_a,user_b), CHECK(user_a<user_b));

CREATE TABLE messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_id TEXT REFERENCES plans(id),
  request_id TEXT REFERENCES requests(id),
  companion_id TEXT REFERENCES companions(id),
  author_id TEXT REFERENCES users(id),
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 400),
  client_id TEXT, created_at INTEGER NOT NULL,
  UNIQUE(author_id,client_id),
  CHECK((plan_id IS NOT NULL)+(request_id IS NOT NULL)+(companion_id IS NOT NULL)=1));

CREATE TABLE no_shows(
  id TEXT PRIMARY KEY, plan_id TEXT NOT NULL REFERENCES plans(id),
  absent_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN('open','confirmed','denied')),
  created_at INTEGER NOT NULL, answer_by INTEGER NOT NULL, UNIQUE(plan_id,absent_id));
CREATE TABLE no_show_claims(
  no_show_id TEXT NOT NULL REFERENCES no_shows(id), by_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL, PRIMARY KEY(no_show_id,by_id));

CREATE TABLE ratings(
  id TEXT PRIMARY KEY, plan_id TEXT NOT NULL REFERENCES plans(id),
  rater_id TEXT NOT NULL REFERENCES users(id), ratee_id TEXT NOT NULL REFERENCES users(id),
  stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '' CHECK(length(comment)<=500),
  created_at INTEGER NOT NULL, UNIQUE(plan_id,rater_id,ratee_id), CHECK(rater_id<>ratee_id));

CREATE TABLE media(
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id),
  plan_id TEXT REFERENCES plans(id),
  kind TEXT NOT NULL CHECK(kind IN('profile','route','photo','story')),
  audience TEXT CHECK(audience IN('members','all')),
  file TEXT NOT NULL, created_at INTEGER NOT NULL,
  removed_at INTEGER, removed_by TEXT REFERENCES users(id),
  CHECK((kind='profile')=(plan_id IS NULL)),
  CHECK((kind IN('photo','story'))=(audience IS NOT NULL)));

CREATE TABLE blocks(
  blocker_id TEXT NOT NULL REFERENCES users(id), blocked_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL, PRIMARY KEY(blocker_id,blocked_id), CHECK(blocker_id<>blocked_id));
CREATE TABLE reports(
  id TEXT PRIMARY KEY, reporter_id TEXT NOT NULL REFERENCES users(id),
  about_id TEXT NOT NULL REFERENCES users(id), plan_id TEXT REFERENCES plans(id),
  reason TEXT NOT NULL CHECK(reason IN('harassment','dangerous','fake','no_show','other')),
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN('open','handled','dismissed')),
  created_at INTEGER NOT NULL, due_at INTEGER NOT NULL, resolved_at INTEGER,
  CHECK(reporter_id<>about_id), CHECK(reason<>'other' OR length(trim(body))>0));

CREATE TABLE events(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id),
  type TEXT NOT NULL, plan_id TEXT, ref_id TEXT, title TEXT, created_at INTEGER NOT NULL);
CREATE INDEX events_by_user ON events(user_id,id);
CREATE TABLE cap_hits(
  user_id TEXT NOT NULL REFERENCES users(id), cap TEXT NOT NULL CHECK(cap IN('requests','messages')),
  created_at INTEGER NOT NULL);
CREATE TABLE operator_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT, operator_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL, target_id TEXT, note TEXT, created_at INTEGER NOT NULL);

CREATE VIEW members AS
  SELECT id plan_id, host_id user_id, 'host' role FROM plans
  UNION ALL SELECT plan_id, user_id, 'companion' FROM requests WHERE status='accepted';

CREATE VIEW attended AS
  SELECT m.plan_id, m.user_id, m.role FROM members m JOIN plans p ON p.id=m.plan_id
  WHERE p.ended_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM no_shows n
    WHERE n.plan_id=m.plan_id AND n.absent_id=m.user_id AND n.status='confirmed');

CREATE VIEW busy AS
  SELECT host_id user_id, id plan_id, starts_at, min(ends_at,coalesce(ended_at,ends_at)) ends_at
  FROM plans WHERE cancelled_at IS NULL
  UNION ALL
  SELECT r.user_id, p.id, p.starts_at, min(p.ends_at,coalesce(p.ended_at,p.ends_at))
  FROM requests r JOIN plans p ON p.id=r.plan_id
  WHERE r.status IN('pending','accepted') AND p.cancelled_at IS NULL;

CREATE VIEW blocked_pairs AS
  SELECT blocker_id x, blocked_id y FROM blocks UNION SELECT blocked_id, blocker_id FROM blocks;

CREATE VIEW limited AS
  SELECT about_id user_id, count(DISTINCT reporter_id) reporters FROM reports
  WHERE status='open' AND reason IN('harassment','dangerous') GROUP BY about_id;

CREATE VIEW ratings_due AS
  SELECT a.*, CASE WHEN b.id IS NULL THEN p.ended_at+259200 ELSE max(a.created_at,b.created_at) END reveal_at
  FROM ratings a JOIN plans p ON p.id=a.plan_id
  LEFT JOIN ratings b ON b.plan_id=a.plan_id AND b.rater_id=a.ratee_id AND b.ratee_id=a.rater_id
  WHERE NOT EXISTS(SELECT 1 FROM no_shows n LEFT JOIN no_show_claims c ON c.no_show_id=n.id
    WHERE n.plan_id=a.plan_id AND n.absent_id IN(a.rater_id,a.ratee_id)
      AND (n.status='confirmed' OR (n.status='open' AND c.by_id IN(a.rater_id,a.ratee_id))));

CREATE VIEW media_window AS
  SELECT m.*, p.women_only, m.created_at members_from,
    CASE WHEN m.kind='story' THEN m.created_at+172800 END members_until,
    CASE WHEN m.audience='all' AND p.ended_at IS NOT NULL THEN max(m.created_at,p.ended_at) END all_from,
    CASE WHEN m.kind='story' AND m.audience='all' AND p.ended_at IS NOT NULL
      THEN max(m.created_at,p.ended_at)+172800 END all_until
  FROM media m JOIN plans p ON p.id=m.plan_id
  WHERE m.removed_at IS NULL AND m.kind IN('photo','story');

CREATE TRIGGER plan_new BEFORE INSERT ON plans BEGIN
  SELECT RAISE(ABORT,'not_allowed_now') WHERE EXISTS(SELECT 1 FROM limited WHERE user_id=NEW.host_id);
  SELECT RAISE(ABORT,'women_only') WHERE NEW.women_only=1 AND (SELECT gender FROM users WHERE id=NEW.host_id)<>'f';
  SELECT RAISE(ABORT,'overlap') WHERE EXISTS(SELECT 1 FROM busy b WHERE b.user_id=NEW.host_id
    AND b.starts_at<NEW.ends_at AND b.ends_at>NEW.starts_at);
END;
CREATE TRIGGER plan_time BEFORE UPDATE OF starts_at,ends_at ON plans BEGIN
  SELECT RAISE(ABORT,'overlap') WHERE EXISTS(SELECT 1 FROM busy b WHERE b.user_id=NEW.host_id
    AND b.plan_id<>NEW.id AND b.starts_at<NEW.ends_at AND b.ends_at>NEW.starts_at);
END;
CREATE TRIGGER plan_fixed BEFORE UPDATE ON plans
WHEN NEW.activity<>OLD.activity OR NEW.place_id<>OLD.place_id OR NEW.host_id<>OLD.host_id OR NEW.women_only<>OLD.women_only
BEGIN SELECT RAISE(ABORT,'fixed_field'); END;
CREATE TRIGGER plan_capacity BEFORE UPDATE OF capacity ON plans
WHEN NEW.capacity<(SELECT count(*) FROM requests WHERE plan_id=NEW.id AND status='accepted')
BEGIN SELECT RAISE(ABORT,'below_members'); END;

CREATE TRIGGER request_new BEFORE INSERT ON requests BEGIN
  SELECT RAISE(ABORT,'must_be_pending') WHERE NEW.status<>'pending';
  SELECT RAISE(ABORT,'not_found') WHERE EXISTS(SELECT 1 FROM plans p JOIN users u ON u.id=NEW.user_id
    WHERE p.id=NEW.plan_id AND (p.published_at IS NULL OR p.host_id=u.id OR (p.women_only=1 AND u.gender<>'f')
      OR EXISTS(SELECT 1 FROM blocked_pairs WHERE x=p.host_id AND y=u.id)));
  SELECT RAISE(ABORT,'closed') WHERE EXISTS(SELECT 1 FROM plans WHERE id=NEW.plan_id
    AND (cancelled_at IS NOT NULL OR ended_at IS NOT NULL OR starts_at<=NEW.created_at));
  SELECT RAISE(ABORT,'not_taking') WHERE EXISTS(SELECT 1 FROM plans p JOIN limited l ON l.user_id=p.host_id WHERE p.id=NEW.plan_id);
  SELECT RAISE(ABORT,'refused_before') WHERE NEW.via='request' AND EXISTS(SELECT 1 FROM requests
    WHERE plan_id=NEW.plan_id AND user_id=NEW.user_id AND status IN('rejected','removed'));
  SELECT RAISE(ABORT,'full') WHERE (SELECT count(*) FROM requests WHERE plan_id=NEW.plan_id AND status='accepted')
    >=(SELECT capacity FROM plans WHERE id=NEW.plan_id);
  SELECT RAISE(ABORT,'overlap') WHERE EXISTS(SELECT 1 FROM plans p JOIN busy b ON b.user_id=NEW.user_id
    WHERE p.id=NEW.plan_id AND b.plan_id<>p.id AND b.starts_at<p.ends_at AND b.ends_at>p.starts_at);
  SELECT RAISE(ABORT,'weekly_cap') WHERE NEW.via='request' AND (SELECT count(*) FROM requests
    WHERE user_id=NEW.user_id AND via='request' AND status<>'expired' AND created_at>NEW.created_at-604800)>=10;
END;
CREATE TRIGGER request_accept BEFORE UPDATE OF status ON requests WHEN NEW.status='accepted' BEGIN
  SELECT RAISE(ABORT,'not_pending') WHERE OLD.status<>'pending';
  SELECT RAISE(ABORT,'expired') WHERE NEW.decided_at IS NULL OR NEW.decided_at>=OLD.expires_at;
  SELECT RAISE(ABORT,'full') WHERE (SELECT count(*) FROM requests WHERE plan_id=NEW.plan_id AND status='accepted')
    >=(SELECT capacity FROM plans WHERE id=NEW.plan_id);
  SELECT RAISE(ABORT,'overlap') WHERE EXISTS(SELECT 1 FROM plans p JOIN busy b ON b.user_id=NEW.user_id
    WHERE p.id=NEW.plan_id AND b.plan_id<>p.id AND b.starts_at<p.ends_at AND b.ends_at>p.starts_at);
END;
CREATE TRIGGER request_final BEFORE UPDATE OF status ON requests
WHEN OLD.status NOT IN('pending','accepted') BEGIN SELECT RAISE(ABORT,'not_pending'); END;

CREATE TRIGGER message_in_request BEFORE INSERT ON messages WHEN NEW.request_id IS NOT NULL BEGIN
  SELECT RAISE(ABORT,'read_only') WHERE (SELECT status FROM requests WHERE id=NEW.request_id)<>'pending';
  SELECT RAISE(ABORT,'message_cap') WHERE (SELECT count(*) FROM messages
    WHERE request_id=NEW.request_id AND author_id=NEW.author_id)>=5;
END;

CREATE TRIGGER companion_new BEFORE INSERT ON companions
WHEN NOT EXISTS(SELECT 1 FROM attended a JOIN attended b ON b.plan_id=a.plan_id
  WHERE a.user_id=NEW.user_a AND b.user_id=NEW.user_b)
BEGIN SELECT RAISE(ABORT,'never_met'); END;

CREATE TRIGGER no_show_new BEFORE INSERT ON no_shows
WHEN NOT EXISTS(SELECT 1 FROM plans p JOIN members m ON m.plan_id=p.id AND m.user_id=NEW.absent_id
  WHERE p.id=NEW.plan_id AND p.cancelled_at IS NULL AND NEW.created_at>=p.starts_at
    AND (p.ended_at IS NULL OR NEW.created_at<=p.ended_at+86400))
BEGIN SELECT RAISE(ABORT,'not_now'); END;

CREATE TRIGGER rating_new BEFORE INSERT ON ratings BEGIN
  SELECT RAISE(ABORT,'not_now') WHERE NOT EXISTS(SELECT 1 FROM plans WHERE id=NEW.plan_id
    AND ended_at IS NOT NULL AND NEW.created_at BETWEEN ended_at AND ended_at+259200);
  SELECT RAISE(ABORT,'not_pair') WHERE NOT EXISTS(SELECT 1 FROM attended a JOIN attended b ON b.plan_id=a.plan_id
    WHERE a.plan_id=NEW.plan_id AND a.user_id=NEW.rater_id AND b.user_id=NEW.ratee_id AND a.role<>b.role);
  SELECT RAISE(ABORT,'not_pair') WHERE EXISTS(SELECT 1 FROM blocked_pairs WHERE x=NEW.rater_id AND y=NEW.ratee_id);
  SELECT RAISE(ABORT,'no_show_open') WHERE EXISTS(SELECT 1 FROM no_shows n JOIN no_show_claims c ON c.no_show_id=n.id
    WHERE n.plan_id=NEW.plan_id AND n.status='open'
      AND ((n.absent_id=NEW.rater_id AND c.by_id=NEW.ratee_id) OR (n.absent_id=NEW.ratee_id AND c.by_id=NEW.rater_id)));
END;
