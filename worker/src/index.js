// lamplit 의료진 공간 API (Cloudflare Workers + D1)
// 로그인한, 관리자가 승인한 의사만 의료진 라운지·삭감 사례 글을 읽고 쓸 수 있다.
// 세션은 쿠키 대신 Authorization: Bearer 토큰 (lamplit.kr ↔ workers.dev 가 서로 다른 사이트라서).

const ORIGINS = ["https://lamplit.kr", "https://www.lamplit.kr", "http://localhost:8000", "http://127.0.0.1:8000"];
const BOARDS = ["lounge", "cut"];
const DAY = 86400;
const SESSION_DAYS = 30;
const PBKDF2_ITER = 100000; // Workers 상한

const now = () => Math.floor(Date.now() / 1000);
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const rand = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));

async function hashPw(pw, salt) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: PBKDF2_ITER }, key, 256);
  return hex(bits);
}

function same(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}
const bad = (msg) => { throw new HttpError(400, msg); };

function str(v, name, min, max) {
  if (typeof v !== "string") bad(`${name}을(를) 입력해 주세요.`);
  v = v.trim();
  if (v.length < min) bad(`${name}을(를) 입력해 주세요.`);
  if (v.length > max) bad(`${name}이(가) 너무 깁니다 (최대 ${max}자).`);
  return v;
}

function cors(req) {
  const o = req.headers.get("Origin") || "";
  const h = {
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Authorization,Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  // 메디스캔 프로 확장(급여체크 탭)의 로그인. 쿠키를 쓰지 않고 토큰을 직접 붙여야 하므로 확장 주소를 허용해도 남의 로그인은 쓸 수 없다.
  // 크롬·엣지 스토어 판과 시험용(압축 해제) 판은 주소가 서로 달라 확장 주소 전체를 받는다.
  if (ORIGINS.includes(o) || /^chrome-extension:\/\/[a-p]{32}$/.test(o)) h["Access-Control-Allow-Origin"] = o;
  return h;
}

function json(req, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors(req) },
  });
}

async function body(req) {
  try { return await req.json(); } catch { bad("잘못된 요청입니다."); }
}

// ---------- 세션 ----------
async function currentUser(req, env) {
  const m = (req.headers.get("Authorization") || "").match(/^Bearer ([0-9a-f]{64})$/);
  if (!m) return null;
  const th = await sha256(m[1]);
  const u = await env.DB.prepare(
    "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?"
  ).bind(th, now()).first();
  return u ? { ...u, _th: th } : null;
}

async function need(req, env, { approved = true, admin = false } = {}) {
  const u = await currentUser(req, env);
  if (!u) throw new HttpError(401, "로그인이 필요합니다.");
  if (approved && u.status !== "approved") throw new HttpError(403, "아직 승인 전입니다. 승인되면 들어올 수 있어요.");
  if (admin && u.role !== "admin") throw new HttpError(403, "관리자만 할 수 있습니다.");
  return u;
}

const me = (u) => ({ id: u.id, email: u.email, name: u.name, nick: u.nick, org: u.org, specialty: u.specialty, status: u.status, role: u.role });

async function tooMany(env, key) {
  const r = await env.DB.prepare("SELECT n, until FROM login_fail WHERE key=?").bind(key).first();
  return r && r.n >= 5 && r.until > now();
}
async function failed(env, key) {
  await env.DB.prepare(
    "INSERT INTO login_fail(key,n,until) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET n=CASE WHEN until<? THEN 1 ELSE n+1 END, until=?"
  ).bind(key, now() + 900, now(), now() + 900).run();
}

// ---------- 처리 ----------
async function signup(req, env) {
  const b = await body(req);
  const email = str(b.email, "이메일", 5, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) bad("이메일 형식을 확인해 주세요.");
  const pw = typeof b.password === "string" ? b.password : "";
  if (pw.length < 8 || pw.length > 200) bad("비밀번호는 8자 이상으로 정해 주세요.");
  const name = str(b.name, "이름", 2, 30);
  const nick = str(b.nick, "활동 이름", 2, 20);
  const license = str(b.license, "면허번호", 3, 12).replace(/\D/g, "");
  if (license.length < 3) bad("면허번호는 숫자로 입력해 주세요.");
  const org = str(b.org, "근무 기관", 2, 60);
  const specialty = typeof b.specialty === "string" ? b.specialty.trim().slice(0, 30) : "";
  if (b.agree !== true) bad("개인정보 수집·이용에 동의해 주세요.");
  const ex = await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first();
  if (ex) bad("이미 신청한 이메일입니다. 로그인해 주세요.");
  const salt = rand(16);
  await env.DB.prepare(
    "INSERT INTO users(email,pw_hash,pw_salt,name,nick,license_no,org,specialty,created_at) VALUES(?,?,?,?,?,?,?,?,?)"
  ).bind(email, await hashPw(pw, salt), salt, name, nick, license, org, specialty, now()).run();
  return json(req, { ok: true });
}

async function login(req, env) {
  const b = await body(req);
  const email = (typeof b.email === "string" ? b.email : "").trim().toLowerCase();
  const pw = typeof b.password === "string" ? b.password : "";
  const ip = req.headers.get("CF-Connecting-IP") || "";
  if ((await tooMany(env, "e:" + email)) || (ip && (await tooMany(env, "i:" + ip))))
    throw new HttpError(429, "로그인 시도가 너무 많습니다. 15분 뒤에 다시 해 주세요.");
  const u = await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(email).first();
  const ok = u && same(await hashPw(pw, u.pw_salt), u.pw_hash);
  if (!ok) {
    await failed(env, "e:" + email);
    if (ip) await failed(env, "i:" + ip);
    throw new HttpError(401, "이메일 또는 비밀번호가 맞지 않습니다.");
  }
  if (u.status === "rejected") throw new HttpError(403, "가입 신청이 승인되지 않았습니다.");
  const token = rand(32);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires_at<?").bind(now()),
    env.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await sha256(token), u.id, now() + SESSION_DAYS * DAY),
    env.DB.prepare("DELETE FROM login_fail WHERE key=?").bind("e:" + email),
  ]);
  return json(req, { token, user: me(u) });
}

async function logout(req, env) {
  const u = await currentUser(req, env);
  if (u) await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(u._th).run();
  return json(req, { ok: true });
}

async function withdraw(req, env) {
  const u = await need(req, env, { approved: false });
  const b = await body(req);
  if (!same(await hashPw(typeof b.password === "string" ? b.password : "", u.pw_salt), u.pw_hash))
    throw new HttpError(401, "비밀번호가 맞지 않습니다.");
  // 글은 '탈퇴한 회원'으로 남기고 개인정보는 지운다.
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(u.id),
    env.DB.prepare(
      "UPDATE users SET email=?, pw_hash='', pw_salt='', name='', nick='탈퇴한 회원', license_no='', org='', specialty='', status='rejected', note='withdrawn' WHERE id=?"
    ).bind(`deleted-${u.id}-${rand(4)}`, u.id),
  ]);
  return json(req, { ok: true });
}

async function changePw(req, env) {
  const u = await need(req, env, { approved: false });
  const b = await body(req);
  if (!same(await hashPw(typeof b.old === "string" ? b.old : "", u.pw_salt), u.pw_hash))
    throw new HttpError(401, "지금 비밀번호가 맞지 않습니다.");
  const pw = typeof b.password === "string" ? b.password : "";
  if (pw.length < 8 || pw.length > 200) bad("비밀번호는 8자 이상으로 정해 주세요.");
  const salt = rand(16);
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET pw_hash=?, pw_salt=? WHERE id=?").bind(await hashPw(pw, salt), salt, u.id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND token_hash<>?").bind(u.id, u._th),
  ]);
  return json(req, { ok: true });
}

// ---------- 비밀번호 재설정 (이메일 링크) ----------
const SITE = "https://lamplit.kr";
async function sendMail(env, to, subject, text) {
  if (!env.RESEND_KEY) throw new HttpError(503, "메일 보내기가 아직 준비되지 않았습니다. 운영자에게 알려 주세요.");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM || "램플릿 <noreply@lamplit.kr>", to: [to], subject, text }),
  });
  if (!r.ok) { console.error("mail", r.status, await r.text()); throw new HttpError(502, "메일을 보내지 못했습니다. 조금 뒤에 다시 해 주세요."); }
}

async function forgot(req, env) {
  const b = await body(req);
  const email = (typeof b.email === "string" ? b.email : "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) bad("이메일 형식을 확인해 주세요.");
  const ip = req.headers.get("CF-Connecting-IP") || "";
  if ((await tooMany(env, "f:" + email)) || (ip && (await tooMany(env, "fi:" + ip))))
    throw new HttpError(429, "요청이 너무 많습니다. 15분 뒤에 다시 해 주세요.");
  await failed(env, "f:" + email);
  if (ip) await failed(env, "fi:" + ip);
  if (!env.RESEND_KEY) throw new HttpError(503, "메일 보내기가 아직 준비되지 않았습니다. 운영자에게 알려 주세요.");
  const u = await env.DB.prepare("SELECT id, nick FROM users WHERE email=? AND status<>'rejected'").bind(email).first();
  if (u) {
    const token = rand(32);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM resets WHERE user_id=? OR expires_at<?").bind(u.id, now()),
      env.DB.prepare("INSERT INTO resets(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await sha256(token), u.id, now() + 1800),
    ]);
    await sendMail(env, email, "[램플릿] 비밀번호 다시 정하기",
      `${u.nick} 님, 램플릿 의료진 공간 비밀번호를 다시 정하려면 30분 안에 아래 링크를 여세요.\n\n${SITE}/pro/login/#reset=${token}\n\n직접 요청하지 않았다면 이 메일은 무시하셔도 됩니다. 비밀번호는 바뀌지 않습니다.\n\n램플릿 (노트랩)`);
  }
  // 가입 여부를 알려 주지 않도록 항상 같은 답
  return json(req, { ok: true });
}

async function resetPw(req, env) {
  const b = await body(req);
  const t = typeof b.token === "string" && /^[0-9a-f]{64}$/.test(b.token) ? b.token : "";
  const pw = typeof b.password === "string" ? b.password : "";
  if (pw.length < 8 || pw.length > 200) bad("비밀번호는 8자 이상으로 정해 주세요.");
  const th = t ? await sha256(t) : "";
  const r = th && await env.DB.prepare("SELECT user_id FROM resets WHERE token_hash=? AND expires_at>?").bind(th, now()).first();
  if (!r) throw new HttpError(400, "링크가 만료되었거나 이미 쓰였습니다. 다시 요청해 주세요.");
  const salt = rand(16);
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET pw_hash=?, pw_salt=? WHERE id=?").bind(await hashPw(pw, salt), salt, r.user_id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(r.user_id),
    env.DB.prepare("DELETE FROM resets WHERE user_id=?").bind(r.user_id),
  ]);
  return json(req, { ok: true });
}

async function listPosts(req, env, url) {
  await need(req, env);
  const board = url.searchParams.get("board");
  if (!BOARDS.includes(board)) bad("게시판을 찾을 수 없습니다.");
  const q = (url.searchParams.get("q") || "").trim().slice(0, 40);
  const page = Math.max(0, parseInt(url.searchParams.get("page") || "0", 10) || 0);
  let sql = `SELECT p.id,p.title,p.item,p.created_at,u.nick,u.specialty,
    (SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id AND c.deleted=0) AS ncom
    FROM posts p JOIN users u ON u.id=p.user_id WHERE p.board=? AND p.deleted=0`;
  const args = [board];
  if (q) { sql += " AND (p.title LIKE ? OR p.item LIKE ? OR p.body LIKE ?)"; const l = `%${q}%`; args.push(l, l, l); }
  sql += " ORDER BY p.created_at DESC LIMIT 31 OFFSET ?";
  args.push(page * 30);
  const { results } = await env.DB.prepare(sql).bind(...args).all();
  return json(req, { posts: results.slice(0, 30), more: results.length > 30 });
}

async function getPost(req, env, id) {
  const u = await need(req, env);
  const p = await env.DB.prepare(
    "SELECT p.*,u.nick,u.specialty FROM posts p JOIN users u ON u.id=p.user_id WHERE p.id=? AND p.deleted=0"
  ).bind(id).first();
  if (!p) throw new HttpError(404, "글을 찾을 수 없습니다.");
  const { results } = await env.DB.prepare(
    "SELECT c.id,c.body,c.created_at,c.user_id,u.nick,u.specialty FROM comments c JOIN users u ON u.id=c.user_id WHERE c.post_id=? AND c.deleted=0 ORDER BY c.created_at"
  ).bind(id).all();
  const mine = (uid) => uid === u.id || u.role === "admin";
  return json(req, {
    post: { id: p.id, board: p.board, title: p.title, item: p.item, body: p.body, created_at: p.created_at, updated_at: p.updated_at, nick: p.nick, specialty: p.specialty, mine: mine(p.user_id) },
    comments: results.map((c) => ({ id: c.id, body: c.body, created_at: c.created_at, nick: c.nick, specialty: c.specialty, mine: mine(c.user_id) })),
  });
}

async function savePost(req, env, id) {
  const u = await need(req, env);
  const b = await body(req);
  const title = str(b.title, "제목", 2, 100);
  const text = str(b.body, "내용", 5, 20000);
  const item = typeof b.item === "string" ? b.item.trim().slice(0, 60) : "";
  if (id) {
    const p = await env.DB.prepare("SELECT user_id FROM posts WHERE id=? AND deleted=0").bind(id).first();
    if (!p) throw new HttpError(404, "글을 찾을 수 없습니다.");
    if (p.user_id !== u.id && u.role !== "admin") throw new HttpError(403, "내가 쓴 글만 고칠 수 있습니다.");
    await env.DB.prepare("UPDATE posts SET title=?, item=?, body=?, updated_at=? WHERE id=?").bind(title, item, text, now(), id).run();
    return json(req, { id });
  }
  if (!BOARDS.includes(b.board)) bad("게시판을 찾을 수 없습니다.");
  const r = await env.DB.prepare(
    "INSERT INTO posts(board,user_id,title,item,body,created_at,updated_at) VALUES(?,?,?,?,?,?,?)"
  ).bind(b.board, u.id, title, item, text, now(), now()).run();
  return json(req, { id: r.meta.last_row_id });
}

async function delRow(req, env, table, id) {
  const u = await need(req, env);
  const r = await env.DB.prepare(`SELECT user_id FROM ${table} WHERE id=? AND deleted=0`).bind(id).first();
  if (!r) throw new HttpError(404, "찾을 수 없습니다.");
  if (r.user_id !== u.id && u.role !== "admin") throw new HttpError(403, "내가 쓴 것만 지울 수 있습니다.");
  await env.DB.prepare(`UPDATE ${table} SET deleted=1 WHERE id=?`).bind(id).run();
  return json(req, { ok: true });
}

async function addComment(req, env, postId) {
  const u = await need(req, env);
  const b = await body(req);
  const text = str(b.body, "댓글", 1, 3000);
  const p = await env.DB.prepare("SELECT id FROM posts WHERE id=? AND deleted=0").bind(postId).first();
  if (!p) throw new HttpError(404, "글을 찾을 수 없습니다.");
  await env.DB.prepare("INSERT INTO comments(post_id,user_id,body,created_at) VALUES(?,?,?,?)").bind(postId, u.id, text, now()).run();
  return json(req, { ok: true });
}

async function adminUsers(req, env, url) {
  await need(req, env, { admin: true });
  const status = url.searchParams.get("status") || "pending";
  const { results } = await env.DB.prepare(
    "SELECT id,email,name,nick,license_no,org,specialty,status,role,note,created_at,decided_at FROM users WHERE status=? AND note<>'withdrawn' ORDER BY created_at DESC LIMIT 200"
  ).bind(status).all();
  return json(req, { users: results });
}

async function adminDecide(req, env, id, action) {
  await need(req, env, { admin: true });
  const b = await body(req);
  const note = typeof b.note === "string" ? b.note.slice(0, 200) : "";
  if (action === "approve" || action === "reject") {
    const st = action === "approve" ? "approved" : "rejected";
    await env.DB.prepare("UPDATE users SET status=?, note=?, decided_at=? WHERE id=?").bind(st, note, now(), id).run();
    if (st === "rejected") await env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(id).run();
    return json(req, { ok: true });
  }
  if (action === "reset") {
    // 비밀번호를 잊은 회원: 관리자가 임시 비밀번호를 만들어 직접 전달
    const tmp = rand(5);
    const salt = rand(16);
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET pw_hash=?, pw_salt=? WHERE id=?").bind(await hashPw(tmp, salt), salt, id),
      env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(id),
    ]);
    return json(req, { temp: tmp });
  }
  bad("알 수 없는 작업입니다.");
}

// 승인 안 된 신청은 30일, 반려는 결정 후 30일 지나면 지운다 (매일 실행).
async function cleanup(env) {
  const cut = now() - 30 * DAY;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM users WHERE status='rejected' AND note<>'withdrawn' AND COALESCE(decided_at,created_at)<?").bind(cut),
    env.DB.prepare("DELETE FROM users WHERE status='pending' AND created_at<?").bind(cut),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at<?").bind(now()),
    env.DB.prepare("DELETE FROM login_fail WHERE until<?").bind(now()),
    env.DB.prepare("DELETE FROM resets WHERE expires_at<?").bind(now()),
  ]);
}

async function route(req, env) {
  const url = new URL(req.url);
  const p = url.pathname.replace(/\/+$/, "");
  const M = req.method;
  let m;
  if (M === "POST" && p === "/signup") return signup(req, env);
  if (M === "POST" && p === "/login") return login(req, env);
  if (M === "POST" && p === "/logout") return logout(req, env);
  if (M === "POST" && p === "/forgot") return forgot(req, env);
  if (M === "POST" && p === "/reset") return resetPw(req, env);
  if (M === "GET" && p === "/me") return json(req, { user: me(await need(req, env, { approved: false })) });
  if (M === "POST" && p === "/me/password") return changePw(req, env);
  if (M === "POST" && p === "/me/withdraw") return withdraw(req, env);
  if (M === "GET" && p === "/posts") return listPosts(req, env, url);
  if (M === "POST" && p === "/posts") return savePost(req, env, 0);
  if ((m = p.match(/^\/posts\/(\d+)$/))) {
    if (M === "GET") return getPost(req, env, +m[1]);
    if (M === "POST") return savePost(req, env, +m[1]);
    if (M === "DELETE") return delRow(req, env, "posts", +m[1]);
  }
  if (M === "POST" && (m = p.match(/^\/posts\/(\d+)\/comments$/))) return addComment(req, env, +m[1]);
  if (M === "DELETE" && (m = p.match(/^\/comments\/(\d+)$/))) return delRow(req, env, "comments", +m[1]);
  if (M === "GET" && p === "/admin/users") return adminUsers(req, env, url);
  if (M === "POST" && (m = p.match(/^\/admin\/users\/(\d+)\/(approve|reject|reset)$/))) return adminDecide(req, env, +m[1], m[2]);
  if (M === "GET" && p === "") return json(req, { service: "lamplit-pro", ok: true });
  throw new HttpError(404, "없는 주소입니다.");
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    try {
      return await route(req, env);
    } catch (e) {
      if (e instanceof HttpError) return json(req, { error: e.message }, e.status);
      console.error(e);
      return json(req, { error: "잠시 문제가 생겼습니다. 조금 뒤에 다시 해 주세요." }, 500);
    }
  },
  async scheduled(_ev, env) {
    await cleanup(env);
  },
};
