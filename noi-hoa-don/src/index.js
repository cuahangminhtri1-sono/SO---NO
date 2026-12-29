/* Cổng nối app Sổ Nợ + Bán Hàng với SePay eInvoice.
   Không lưu dữ liệu, không ghi mã của tiệm ra nhật ký. App gửi POST {v,thu,id,ma,hd} kèm thẻ đăng nhập Firebase. */
const DU_AN = 'so-no-cc57a';
const NGUON = ['https://cuahangminhtri1-sono.github.io'];
const MAY = { that: 'https://einvoice-api.sepay.vn', thu: 'https://einvoice-api-sandbox.sepay.vn' };
const KHOA = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const TOI_DA = 262144;

let khoaCache = { t: 0, k: [] };
const theCache = new Map();

class Loi extends Error { constructor(http, ma, chu, ct) { super(chu); this.http = http; this.ma = ma; this.ct = ct; } }
const b64 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const jsonB64 = s => JSON.parse(new TextDecoder().decode(b64(s)));

async function layKhoa(kid) {
  if (Date.now() > khoaCache.t || !khoaCache.k.some(k => k.kid === kid)) {
    const r = await fetch(KHOA);
    if (!r.ok) throw new Loi(503, 'KHOA', 'Chưa kiểm được đăng nhập, thử lại sau');
    const tuoi = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
    khoaCache = { t: Date.now() + Math.min(tuoi ? +tuoi[1] : 3600, 21600) * 1000, k: (await r.json()).keys || [] };
  }
  return khoaCache.k.find(k => k.kid === kid);
}

/* thẻ đăng nhập thật của app: đúng chữ ký Google, đúng dự án, còn hạn */
async function kiemThe(req) {
  const m = /^Bearer ([\w-]+)\.([\w-]+)\.([\w-]+)$/.exec(req.headers.get('authorization') || '');
  const sai = () => new Loi(401, 'DANG_NHAP', 'Phiên đăng nhập app đã hết, mở lại app rồi thử');
  if (!m) throw sai();
  let h, p;
  try { h = jsonB64(m[1]); p = jsonB64(m[2]); } catch (e) { throw sai(); }
  const nay = Date.now() / 1000;
  if (h.alg !== 'RS256' || p.aud !== DU_AN || p.iss !== 'https://securetoken.google.com/' + DU_AN || !p.sub || !(p.exp > nay) || !(p.iat < nay + 300)) throw sai();
  const k = await layKhoa(h.kid);
  if (!k) throw sai();
  const key = await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(m[3]), new TextEncoder().encode(m[1] + '.' + m[2])))) throw sai();
  return p.sub;
}

async function bam(s) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))).map(x => x.toString(16).padStart(2, '0')).join(''); }
async function docJson(r) { const t = await r.text(); try { return JSON.parse(t); } catch (e) { r.chu = t; return null; } }
/* SePay trả lời hỏng thì nói rõ mã và vài chữ đầu để biết đường sửa */
const doan = r => (r.status + ' ' + String(r.chu || '').replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140)).trim();

async function layThe(may, ma, moi) {
  const kh = await bam(may + '|' + ma.id + '|' + ma.s), co = theCache.get(kh);
  if (!moi && co && co.t > Date.now()) return co.v;
  const r = await fetch(may + '/v1/token', { method: 'POST', headers: { authorization: 'Basic ' + btoa(ma.id + ':' + ma.s) } });
  const j = await docJson(r), v = j && j.data && j.data.access_token;
  if (!r.ok || !v) {
    if (r.status >= 500 || !j) throw new Loi(502, 'NHA_CUNG_CAP', 'Máy của SePay đang bận, thử lại sau', 'token ' + doan(r));
    throw new Loi(422, 'SAI_MA', 'SePay không nhận hai mã này');
  }
  if (theCache.size > 500) theCache.clear();
  theCache.set(kh, { v, t: Date.now() + Math.max(60, Math.min(+j.data.expires_in || 3600, 86400) - 3600) * 1000 });
  return v;
}

/* giờ Việt Nam lấy ở máy chủ: đồng hồ điện thoại sai cũng không làm hóa đơn sai ngày */
const gioVN = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
const maOk = s => typeof s === 'string' && /^[\w-]{1,80}$/.test(s);

function duong(b) {
  switch (b.v) {
    case 'taikhoan': return ['GET', '/v1/provider-accounts?per_page=50'];
    case 'mau': if (maOk(b.id)) return ['GET', '/v1/provider-accounts/' + b.id]; break;
    case 'xem': if (maOk(b.id)) return ['GET', '/v1/invoices/create/check/' + b.id]; break;
    case 'chitiet': if (maOk(b.id)) return ['GET', '/v1/invoices/' + b.id]; break;
    case 'tai': if (maOk(b.id)) return ['GET', '/v1/invoices/' + b.id + '/download?type=pdf']; break;
    case 'conlai': return ['GET', '/v1/usage'];
    case 'xemdc': if (maOk(b.id)) return ['GET', '/v1/invoices/adjust/check/' + b.id]; break;
    case 'dieuchinh': {
      const h = b.hd;
      if (h && typeof h === 'object' && maOk(h.reference_code) && maOk(h.original_invoice_reference_code) && maOk(h.provider_account_id) && h.adjustment_type === 'decrease' && Array.isArray(h.items) && h.items.length) {
        const g = Object.assign({}, h, { issued_date: gioVN(), is_draft: false }); if (h.issued_date === '') delete g.issued_date;
        return ['POST', '/v1/invoices/adjust', JSON.stringify(g)];
      }
      break;
    }
    case 'xuat': {
      const h = b.hd;
      if (h && typeof h === 'object' && maOk(h.reference_code) && maOk(h.provider_account_id) && Array.isArray(h.items) && h.items.length) {
        return ['POST', '/v1/invoices/create', JSON.stringify(Object.assign({}, h, { issued_date: gioVN(), currency: 'VND', is_draft: false }))];
      }
    }
  }
  throw new Loi(400, 'YEU_CAU', 'Yêu cầu không đúng');
}

async function lam(req) {
  await kiemThe(req);
  const chu = await req.text();
  if (chu.length > TOI_DA) throw new Loi(413, 'DAI', 'Đơn dài quá');
  let b; try { b = JSON.parse(chu); } catch (e) { throw new Loi(400, 'YEU_CAU', 'Yêu cầu không đúng'); }
  const ma = b && b.ma;
  if (!ma || typeof ma.id !== 'string' || typeof ma.s !== 'string' || !/^[\x21-\x39\x3b-\x7e]{4,200}$/.test(ma.id) || !/^[\x21-\x7e]{4,300}$/.test(ma.s)) throw new Loi(422, 'SAI_MA', 'Hai mã nối không đúng');
  const may = b.thu ? MAY.thu : MAY.that, [cach, d, than] = duong(b);
  let r;
  for (let lan = 0; lan < 2; lan++) {
    const the = await layThe(may, ma, lan > 0);
    r = await fetch(may + d, { method: cach, headers: Object.assign({ authorization: 'Bearer ' + the, accept: 'application/json' }, than ? { 'content-type': 'application/json' } : {}), body: than });
    if (r.status !== 401) break;
  }
  const j = await docJson(r);
  if (!j) throw new Loi(502, 'NHA_CUNG_CAP', 'Máy của SePay trả lời không đọc được', doan(r));
  return { http: r.status, tra: j };
}

export default {
  async fetch(req) {
    const o = req.headers.get('origin') || '', duoc = NGUON.includes(o);
    const dau = { 'access-control-allow-origin': duoc ? o : NGUON[0], 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'POST,OPTIONS', 'access-control-max-age': '86400', vary: 'origin', 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: dau });
    if (req.method === 'GET') return new Response(JSON.stringify({ ok: 1, ten: 'Cổng nối hóa đơn đang chạy', ban: 3 }), { headers: dau });
    if (req.method !== 'POST' || !duoc) return new Response(JSON.stringify({ loi: 'KHONG_DUOC', chu: 'Không nhận' }), { status: 403, headers: dau });
    try {
      return new Response(JSON.stringify(await lam(req)), { headers: dau });
    } catch (e) {
      const l = e instanceof Loi;
      return new Response(JSON.stringify({ loi: l ? e.ma : 'NOI', chu: l ? e.message : 'Chưa nối được với SePay, thử lại sau', ct: l ? e.ct : undefined }), { status: l ? e.http : 502, headers: dau });
    }
  }
};
