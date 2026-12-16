// CF Borrowed-Exit Pack - minimal Worker skeleton
//
// Clean-room template written for this pack. It expresses the mechanism
// only: accept a VLESS-style WebSocket connection, check the UUID, open
// a TCP stream to the requested target, and - when the direct stream
// cannot be used for a Cloudflare-fronted target - relay the stream
// through the PROXYIP landing host instead. It is a starting skeleton
// for the reader's own deployment, not a copy of any existing worker.
//
// Bindings / environment variables (set ONCE before the single deploy):
//   UUID     - reader-generated UUID v4, e.g. 00000000-0000-4000-8000-000000000000 (placeholder only)
//   PROXYIPS - comma-separated landing hostnames, one per region,
//              e.g. jp.xxxx.com,us.xxxx.com,tw.xxxx.com
//              (prefix must be the country code; PROXYIP single also works)
//   SUB_TOKEN - subscription path token, e.g. Ab12Cd34
//
// No real value of any kind appears in this file.

import { connect } from 'cloudflare:sockets';

const PLACEHOLDER_UUID = '00000000-0000-4000-8000-000000000000';

function uuidToBytes(uuid) {
  const hex = uuid.replace(/-/g, '');
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

function bytesEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// Parse the VLESS-style header at the start of the first WebSocket
// message: version(1) uuid(16) addonLen(1) command(1) port(2)
// addrType(1) addr(...) - returns { port, host, rest } or null.
function parseHeader(buf, expectedUuid) {
  if (buf.length < 24) return null;
  const data = new Uint8Array(buf);
  if (!bytesEqual(data.slice(1, 17), uuidToBytes(expectedUuid))) return null;
  let offset = 17;
  const addonLen = data[offset++];
  offset += addonLen;
  offset += 1; // command: only TCP (0x01) is supported by this skeleton
  const port = (data[offset] << 8) | data[offset + 1];
  offset += 2;
  const addrType = data[offset++];
  let host = '';
  if (addrType === 1) {
    host = Array.from(data.slice(offset, offset + 4)).join('.');
    offset += 4;
  } else if (addrType === 2) {
    const len = data[offset++];
    host = new TextDecoder().decode(data.slice(offset, offset + len));
    offset += len;
  } else if (addrType === 3) {
    const parts = [];
    for (let i = 0; i < 8; i++) {
      parts.push(((data[offset] << 8) | data[offset + 1]).toString(16));
      offset += 2;
    }
    host = parts.join(':');
  } else {
    return null;
  }
  return { port, host, payload: data.slice(offset) };
}

async function openStream(host, port, landing) {
  // Primary path: direct TCP to the target.
  // Fallback path: if a PROXYIP landing host is configured, relay
  // through it. For Cloudflare-fronted targets the relay is what makes
  // the target see the landing host's IP as the exit. In a production
  // hardening of this skeleton, decide the fallback per target (for
  // example by trying direct first and falling back on failure, or by
  // an explicit allow-list of Cloudflare-fronted names).
  try {
    const direct = connect({ hostname: host, port });
    await direct.opened;
    return direct;
  } catch (err) {
    landing = (landing || '').trim();
    if (!landing) throw err;
    const viaLanding = connect({ hostname: landing, port: 443 });
    await viaLanding.opened;
    return viaLanding;
  }
}


// Landing-region clock homepage: non-WebSocket requests get a pretty page
// with rotating scenery background and a cute clock showing the local time
// of the PROXYIP landing region (by pool code prefix), labelled bilingually.
const REGIONS = {
  tw: ['台湾', 'Taiwan', 'Asia/Taipei'], us: ['美国', 'United States', 'America/New_York'],
  jp: ['日本', 'Japan', 'Asia/Tokyo'], de: ['德国', 'Germany', 'Europe/Berlin'],
  nl: ['荷兰', 'Netherlands', 'Europe/Amsterdam'], hk: ['香港', 'Hong Kong', 'Asia/Hong_Kong'],
  kr: ['韩国', 'South Korea', 'Asia/Seoul'], sg: ['新加坡', 'Singapore', 'Asia/Singapore'],
  fr: ['法国', 'France', 'Europe/Paris'], gb: ['英国', 'United Kingdom', 'Europe/London'],
  fi: ['芬兰', 'Finland', 'Europe/Helsinki'], pl: ['波兰', 'Poland', 'Europe/Warsaw'],
  ch: ['瑞士', 'Switzerland', 'Europe/Zurich'], se: ['瑞典', 'Sweden', 'Europe/Stockholm'],
  in: ['印度', 'India', 'Asia/Kolkata'], ru: ['俄罗斯', 'Russia', 'Europe/Moscow'],
  ca: ['加拿大', 'Canada', 'America/Toronto'], lv: ['拉脱维亚', 'Latvia', 'Europe/Riga'],
  br: ['巴西', 'Brazil', 'America/Sao_Paulo'],
  au: ['澳大利亚', 'Australia', 'Australia/Sydney'],
  nz: ['新西兰', 'New Zealand', 'Pacific/Auckland'],
  mx: ['墨西哥', 'Mexico', 'America/Mexico_City'],
  ar: ['阿根廷', 'Argentina', 'America/Argentina/Buenos_Aires'],
};

const FLAGS = {
  tw: '🇹🇼', us: '🇺🇸', jp: '🇯🇵', de: '🇩🇪', nl: '🇳🇱', hk: '🇭🇰',
  kr: '🇰🇷', sg: '🇸🇬', fr: '🇫🇷', gb: '🇬🇧', fi: '🇫🇮', pl: '🇵🇱',
  ch: '🇨🇭', se: '🇸🇪', in: '🇮🇳', ru: '🇷🇺', ca: '🇨🇦', lv: '🇱🇻',
};

const TZ = {"AD": "Europe/Andorra", "AE": "Asia/Dubai", "AF": "Asia/Kabul", "AG": "America/Antigua", "AI": "America/Anguilla", "AL": "Europe/Tirane", "AM": "Asia/Yerevan", "AO": "Africa/Luanda", "AQ": "Antarctica/McMurdo", "AR": "America/Argentina/Buenos_Aires", "AS": "Pacific/Pago_Pago", "AT": "Europe/Vienna", "AU": "Australia/Lord_Howe", "AW": "America/Aruba", "AX": "Europe/Mariehamn", "AZ": "Asia/Baku", "BA": "Europe/Sarajevo", "BB": "America/Barbados", "BD": "Asia/Dhaka", "BE": "Europe/Brussels", "BF": "Africa/Ouagadougou", "BG": "Europe/Sofia", "BH": "Asia/Bahrain", "BI": "Africa/Bujumbura", "BJ": "Africa/Porto-Novo", "BL": "America/St_Barthelemy", "BM": "Atlantic/Bermuda", "BN": "Asia/Brunei", "BO": "America/La_Paz", "BQ": "America/Kralendijk", "BR": "America/Noronha", "BS": "America/Nassau", "BT": "Asia/Thimphu", "BW": "Africa/Gaborone", "BY": "Europe/Minsk", "BZ": "America/Belize", "CA": "America/St_Johns", "CC": "Indian/Cocos", "CD": "Africa/Kinshasa", "CF": "Africa/Bangui", "CG": "Africa/Brazzaville", "CH": "Europe/Zurich", "CI": "Africa/Abidjan", "CK": "Pacific/Rarotonga", "CL": "America/Santiago", "CM": "Africa/Douala", "CN": "Asia/Shanghai", "CO": "America/Bogota", "CR": "America/Costa_Rica", "CU": "America/Havana", "CV": "Atlantic/Cape_Verde", "CW": "America/Curacao", "CX": "Indian/Christmas", "CY": "Asia/Nicosia", "CZ": "Europe/Prague", "DE": "Europe/Berlin", "DJ": "Africa/Djibouti", "DK": "Europe/Copenhagen", "DM": "America/Dominica", "DO": "America/Santo_Domingo", "DZ": "Africa/Algiers", "EC": "America/Guayaquil", "EE": "Europe/Tallinn", "EG": "Africa/Cairo", "EH": "Africa/El_Aaiun", "ER": "Africa/Asmara", "ES": "Europe/Madrid", "ET": "Africa/Addis_Ababa", "FI": "Europe/Helsinki", "FJ": "Pacific/Fiji", "FK": "Atlantic/Stanley", "FM": "Pacific/Chuuk", "FO": "Atlantic/Faroe", "FR": "Europe/Paris", "GA": "Africa/Libreville", "GB": "Europe/London", "GD": "America/Grenada", "GE": "Asia/Tbilisi", "GF": "America/Cayenne", "GG": "Europe/Guernsey", "GH": "Africa/Accra", "GI": "Europe/Gibraltar", "GL": "America/Nuuk", "GM": "Africa/Banjul", "GN": "Africa/Conakry", "GP": "America/Guadeloupe", "GQ": "Africa/Malabo", "GR": "Europe/Athens", "GS": "Atlantic/South_Georgia", "GT": "America/Guatemala", "GU": "Pacific/Guam", "GW": "Africa/Bissau", "GY": "America/Guyana", "HK": "Asia/Hong_Kong", "HN": "America/Tegucigalpa", "HR": "Europe/Zagreb", "HT": "America/Port-au-Prince", "HU": "Europe/Budapest", "ID": "Asia/Jakarta", "IE": "Europe/Dublin", "IL": "Asia/Jerusalem", "IM": "Europe/Isle_of_Man", "IN": "Asia/Kolkata", "IO": "Indian/Chagos", "IQ": "Asia/Baghdad", "IR": "Asia/Tehran", "IS": "Atlantic/Reykjavik", "IT": "Europe/Rome", "JE": "Europe/Jersey", "JM": "America/Jamaica", "JO": "Asia/Amman", "JP": "Asia/Tokyo", "KE": "Africa/Nairobi", "KG": "Asia/Bishkek", "KH": "Asia/Phnom_Penh", "KI": "Pacific/Tarawa", "KM": "Indian/Comoro", "KN": "America/St_Kitts", "KP": "Asia/Pyongyang", "KR": "Asia/Seoul", "KW": "Asia/Kuwait", "KY": "America/Cayman", "KZ": "Asia/Almaty", "LA": "Asia/Vientiane", "LB": "Asia/Beirut", "LC": "America/St_Lucia", "LI": "Europe/Vaduz", "LK": "Asia/Colombo", "LR": "Africa/Monrovia", "LS": "Africa/Maseru", "LT": "Europe/Vilnius", "LU": "Europe/Luxembourg", "LV": "Europe/Riga", "LY": "Africa/Tripoli", "MA": "Africa/Casablanca", "MC": "Europe/Monaco", "MD": "Europe/Chisinau", "ME": "Europe/Podgorica", "MF": "America/Marigot", "MG": "Indian/Antananarivo", "MH": "Pacific/Majuro", "MK": "Europe/Skopje", "ML": "Africa/Bamako", "MM": "Asia/Yangon", "MN": "Asia/Ulaanbaatar", "MO": "Asia/Macau", "MP": "Pacific/Saipan", "MQ": "America/Martinique", "MR": "Africa/Nouakchott", "MS": "America/Montserrat", "MT": "Europe/Malta", "MU": "Indian/Mauritius", "MV": "Indian/Maldives", "MW": "Africa/Blantyre", "MX": "America/Mexico_City", "MY": "Asia/Kuala_Lumpur", "MZ": "Africa/Maputo", "NA": "Africa/Windhoek", "NC": "Pacific/Noumea", "NE": "Africa/Niamey", "NF": "Pacific/Norfolk", "NG": "Africa/Lagos", "NI": "America/Managua", "NL": "Europe/Amsterdam", "NO": "Europe/Oslo", "NP": "Asia/Kathmandu", "NR": "Pacific/Nauru", "NU": "Pacific/Niue", "NZ": "Pacific/Auckland", "OM": "Asia/Muscat", "PA": "America/Panama", "PE": "America/Lima", "PF": "Pacific/Tahiti", "PG": "Pacific/Port_Moresby", "PH": "Asia/Manila", "PK": "Asia/Karachi", "PL": "Europe/Warsaw", "PM": "America/Miquelon", "PN": "Pacific/Pitcairn", "PR": "America/Puerto_Rico", "PS": "Asia/Gaza", "PT": "Europe/Lisbon", "PW": "Pacific/Palau", "PY": "America/Asuncion", "QA": "Asia/Qatar", "RE": "Indian/Reunion", "RO": "Europe/Bucharest", "RS": "Europe/Belgrade", "RU": "Europe/Kaliningrad", "UA": "Europe/Simferopol", "RW": "Africa/Kigali", "SA": "Asia/Riyadh", "SB": "Pacific/Guadalcanal", "SC": "Indian/Mahe", "SD": "Africa/Khartoum", "SE": "Europe/Stockholm", "SG": "Asia/Singapore", "SH": "Atlantic/St_Helena", "SI": "Europe/Ljubljana", "SJ": "Arctic/Longyearbyen", "SK": "Europe/Bratislava", "SL": "Africa/Freetown", "SM": "Europe/San_Marino", "SN": "Africa/Dakar", "SO": "Africa/Mogadishu", "SR": "America/Paramaribo", "SS": "Africa/Juba", "ST": "Africa/Sao_Tome", "SV": "America/El_Salvador", "SX": "America/Lower_Princes", "SY": "Asia/Damascus", "SZ": "Africa/Mbabane", "TC": "America/Grand_Turk", "TD": "Africa/Ndjamena", "TF": "Indian/Kerguelen", "TG": "Africa/Lome", "TH": "Asia/Bangkok", "TJ": "Asia/Dushanbe", "TK": "Pacific/Fakaofo", "TL": "Asia/Dili", "TM": "Asia/Ashgabat", "TN": "Africa/Tunis", "TO": "Pacific/Tongatapu", "TR": "Europe/Istanbul", "TT": "America/Port_of_Spain", "TV": "Pacific/Funafuti", "TW": "Asia/Taipei", "TZ": "Africa/Dar_es_Salaam", "UG": "Africa/Kampala", "UM": "Pacific/Midway", "US": "America/New_York", "UY": "America/Montevideo", "UZ": "Asia/Samarkand", "VA": "Europe/Vatican", "VC": "America/St_Vincent", "VE": "America/Caracas", "VG": "America/Tortola", "VI": "America/St_Thomas", "VN": "Asia/Ho_Chi_Minh", "VU": "Pacific/Efate", "WF": "Pacific/Wallis", "WS": "Pacific/Apia", "YE": "Asia/Aden", "YT": "Indian/Mayotte", "ZA": "Africa/Johannesburg", "ZM": "Africa/Lusaka", "ZW": "Africa/Harare"};

function regionInfo(code) {
  code = (code || '').toLowerCase();
  if (REGIONS[code]) return REGIONS[code];
  const upper = code.toUpperCase();
  let zh = upper, en = upper;
  try { zh = new Intl.DisplayNames(['zh-CN'], { type: 'region' }).of(upper) || upper; } catch {}
  try { en = new Intl.DisplayNames(['en'], { type: 'region' }).of(upper) || upper; } catch {}
  return [zh, en, TZ[upper] || 'UTC'];
}
function flagOf(code) {
  code = (code || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return '';
  return String.fromCodePoint(...[...code].map(c => 0x1F1E6 + c.charCodeAt(0) - 65));
}

function proxyList(env) {
  const raw = (env.PROXYIPS || env.PROXYIP || '');
  return raw.split(',').map(x => x.trim()).filter(Boolean).map(host => ({
    host, code: (host.split('.')[0] || '').toLowerCase(),
  }));
}

function homepage(env, selected) {
  const list = proxyList(env);
  const entry = list.find(e => e.code === selected) || list[0] || { code: '' };
  const code = entry.code;
  const [name, english, tz] = regionInfo(code);
  const buttons = list.map(e => {
    const n = regionInfo(e.code)[0];
    return `<a class="region-btn${e.code === code ? ' on' : ''}" href="/?r=${e.code}">${flagOf(e.code)} ${n}</a>`;
  }).join('');
  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name} ${english} · Borrowed Exit</title>
<style>
  * { margin:0; box-sizing:border-box; }
  body { min-height:100vh; overflow:hidden; display:flex; align-items:center; justify-content:center;
    font-family:"Comic Sans MS","Chalkboard SE",-apple-system,"PingFang SC","Microsoft YaHei",sans-serif; color:#fff; }
  .bg { position:fixed; inset:0; background-size:cover; background-position:center;
    opacity:0; transition:opacity 2.5s ease; }
  .bg.on { opacity:1; }
  .shade { position:fixed; inset:0; background:linear-gradient(180deg,rgba(10,20,40,.18),rgba(10,20,40,.45)); }
  .card { position:relative; text-align:center; padding:36px 52px 30px; border-radius:36px;
    background:rgba(255,255,255,.16); border:2px solid rgba(255,255,255,.35);
    backdrop-filter:blur(14px); box-shadow:0 24px 60px rgba(0,0,0,.35); }
  .region { font-size:34px; font-weight:700; letter-spacing:.12em; text-shadow:0 2px 12px rgba(0,0,0,.35); }
  .english { font-size:16px; letter-spacing:.45em; text-transform:uppercase; opacity:.92; margin-top:4px; }
  .face { width:190px; height:190px; margin:20px auto 6px; border-radius:50%;
    background:rgba(255,255,255,.92); border:8px solid var(--main,#ffb7c5); position:relative; transition:border-color 1.5s;
    box-shadow:inset 0 0 0 4px #fff, 0 12px 30px rgba(0,0,0,.25); }
  .face::before,.face::after { content:""; position:absolute; top:-26px; width:34px; height:34px;
    background:var(--main,#ffb7c5); border-radius:50% 50% 50% 0; transition:background 1.5s; }
  .face::before { left:22px; transform:rotate(-35deg); }
  .face::after { right:22px; transform:rotate(125deg); }

  .face { transition:border-color 1.5s, border-radius .6s; }
  .face[data-shape="bear"]::before,.face[data-shape="bear"]::after {
    border-radius:50%; width:44px; height:44px; top:-20px; }
  .face[data-shape="bear"]::before { left:8px; transform:none; }
  .face[data-shape="bear"]::after { right:8px; transform:none; }
  .face[data-shape="rabbit"]::before,.face[data-shape="rabbit"]::after {
    width:26px; height:72px; top:-64px; border-radius:50%; }
  .face[data-shape="rabbit"]::before { left:38px; transform:rotate(-12deg); }
  .face[data-shape="rabbit"]::after { right:38px; transform:rotate(12deg); }
  .face[data-shape="panda"]::before,.face[data-shape="panda"]::after {
    width:48px; height:48px; top:-22px; border-radius:50%; background:#3a3a44; }
  .face[data-shape="panda"]::before { left:2px; transform:none; }
  .face[data-shape="panda"]::after { right:2px; transform:none; }
  .face[data-shape="frog"]::before,.face[data-shape="frog"]::after {
    width:38px; height:38px; top:-24px; border-radius:50%;
    background:#fff; border:6px solid var(--main,#b5ead7); }
  .face[data-shape="frog"]::before { left:30px; transform:none; }
  .face[data-shape="frog"]::after { right:30px; transform:none; }
  .face[data-shape="owl"]::before,.face[data-shape="owl"]::after {
    width:30px; height:44px; top:-30px; border-radius:50% 50% 50% 0; }
  .face[data-shape="owl"]::before { left:16px; transform:rotate(-18deg); }
  .face[data-shape="owl"]::after { right:16px; transform:rotate(108deg); }
  .tick { position:absolute; left:50%; top:50%; width:4px; height:12px; border-radius:2px;
    background:#8aa6c8; transform-origin:center; }
  .hand { position:absolute; left:50%; bottom:50%; transform-origin:50% 100%; border-radius:6px; }
  .hour { width:9px; height:48px; margin-left:-4.5px; background:#33506e; }
  .minute { width:6px; height:70px; margin-left:-3px; background:#5b84ad; }
  .second { width:3px; height:80px; margin-left:-1.5px; background:var(--accent,#ff7d9c); transition:background 1.5s; }
  .pin { position:absolute; left:50%; top:50%; width:16px; height:16px; margin:-8px;
    border-radius:50%; background:var(--accent,#ff7d9c); border:3px solid #fff; transition:background 1.5s; }
  .cheek { position:absolute; top:58%; width:26px; height:14px; border-radius:50%;
    background:var(--cheek,rgba(255,150,175,.55)); transition:background 1.5s; }
  .clock { font-size:52px; font-weight:700; font-variant-numeric:tabular-nums;
    text-shadow:0 2px 14px rgba(0,0,0,.4); }
  .date { font-size:16px; opacity:.95; }
  .tz { margin-top:14px; font-size:13px; opacity:.85; }
  .dot { display:inline-block; width:8px; height:8px; border-radius:50%;
    background:#3ddc84; margin-right:8px; animation:pulse 2s infinite; }
  @keyframes pulse { 50% { opacity:.35; } }
  .regions { margin-bottom:18px; display:flex; flex-wrap:wrap; gap:8px; justify-content:center; max-width:520px; }
  .region-btn { padding:6px 14px; border-radius:999px; color:#fff; text-decoration:none; font-size:15px;
    background:rgba(255,255,255,.22); border:2px solid rgba(255,255,255,.35); transition:all .2s; }
  .region-btn:hover { background:rgba(255,255,255,.45); transform:translateY(-2px); }
  .region-btn.on { background:#fff; color:#33506e; font-weight:700; }
  .styles { margin-top:16px; display:flex; gap:10px; justify-content:center; }
  .style-btn { width:26px; height:26px; border-radius:50%; cursor:pointer;
    border:3px solid rgba(255,255,255,.7); transition:transform .2s, border-color .2s; }
  .style-btn:hover { transform:scale(1.2); }
  .style-btn.on { border-color:#fff; transform:scale(1.25);
    box-shadow:0 0 0 3px rgba(255,255,255,.45); }
</style></head><body>
<div class="bg" id="bg1"></div><div class="bg" id="bg2"></div><div class="shade"></div>
<div class="card">
  <div class="regions">${buttons}</div>
  <div class="region">${flagOf(code)} ${name}</div>
  <div class="english">${english}</div>
  <div class="face" id="face">
    <div class="cheek" style="left:26px"></div><div class="cheek" style="right:26px"></div>
    <div class="hand hour" id="hour"></div><div class="hand minute" id="minute"></div>
    <div class="hand second" id="second"></div><div class="pin"></div>
  </div>
  <div class="clock" id="clock">--:--:--</div>
  <div class="date" id="date"></div>
  <div class="tz"><span class="dot"></span>节点运行中 · 落地时区 ${tz}</div>
  <div class="styles" id="styles"></div>
</div>
<script>
  const tz = ${JSON.stringify(tz)};
  const regionCode = ${JSON.stringify(code)};
  const regionEnglish = ${JSON.stringify(english)};
  const face = document.getElementById('face');
  for (let i = 0; i < 12; i++) {
    const t = document.createElement('div'); t.className = 'tick';
    t.style.transform = 'translate(-50%,-50%) rotate(' + (i * 30) + 'deg) translateY(-78px)';
    face.appendChild(t);
  }
  function parts() {
    const f = new Intl.DateTimeFormat('en-GB',{timeZone:tz,hour12:false,
      hour:'2-digit',minute:'2-digit',second:'2-digit'});
    const o = {}; for (const p of f.formatToParts(new Date())) o[p.type] = +p.value;
    return o;
  }
  function tick() {
    const now = new Date(), p = parts();
    document.getElementById('clock').textContent =
      new Intl.DateTimeFormat('zh-CN',{timeZone:tz,hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(now);
    document.getElementById('date').textContent =
      new Intl.DateTimeFormat('zh-CN',{timeZone:tz,year:'numeric',month:'long',day:'numeric',weekday:'long'}).format(now);
    document.getElementById('hour').style.transform = 'rotate(' + (((p.hour % 12) + p.minute / 60) * 30) + 'deg)';
    document.getElementById('minute').style.transform = 'rotate(' + ((p.minute + p.second / 60) * 6) + 'deg)';
    document.getElementById('second').style.transform = 'rotate(' + (p.second * 6) + 'deg)';
  }
  tick(); setInterval(tick, 1000);

  // Rotating clock themes (cute colour schemes, change with background).
  const themes = [
    ['#ffb7c5','#ff7d9c','rgba(255,150,175,.55)','cat'],
    ['#a8d8ff','#4aa3ff','rgba(120,190,255,.5)','bear'],
    ['#b5ead7','#2ec4a6','rgba(120,230,190,.5)','rabbit'],
    ['#cfd4dc','#3a3a44','rgba(255,170,190,.5)','panda'],
    ['#95d5a2','#2f9e44','rgba(140,220,150,.55)','frog'],
    ['#ffc8dd','#ff5d8f','rgba(255,150,190,.55)','owl'],
  ];
  let theme = 0;
  function applyTheme(i) {
    const t = themes[i % themes.length];
    face.style.setProperty('--main', t[0]);
    face.style.setProperty('--accent', t[1]);
    face.style.setProperty('--cheek', t[2]);
    face.dataset.shape = t[3];
  }
  const stylesEl = document.getElementById('styles');
  const btns = themes.map((t, i) => {
    const b = document.createElement('button');
    b.className = 'style-btn'; b.style.background = t[0];
    b.title = '样式 ' + (i + 1);
    b.onclick = () => { theme = i; applyTheme(i); restartAuto(); };
    stylesEl.appendChild(b);
    return b;
  });
  const _apply = applyTheme;
  applyTheme = function(i) {
    _apply(i);
    btns.forEach((b, j) => b.classList.toggle('on', j === i % themes.length));
  };
  let autoTimer;
  function restartAuto() {
    clearInterval(autoTimer);
    autoTimer = setInterval(() => applyTheme(++theme), 12000);
  }
  applyTheme(0);
  restartAuto();
  // Rotating background: this country's landmark first, then scenery.
  const landmarks = {
    "tw": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ea/Taipei_Skyline_2022.06.29.jpg/1920px-Taipei_Skyline_2022.06.29.jpg",
    "us": "https://upload.wikimedia.org/wikipedia/commons/8/89/Front_view_of_Statue_of_Liberty_%28cropped%29.jpg",
    "jp": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f8/View_of_Mount_Fuji_from_%C5%8Cwakudani_20211202.jpg/1920px-View_of_Mount_Fuji_from_%C5%8Cwakudani_20211202.jpg",
    "de": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ef/Schloss_Neuschwanstein_%2845_mm%29.jpg/1920px-Schloss_Neuschwanstein_%2845_mm%29.jpg",
    "nl": "https://upload.wikimedia.org/wikipedia/commons/5/57/Imagen_de_los_canales_conc%C3%A9ntricos_en_%C3%81msterdam.png",
    "hk": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Hong_Kong_Harbour_Night_2019-06-11.jpg/1920px-Hong_Kong_Harbour_Night_2019-06-11.jpg",
    "kr": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/63/%EA%B4%91%ED%99%94%EB%AC%B8_%EC%9B%94%EB%8C%80.jpg/1920px-%EA%B4%91%ED%99%94%EB%AC%B8_%EC%9B%94%EB%8C%80.jpg",
    "sg": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/16/Marina_Bay_Singapore-3499.jpg/1920px-Marina_Bay_Singapore-3499.jpg",
    "fr": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4b/La_Tour_Eiffel_vue_de_la_Tour_Saint-Jacques%2C_Paris_ao%C3%BBt_2014_%282%29.jpg/1920px-La_Tour_Eiffel_vue_de_la_Tour_Saint-Jacques%2C_Paris_ao%C3%BBt_2014_%282%29.jpg",
    "gb": "https://upload.wikimedia.org/wikipedia/commons/6/67/London_Skyline_%28125508655%29.jpeg",
    "fi": "https://upload.wikimedia.org/wikipedia/commons/3/3e/Suomenlinna_%28cropped%29.jpg",
    "pl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a3/Krakow_Rynek_Glowny_panorama_2.jpg/1920px-Krakow_Rynek_Glowny_panorama_2.jpg",
    "ch": "https://upload.wikimedia.org/wikipedia/commons/6/60/Matterhorn_from_Domh%C3%BCtte_-_2.jpg",
    "se": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/56/Munkbroleden_with_Kornhamstorg_at_Gamla_Stan%2C_Stockholm%2C_Sweden_01.jpg/1920px-Munkbroleden_with_Kornhamstorg_at_Gamla_Stan%2C_Stockholm%2C_Sweden_01.jpg",
    "in": "https://upload.wikimedia.org/wikipedia/commons/1/1d/Taj_Mahal_%28Edited%29.jpeg",
    "ru": "https://upload.wikimedia.org/wikipedia/commons/e/ee/Kremlin_and_Red_Square.1.jpg",
    "ca": "https://upload.wikimedia.org/wikipedia/commons/c/c5/Moraine_Lake_17092005.jpg",
    "lv": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2f/Riga_%2833844464828%29.jpg/1920px-Riga_%2833844464828%29.jpg",
    "br": "https://upload.wikimedia.org/wikipedia/commons/9/98/Cidade_Maravilhosa.jpg",
    "au": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/53/Sydney_Opera_House_and_Harbour_Bridge_Dusk_%282%29_2019-06-21.jpg/1920px-Sydney_Opera_House_and_Harbour_Bridge_Dusk_%282%29_2019-06-21.jpg",
    "nz": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c9/Auckland_skyline_-_May_2024_%282%29.jpg/1920px-Auckland_skyline_-_May_2024_%282%29.jpg",
    "mx": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/Sobrevuelos_CDMX_HJ2A4913_%2825514321687%29_%28cropped%29.jpg/1920px-Sobrevuelos_CDMX_HJ2A4913_%2825514321687%29_%28cropped%29.jpg",
    "ar": "https://upload.wikimedia.org/wikipedia/commons/1/1e/Puerto_Madero%2C_Buenos_Aires_%2840689219792%29_%28cropped%29.jpg",
    "cl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/21/Palacio_de_La_Moneda_-_miguelreflex.jpg/1920px-Palacio_de_La_Moneda_-_miguelreflex.jpg",
    "pe": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bb/Machu_Picchu%2C_2023_%28012%29.jpg/1920px-Machu_Picchu%2C_2023_%28012%29.jpg",
    "co": "https://upload.wikimedia.org/wikipedia/commons/2/20/Bogota%2C_Colombia_%2836668708290%29.jpg",
    "es": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Evening_light_over_Barcelona.jpg/1920px-Evening_light_over_Barcelona.jpg",
    "it": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Rom_%28IT%29%2C_Kolosseum_--_2024_--_0610.jpg/1920px-Rom_%28IT%29%2C_Kolosseum_--_2024_--_0610.jpg",
    "pt": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/41/Lisbon_%2836831596786%29_%28cropped%29.jpg/1920px-Lisbon_%2836831596786%29_%28cropped%29.jpg",
    "ie": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/92/Dublin_-_aerial_-_2025-07-07_01.jpg/1920px-Dublin_-_aerial_-_2025-07-07_01.jpg",
    "be": "https://upload.wikimedia.org/wikipedia/commons/a/ae/Grand_Place_Bruselas_2.jpg",
    "at": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/55/Palais_Schwarzenberg_Wien_Sept_2020_1.jpg/1920px-Palais_Schwarzenberg_Wien_Sept_2020_1.jpg",
    "cz": "https://upload.wikimedia.org/wikipedia/commons/a/a7/Prague_%286365119737%29.jpg",
    "hu": "https://upload.wikimedia.org/wikipedia/commons/5/53/View_from_Gell%C3%A9rt_Hill_to_the_Danube%2C_Hungary_-_Budapest_%2828493220635%29.jpg",
    "gr": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/68/Athens_Acropolis_at_Daybreak.jpg/1920px-Athens_Acropolis_at_Daybreak.jpg",
    "tr": "https://upload.wikimedia.org/wikipedia/commons/c/cb/Historical_peninsula_and_modern_skyline_of_Istanbul.jpg",
    "ae": "https://thumb.wikimedia.org/wikipedia/en/thumb/c/c7/Burj_Khalifa_2021.jpg/1920px-Burj_Khalifa_2021.jpg",
    "il": "https://upload.wikimedia.org/wikipedia/commons/8/86/Dome_of_the_Rock_seen_from_the_Mount_of_Olives_%2812395649153%29_%28cropped%29.jpg",
    "eg": "https://upload.wikimedia.org/wikipedia/commons/d/db/Cairo_From_Tower_%28cropped%29.jpg",
    "za": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8d/Camps_bay_%2853460319478%29_%28cropped%29.jpg/1920px-Camps_bay_%2853460319478%29_%28cropped%29.jpg",
    "ng": "https://upload.wikimedia.org/wikipedia/commons/b/b6/Lagos-centre-from-executive-lounge-Continental-hotel-2026-IMG_7970.jpg",
    "ke": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/be/Nairobi_skyline_from_Gem_Hotel.jpg/1920px-Nairobi_skyline_from_Gem_Hotel.jpg",
    "ma": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/35/%22Ein_lebendiger_Ort%2C_der_von_Touristen_und_Einheimischen_gleicherma%C3%9Fen_gesch%C3%A4tzt_wird%22._08.jpg/1920px-%22Ein_lebendiger_Ort%2C_der_von_Touristen_und_Einheimischen_gleicherma%C3%9Fen_gesch%C3%A4tzt_wird%22._08.jpg",
    "th": "https://upload.wikimedia.org/wikipedia/commons/7/7d/4Y1A1159_Bangkok_%2833536795515%29.jpg",
    "vn": "https://upload.wikimedia.org/wikipedia/commons/8/8e/Hanoi_skyline_with_Ba_Vi_Mountain.jpg",
    "my": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1a/Bukit_Bintang_junction_in_2024_2.jpg/1920px-Bukit_Bintang_junction_in_2024_2.jpg",
    "ph": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f7/Cityscape_of_Manila%2C_2025_%2801%29.jpg/1920px-Cityscape_of_Manila%2C_2025_%2801%29.jpg",
    "pk": "https://upload.wikimedia.org/wikipedia/commons/4/4f/Lahore_Fort_view_from_Baradari.jpg",
    "bd": "https://upload.wikimedia.org/wikipedia/commons/b/b1/Drone_view_from_Kamal_Atat%C3%BCrk_Avenue.jpg",
    "lk": "https://upload.wikimedia.org/wikipedia/commons/6/62/Colombo_city_skyline_at_night.png",
    "np": "https://upload.wikimedia.org/wikipedia/commons/3/35/Kathmandu-Durbar_Square-06-Mahavishnu-Kuh-Vishnu-Pratapamalla-Jagannath-2007-gje.jpg",
    "mn": "https://upload.wikimedia.org/wikipedia/commons/c/c2/UB_downtown.jpg",
    "kz": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/65/Almaty_K%C3%B6k_T%C3%B6be.jpg/1920px-Almaty_K%C3%B6k_T%C3%B6be.jpg",
    "ua": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b2/%D0%91%D1%83%D0%B4%D0%B8%D0%BD%D0%BE%D0%BA_%D0%B7_%D1%85%D0%B8%D0%BC%D0%B5%D1%80%D0%B0%D0%BC%D0%B8%2C_%D1%81%D0%B5%D1%80%D0%BF%D0%B5%D0%BD%D1%8C_2019.jpg/1920px-%D0%91%D1%83%D0%B4%D0%B8%D0%BD%D0%BE%D0%BA_%D0%B7_%D1%85%D0%B8%D0%BC%D0%B5%D1%80%D0%B0%D0%BC%D0%B8%2C_%D1%81%D0%B5%D1%80%D0%BF%D0%B5%D0%BD%D1%8C_2019.jpg",
    "ro": "https://upload.wikimedia.org/wikipedia/commons/a/a0/Bucharest_University_Square_%28cropped%29.jpg",
    "bg": "https://upload.wikimedia.org/wikipedia/commons/2/2f/Panoramic_view_over_central_Sofia_and_the_Vitosha_Mountain_2017-10-08.jpg",
    "hr": "https://upload.wikimedia.org/wikipedia/commons/6/67/The_walls_of_the_fortress_and_View_of_the_old_city._panorama.jpg",
    "rs": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/Panorama_Belgrad.jpg/1920px-Panorama_Belgrad.jpg",
    "sk": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4e/Slovakia_bratislava.jpg/1920px-Slovakia_bratislava.jpg",
    "si": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Ljubljana_Old_Town%2C_Slovenia_%28Old_Camera%29_%2833286165680%29.jpg/1920px-Ljubljana_Old_Town%2C_Slovenia_%28Old_Camera%29_%2833286165680%29.jpg",
    "ee": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/70/Raekoja_plats_at_night.jpg/1920px-Raekoja_plats_at_night.jpg",
    "lt": "https://upload.wikimedia.org/wikipedia/commons/2/2a/Vilnius_old_town_by_Augustas_Didzgalvis.jpg",
    "no": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9a/Nationaltheatret_evening.jpg/1920px-Nationaltheatret_evening.jpg",
    "dk": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/15/2018_-_Christiansborg_from_the_Marble_Bridge.jpg/1920px-2018_-_Christiansborg_from_the_Marble_Bridge.jpg",
    "is": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Reykjav%C3%ADk%2C_view_from_Hallgr%C3%ADmskirkja_%282%29.jpg/1920px-Reykjav%C3%ADk%2C_view_from_Hallgr%C3%ADmskirkja_%282%29.jpg",
    "mt": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/St_Sebastian_Curtain_%28cropped%29.jpg/1920px-St_Sebastian_Curtain_%28cropped%29.jpg",
    "cy": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a3/Nicosia%27s_skyline_2024.jpg/1920px-Nicosia%27s_skyline_2024.jpg",
    "lu": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/eb/Luxembourg_City_Night_Wikimedia_Commons.jpg/1920px-Luxembourg_City_Night_Wikimedia_Commons.jpg"
  };
  const seeds = ['mountain-lake','forest-mist','ocean-sunset','alpine-valley','northern-lights','cherry-blossom','desert-dunes','snowy-peaks'];
  const bgUrls = seeds.map(x => 'https://picsum.photos/seed/' + x + '/1920/1080');
  if (landmarks[regionCode]) bgUrls.unshift(landmarks[regionCode]);
  let cur = 0, front = 1;
  const bg1 = document.getElementById('bg1'), bg2 = document.getElementById('bg2');
  function show(i) {
    const img = new Image();
    img.onload = () => {
      const el = front === 1 ? bg1 : bg2, other = front === 1 ? bg2 : bg1;
      el.style.backgroundImage = 'url(' + img.src + ')';
      el.classList.add('on'); other.classList.remove('on'); front = front === 1 ? 2 : 1;
    };
    img.onerror = () => show(i + 1);
    img.src = bgUrls[i % bgUrls.length];
  }
  show(0); setInterval(() => show(++cur), 12000);
</script></body></html>`;
  return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

// Subscription endpoint: GET /<SUB_TOKEN> (default /sub) returns this
// node's vless:// URI as plain text, ready to import as a subscription.
// Set env SUB_TOKEN to rename the path (e.g. SUB_TOKEN=Ab12Cd34 -> /Ab12Cd34).
// Optional env LABEL overrides the node alias (default: Chinese region name).
function subscription(request, env) {
  const host = new URL(request.url).hostname;
  const uuid = (env.UUID || '').trim();
  const lines = proxyList(env).map(({ code }) => {
    const name = regionInfo(code)[0];
    const flag = FLAGS[code] || flagOf(code);
    const label = flag ? `${flag}.${name}` : name;
    const params = new URLSearchParams({
      encryption: 'none', security: 'tls', sni: host,
      type: 'ws', host: host, path: '/' + code,
    });
    return `vless://${uuid}@${host}:443?${params}#${encodeURIComponent(label)}`;
  });
  return new Response(lines.join('\n') + '\n', {
    status: 200,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export default {
  async fetch(request, env) {
    const uuid = (env.UUID || '').trim();
    if (!uuid || uuid === PLACEHOLDER_UUID) {
      return new Response('UUID is not configured. Set it once, before deploying.', { status: 500 });
    }
    if (request.headers.get('Upgrade') !== 'websocket') {
      const subPath = '/' + ((env.SUB_TOKEN || 'sub').trim().replace(/^\/+|\/+$/g, '') || 'sub');
      const url = new URL(request.url);
      if (url.pathname === subPath) return subscription(request, env);
      return homepage(env, (url.searchParams.get('r') || '').toLowerCase());
    }

    const wsCode = new URL(request.url).pathname.replace(/^\/+/, '').toLowerCase();
    const list = proxyList(env);
    const landing = (list.find(e => e.code === wsCode) || list[0] || {}).host || '';
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    // Current Cloudflare runtimes deliver binary frames as Blob by default
    // (websocket_standard_binary_type); this skeleton parses ArrayBuffers.
    server.binaryType = 'arraybuffer';
    server.accept();

    let remote = null;
    let writer = null;
    let first = true;

    server.addEventListener('message', async (event) => {
      try {
        // Defensive: accept Blob delivery too, in case binaryType is ignored.
        const data = event.data instanceof Blob
          ? await event.data.arrayBuffer()
          : event.data;
        if (first) {
          first = false;
          const parsed = parseHeader(data, uuid);
          if (!parsed) { server.close(1008, 'bad header or uuid'); return; }
          remote = await openStream(parsed.host, parsed.port, landing);
          writer = remote.writable.getWriter();
          // VLESS-style response header: version + 0x00 addon length.
          server.send(new Uint8Array([0, 0]));
          if (parsed.payload.length) await writer.write(parsed.payload);
          // Pipe target -> client.
          remote.readable.pipeTo(new WritableStream({
            write(chunk) { server.send(chunk); },
          })).catch(() => { try { server.close(); } catch {} });
        } else if (writer) {
          await writer.write(new Uint8Array(data));
        }
      } catch (err) {
        try { server.close(1011, 'relay error'); } catch {}
      }
    });

    server.addEventListener('close', async () => {
      try { await writer?.close(); } catch {}
      try { await remote?.close(); } catch {}
    });

    return new Response(null, { status: 101, webSocket: client });
  },
};
