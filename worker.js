// Cloudflare Worker — OBS 원격 제어 (대시보드에 이 코드 하나만 붙여넣으면 끝)

const ALLOWED_HOSTS = []; // 예: ['192.168.0.10'] — 비워두면 전체 허용(공개 배포 시 꼭 채우세요)

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/relay') return handleRelay(request, url);
    return new Response(HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
};

function handleRelay(request, url) {
  if (request.headers.get('Upgrade') !== 'websocket') {
    return new Response('Expected websocket', { status: 426 });
  }
  let target;
  try { target = new URL(url.searchParams.get('target')); } catch { return new Response('Bad target', { status: 400 }); }
  if (!['ws:', 'wss:'].includes(target.protocol)) return new Response('Bad target protocol', { status: 400 });
  if (ALLOWED_HOSTS.length && !ALLOWED_HOSTS.includes(target.hostname)) return new Response('Host not allowed', { status: 403 });

  const pair = new WebSocketPair();
  const [client, server] = Object.values(pair);
  server.accept();

  let upstream;
  try { upstream = new WebSocket(target.href, 'obswebsocket.json'); }
  catch { server.close(1011, 'Could not reach target'); return new Response(null, { status: 101, webSocket: client }); }

  const queue = [];
  upstream.addEventListener('open', () => { queue.forEach(m => upstream.send(m)); queue.length = 0; });
  upstream.addEventListener('message', e => { if (server.readyState === 1) server.send(e.data); });
  upstream.addEventListener('close', () => { try { server.close(); } catch {} });
  upstream.addEventListener('error', () => { try { server.close(); } catch {} });

  server.addEventListener('message', e => { if (upstream.readyState === 1) upstream.send(e.data); else queue.push(e.data); });
  server.addEventListener('close', () => { try { upstream.close(); } catch {} });
  server.addEventListener('error', () => { try { upstream.close(); } catch {} });

  return new Response(null, { status: 101, webSocket: client });
}

const HTML = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>OBS 원격 제어</title>
<style>
:root{
  --bg:#0d1526;--bar:#111a2e;--card:#17213a;--card2:#1c2944;--line:#26304a;
  --ink:#eef1f7;--mute:#8793ab;--acc:#3ba7e0;--live:#e04f4f;--rec:#e04f4f;--green:#3ec97f;--amber:#eaa93c;
  --r:14px
}
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:var(--bg)}
body{color:var(--ink);font:16px/1.4 Pretendard,"Noto Sans KR","Apple SD Gothic Neo",system-ui,sans-serif}
button,input,textarea{font:inherit;color:inherit}
button{border:1px solid var(--line);background:var(--card2);color:var(--ink);border-radius:10px;min-height:46px;padding:0 14px;cursor:pointer}
button:active{filter:brightness(1.1)}
button:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid var(--acc);outline-offset:2px}
.pill{font-size:.72rem;font-weight:700;padding:4px 9px;border-radius:99px;letter-spacing:.02em}
.pill.live{background:var(--live);color:#fff}
.pill.rec{background:var(--rec);color:#fff}

#login{max-width:480px;margin:0 auto;padding:40px 20px 20px}
#login h1{font-size:1.25rem;margin:0 0 4px}
#login .sub{color:var(--mute);margin:0 0 22px;font-size:.9rem}
#login label{display:block;font-weight:600;margin:14px 0 6px;font-size:.92rem}
#login input[type=text],#login input[type=password],#login input[type=number]{width:100%;border:1px solid var(--line);border-radius:10px;padding:13px;background:var(--card)}
.addrgrid{display:grid;grid-template-columns:2fr 1fr;gap:10px}
.chk{display:flex;gap:10px;align-items:flex-start;font-weight:400;margin-top:16px;color:var(--mute);font-size:.88rem}
.chk input{margin-top:4px;width:18px;height:18px}
.primary{background:var(--acc);border-color:var(--acc);color:#07111f;font-weight:700;width:100%;margin-top:20px}
.err{color:#ff8b8b;min-height:1.4em;margin-top:12px;font-size:.9rem}

#app{display:none;padding-bottom:70px}
.topbar{position:sticky;top:0;z-index:5;background:var(--bar);padding:12px 16px;padding-top:calc(12px + env(safe-area-inset-top));display:flex;align-items:center;gap:10px;border-bottom:1px solid var(--line)}
.dot{width:9px;height:9px;border-radius:50%;background:var(--green);flex-shrink:0}
.connwrap{flex:1;min-width:0}
.connwrap .name{font-size:.82rem;color:var(--mute)}
.connwrap .state{font-size:.78rem;color:var(--green);font-weight:600}
.topbar .pills{display:flex;gap:6px}
.iconbtn{width:40px;height:40px;min-height:40px;padding:0;border-radius:10px;background:var(--card2);display:flex;align-items:center;justify-content:center;font-size:1.05rem}

.scenebar{position:sticky;top:60px;z-index:4;background:var(--bg);padding:10px 16px;display:flex;align-items:center;gap:10px;border-bottom:1px solid var(--line)}
.scenebar select{flex:1;min-width:0;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px;appearance:none;font-weight:600}
.scenebar .pills{display:flex;gap:6px;flex-shrink:0}

main{padding:16px}
.tab{display:none}
.tab.on{display:block}

.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:16px;margin-bottom:14px}
.card h2{display:flex;align-items:center;gap:8px;font-size:.95rem;margin:0 0 12px;font-weight:700}
.card h2 .tc{color:var(--mute);font-weight:500;font-size:.82rem;margin-left:auto}
.empty{color:var(--mute);text-align:center;padding:22px 4px;font-size:.92rem}

.rowline{display:flex;justify-content:space-between;align-items:baseline;margin:8px 0;font-size:.9rem}
.rowline .l{color:var(--mute)}
.bigbtn{width:100%;min-height:54px;font-weight:700;font-size:1rem;margin-top:12px;border-radius:12px}
.bigbtn.stream{background:var(--live);border-color:var(--live);color:#fff}
.bigbtn.rec{background:var(--rec);border-color:var(--rec);color:#fff}
.bigbtn.amber{background:var(--amber);border-color:var(--amber);color:#2b1c00}
.two{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}
.pvbox{position:relative;width:100%;aspect-ratio:16/9;background:#060a14;border-radius:10px;overflow:hidden;display:flex;align-items:center;justify-content:center;margin-bottom:8px}
.pvbox img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:none}
.pvbox span{color:#5c6a85;padding:0 16px;text-align:center;font-size:.88rem}
.pvcap{color:var(--mute);font-size:.85rem}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:14px 8px}
.stat{text-align:center}
.stat .ic{font-size:.78rem;color:var(--mute)}
.stat b{display:block;font-size:1.15rem;margin-top:3px;word-break:break-all}

.deckgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px}
.deckbtn{min-height:120px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;border-radius:14px;font-weight:700;background:var(--card);border:1px solid var(--line)}
.deckbtn .ico{font-size:1.6rem}
.deckbtn.red{background:#2c1420;border-color:var(--live);color:#ff9e9e}

.scenegrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.scenecell{min-height:64px;text-align:left;font-weight:700;word-break:break-word;background:var(--card)}
.scenecell.cur{background:var(--acc);border-color:var(--acc);color:#07111f}

.srcrow{display:flex;align-items:center;gap:12px;padding:14px;background:var(--card);border:1px solid var(--line);border-radius:12px;margin-bottom:10px}
.srcrow .nm{flex:1;min-width:0;word-break:break-word;font-weight:600}
.sw{width:48px;height:26px;accent-color:var(--acc)}

.auditem{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:10px}
.auditem .top{display:flex;align-items:center;gap:10px;margin-bottom:10px}
.auditem .nm{flex:1;min-width:0;font-weight:600;word-break:break-word}
.auditem .db{color:var(--mute);font-size:.82rem;min-width:60px;text-align:right}
.mutebtn{width:38px;height:38px;min-height:38px;border-radius:50%;padding:0;display:flex;align-items:center;justify-content:center;background:var(--green)}
.mutebtn.on{background:var(--live)}
.meter{height:7px;border-radius:4px;background:#2a3450;overflow:hidden;margin-bottom:8px}
.meter i{display:block;height:100%;background:linear-gradient(90deg,var(--green),var(--amber) 70%,var(--live))}
.vol{width:100%;accent-color:var(--acc);height:28px}

.togglerow{display:flex;align-items:center;gap:12px}
.togglerow .nm{flex:1;font-weight:700}
.statepill{padding:5px 12px;border-radius:99px;font-size:.78rem;font-weight:700;background:#2a3450;color:var(--mute)}
.statepill.on{background:var(--green);color:#07301b}
.info{display:flex;gap:10px;color:var(--mute);font-size:.86rem;align-items:flex-start}

.statlist .rowline{border-bottom:1px solid var(--line);padding-bottom:8px;margin-bottom:8px}
.statlist .rowline:last-child{border:0;margin:0;padding:0}

textarea{width:100%;border:1px solid var(--line);border-radius:10px;padding:12px;background:var(--card2);resize:vertical}
input[type=text].flat{width:100%;border:1px solid var(--line);border-radius:10px;padding:12px;background:var(--card2)}
pre{background:#060a14;color:#c6d3e8;border-radius:10px;padding:12px;overflow:auto;max-height:300px;font-size:.82rem;white-space:pre-wrap;word-break:break-all;margin-top:10px}

nav{position:fixed;left:0;right:0;bottom:0;background:var(--bar);border-top:1px solid var(--line);display:flex;padding-bottom:env(safe-area-inset-bottom);z-index:6}
nav button{flex:1;border:0;border-radius:0;min-height:60px;background:none;color:var(--mute);font-size:.72rem;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px}
nav button .ic{font-size:1.15rem}
nav button.on{color:var(--acc)}

#toast{position:fixed;left:50%;bottom:86px;transform:translateX(-50%);background:#232f4d;color:#fff;padding:10px 16px;border-radius:10px;display:none;max-width:90%;z-index:9;font-size:.9rem;box-shadow:0 6px 20px rgba(0,0,0,.4)}
</style>
</head>
<body>

<div id="login">
  <h1>OBS 원격 제어</h1>
  <p class="sub">OBS의 웹소켓 주소를 입력하면 이 화면에서 OBS를 조작할 수 있어요.</p>
  <label for="addr">주소 / 포트</label>
  <div class="addrgrid">
    <input type="text" id="addr" placeholder="192.168.0.10" autocapitalize="off" autocomplete="off">
    <input type="number" id="port" placeholder="4455" inputmode="numeric">
  </div>
  <label for="pw">비밀번호</label>
  <input type="password" id="pw" placeholder="OBS에 설정한 서버 비밀번호" autocomplete="off">
  <button class="primary" id="go">연결</button>
  <div class="err" id="msg" role="status"></div>
</div>

<div id="app">
  <div class="topbar">
    <span class="dot"></span>
    <div class="connwrap">
      <div class="name" id="verName">OBS</div>
      <div class="state">Connected</div>
    </div>
    <div class="pills"><span class="pill live" id="pLive" style="display:none">LIVE</span><span class="pill rec" id="pRec" style="display:none">REC</span></div>
    <button class="iconbtn" id="bye" aria-label="연결 해제" title="연결 해제">⏻</button>
  </div>
  <div class="scenebar">
    <select id="sceneSel" aria-label="프로그램 장면 선택"></select>
    <div class="pills"><span class="pill live" id="pLive2" style="display:none">LIVE</span><span class="pill rec" id="pRec2" style="display:none">REC</span></div>
  </div>

  <main>
    <section class="tab on" id="t-dash">
      <div class="card">
        <h2>📡 방송 <span class="tc" id="streamTc">-</span></h2>
        <div class="rowline"><span class="l">비트레이트</span><span id="dBitrate">-</span></div>
        <div class="rowline"><span class="l">누락 프레임</span><span id="dDrop">-</span></div>
        <button class="bigbtn stream" id="bStream">방송 시작</button>
      </div>
      <div class="card">
        <h2>⏺ 녹화 <span class="tc" id="recTc">-</span></h2>
        <div class="rowline"><span class="l">파일 크기</span><span id="dFile">-</span></div>
        <div class="two">
          <button class="bigbtn rec" id="bRecord" style="margin-top:0">녹화 시작</button>
          <button class="bigbtn amber" id="bPause" style="margin-top:0">일시정지</button>
        </div>
      </div>
      <div class="card">
        <h2>🖥 라이브 프리뷰</h2>
        <div class="pvbox"><img id="pv" alt="라이브 프리뷰"><span id="pvmsg">프리뷰를 불러오는 중…</span></div>
        <div class="pvcap" id="pvcap"></div>
      </div>
      <div class="card">
        <h2>📈 성능</h2>
        <div class="stats">
          <div class="stat"><span class="ic">CPU</span><b id="sCpu">-</b></div>
          <div class="stat"><span class="ic">FPS</span><b id="sFps">-</b></div>
          <div class="stat"><span class="ic">렌더</span><b id="sRender">-</b></div>
          <div class="stat"><span class="ic">메모리</span><b id="sMem">-</b></div>
          <div class="stat"><span class="ic">누락</span><b id="sSkip">-</b></div>
          <div class="stat"><span class="ic">디스크</span><b id="sDisk">-</b></div>
        </div>
      </div>
    </section>

    <section class="tab" id="t-deck">
      <div class="deckgrid" id="deck"></div>
    </section>

    <section class="tab" id="t-scenes">
      <div class="card">
        <h2>🖼 장면</h2>
        <div class="scenegrid" id="scenes"></div>
      </div>
    </section>

    <section class="tab" id="t-sources">
      <p class="pvcap" id="curName" style="margin-bottom:12px"></p>
      <div id="sources"></div>
    </section>

    <section class="tab" id="t-audio">
      <div id="audio"></div>
    </section>

    <section class="tab" id="t-studio">
      <div class="card">
        <div class="togglerow">
          <span style="font-size:1.3rem">🖥</span>
          <span class="nm">스튜디오 모드</span>
          <button class="statepill" id="studioToggle">OFF</button>
        </div>
      </div>
      <div class="card info">
        <span>ⓘ</span>
        <span>스튜디오 모드를 켜면 프리뷰 화면을 미리 보며 전환할 수 있어요. 켠 뒤 고급 탭에서 TriggerStudioModeTransition 요청으로 전환할 수 있어요.</span>
      </div>
      <div class="card">
        <h2>가상 카메라 · 리플레이</h2>
        <div class="two">
          <button id="bVcam">가상 카메라</button>
          <button id="bRb">리플레이 버퍼</button>
        </div>
        <button id="bSave" style="width:100%;margin-top:10px">리플레이 저장</button>
      </div>
    </section>

    <section class="tab" id="t-status">
      <div class="card">
        <h2>⚙ 구성</h2>
        <div class="rowline"><span class="l">프로필</span><span id="cProfile">-</span></div>
        <div class="rowline"><span class="l">장면 모음</span><span id="cScenes">-</span></div>
      </div>
      <div class="card">
        <h2>📡 방송 <span class="pill live" id="pLive3" style="display:none">LIVE</span><span class="tc" id="statStreamTc">-</span></h2>
        <div class="rowline"><span class="l">비트레이트</span><span id="statBitrate">-</span></div>
        <div class="rowline"><span class="l">누락 프레임</span><span id="statDrop">-</span></div>
        <div class="rowline"><span class="l">전송량</span><span id="statSent">-</span></div>
      </div>
      <div class="card">
        <h2>⏺ 녹화 <span class="pill rec" id="pRec3" style="display:none">REC</span><span class="tc" id="statRecTc">-</span></h2>
        <div class="rowline"><span class="l">파일 크기</span><span id="statFile">-</span></div>
      </div>
      <div class="card statlist">
        <h2>📈 성능</h2>
        <div class="rowline"><span class="l">CPU 사용량</span><span id="pCpu">-</span></div>
        <div class="rowline"><span class="l">FPS</span><span id="pFps">-</span></div>
        <div class="rowline"><span class="l">평균 렌더 시간</span><span id="pRender">-</span></div>
        <div class="rowline"><span class="l">렌더 누락</span><span id="pRskip">-</span></div>
        <div class="rowline"><span class="l">출력 누락</span><span id="pOskip">-</span></div>
        <div class="rowline"><span class="l">메모리</span><span id="pMem">-</span></div>
        <div class="rowline"><span class="l">디스크 여유 공간</span><span id="pDisk">-</span></div>
      </div>
      <div class="card">
        <h2>🛠 고급 — 직접 요청 보내기</h2>
        <label for="rtype" style="display:block;font-weight:600;margin:4px 0 6px;font-size:.9rem">요청 이름</label>
        <input type="text" class="flat" id="rtype" list="rlist" placeholder="예: GetVersion" autocapitalize="off" autocomplete="off">
        <datalist id="rlist"></datalist>
        <label for="rdata" style="display:block;font-weight:600;margin:12px 0 6px;font-size:.9rem">요청 데이터 (JSON)</label>
        <textarea id="rdata" rows="4" placeholder='{"sceneName":"장면"}'></textarea>
        <button class="primary" id="rsend">보내기</button>
        <pre id="rout">응답이 여기에 표시돼요.</pre>
      </div>
    </section>
  </main>
</div>

<nav id="nav" style="display:none">
  <button data-t="dash" class="on"><span class="ic">▦</span>Dash</button>
  <button data-t="deck"><span class="ic">▣</span>Deck</button>
  <button data-t="scenes"><span class="ic">▤</span>Scenes</button>
  <button data-t="sources"><span class="ic">◆</span>Sources</button>
  <button data-t="audio"><span class="ic">♪</span>Audio</button>
  <button data-t="studio"><span class="ic">▭</span>Studio</button>
  <button data-t="status"><span class="ic">📶</span>Status</button>
</nav>
<div id="toast" role="alert"></div>

<script>
const \$=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let ws,pend={},rid=0,cur='',scenes=[],items=[],audio=[],timer,ready=false,tt,ptimer,vh=360,pvBusy=false;

const RELAY = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/relay';

function sha256(m){
  const H=[],K=[];let pc=0;
  for(let c=2;pc<64;c++){let p=1;for(let i=2;i*i<=c;i++)if(c%i==0){p=0;break}
    if(p){if(pc<8)H[pc]=(Math.pow(c,.5)%1)*4294967296|0;K[pc++]=(Math.pow(c,1/3)%1)*4294967296|0}}
  const l=m.length,n=((l+9+63)>>6)<<6,b=new Uint8Array(n);b.set(m);b[l]=128;
  const dv=new DataView(b.buffer);dv.setUint32(n-4,(l*8)>>>0);dv.setUint32(n-8,Math.floor(l*8/4294967296));
  const w=new Array(64);
  for(let o=0;o<n;o+=64){
    for(let i=0;i<16;i++)w[i]=dv.getInt32(o+i*4);
    for(let i=16;i<64;i++){const a=w[i-15],c=w[i-2];
      w[i]=(w[i-16]+((a>>>7|a<<25)^(a>>>18|a<<14)^(a>>>3))+w[i-7]+((c>>>17|c<<15)^(c>>>19|c<<13)^(c>>>10)))|0}
    let [a,B,C,D,E,F,G,Q]=H;
    for(let i=0;i<64;i++){
      const t1=(Q+((E>>>6|E<<26)^(E>>>11|E<<21)^(E>>>25|E<<7))+((E&F)^(~E&G))+K[i]+w[i])|0;
      const t2=(((a>>>2|a<<30)^(a>>>13|a<<19)^(a>>>22|a<<10))+((a&B)^(a&C)^(B&C)))|0;
      Q=G;G=F;F=E;E=(D+t1)|0;D=C;C=B;B=a;a=(t1+t2)|0}
    [a,B,C,D,E,F,G,Q].forEach((v,i)=>H[i]=(H[i]+v)|0);
  }
  const out=new Uint8Array(32),ov=new DataView(out.buffer);H.forEach((v,i)=>ov.setInt32(i*4,v));return out;
}
const u8=s=>new TextEncoder().encode(s);
const b64=a=>btoa(String.fromCharCode(...a));

function req(type,data){
  return new Promise((res,rej)=>{
    if(!ws||ws.readyState!==1)return rej(new Error('연결되어 있지 않아요'));
    const id=String(++rid);pend[id]={res,rej};
    ws.send(JSON.stringify({op:6,d:{requestType:type,requestId:id,requestData:data||{}}}));
  });
}
function toast(t){const e=\$('#toast');e.textContent=t;e.style.display='block';clearTimeout(tt);tt=setTimeout(()=>e.style.display='none',2600)}
const act=(type,data)=>req(type,data).catch(e=>toast(e.message));

function connect(){
  const addr=\$('#addr').value.trim();
  const port=\$('#port').value.trim()||'4455';
  const pw=\$('#pw').value;
  if(!addr)return \$('#msg').textContent='주소를 입력하세요.';
  const target='ws://'+addr+':'+port;
  try{localStorage.setItem('obsAddr',addr);localStorage.setItem('obsPort',port)}catch{}
  \$('#msg').textContent='연결 중…';ready=false;
  const full=RELAY+'?target='+encodeURIComponent(target);
  try{ws=new WebSocket(full,'obswebsocket.json')}catch(e){return \$('#msg').textContent='주소 형식이 올바르지 않아요.'}
  ws.onmessage=e=>onMsg(JSON.parse(e.data),pw);
  ws.onclose=e=>{
    clearInterval(timer);clearInterval(ptimer);Object.values(pend).forEach(p=>p.rej(new Error('연결 끊김')));pend={};
    \$('#app').style.display='none';\$('#nav').style.display='none';\$('#login').style.display='block';
    \$('#msg').textContent=e.code===4009?'비밀번호가 맞지 않아요.':ready?'연결이 끊겼어요. 다시 연결해 주세요.':'연결하지 못했어요. 주소와 포트, OBS의 웹소켓 서버 설정을 확인하세요.';
  };
}
function onMsg(m,pw){
  const d=m.d;
  if(m.op===0){
    const idf={rpcVersion:1},a=d.authentication;
    if(a)idf.authentication=b64(sha256(u8(b64(sha256(u8(pw+a.salt)))+a.challenge)));
    ws.send(JSON.stringify({op:1,d:idf}));
  }else if(m.op===2){ready=true;start()}
  else if(m.op===5)onEvent(d);
  else if(m.op===7){
    const p=pend[d.requestId];if(!p)return;delete pend[d.requestId];
    d.requestStatus.result?p.res(d.responseData||{}):p.rej(new Error(d.requestStatus.comment||('오류 '+d.requestStatus.code)));
  }
}
async function start(){
  \$('#login').style.display='none';\$('#app').style.display='block';\$('#nav').style.display='flex';\$('#msg').textContent='';
  loadScenes();loadAudio();poll();timer=setInterval(poll,2000);
  req('GetVersion').then(v=>{
    \$('#verName').textContent='OBS '+v.obsVersion;
    \$('#rlist').innerHTML=v.availableRequests.map(r=>\`<option value="\${esc(r)}">\`).join('');
  }).catch(()=>{});
  req('GetVideoSettings').then(v=>{vh=Math.round(640*v.baseHeight/v.baseWidth)}).catch(()=>{});
  req('GetProfileList').then(p=>\$('#cProfile').textContent=p.currentProfileName).catch(()=>{});
  req('GetSceneCollectionList').then(p=>\$('#cScenes').textContent=p.currentSceneCollectionName).catch(()=>{});
  req('GetStudioModeEnabled').then(s=>setStudio(s.studioModeEnabled)).catch(()=>{});
  ptimer=setInterval(preview,700);preview();
  drawDeck();
}

async function loadScenes(){
  try{const r=await req('GetSceneList');cur=r.currentProgramSceneName;scenes=r.scenes.map(s=>s.sceneName).reverse();drawScenes();loadItems()}catch(e){toast(e.message)}
}
function drawScenes(){
  \$('#sceneSel').innerHTML=scenes.map(n=>\`<option value="\${esc(n)}" \${n===cur?'selected':''}>\${esc(n)}</option>\`).join('');
  \$('#scenes').innerHTML=scenes.length?scenes.map(n=>\`<button class="scenecell\${n===cur?' cur':''}" data-n="\${esc(n)}">\${esc(n)}</button>\`).join(''):'<div class="empty">장면이 없어요.</div>';
  \$('#curName').textContent='현재 장면: '+cur;
  \$('#pvcap').textContent='프로그램 화면: '+cur;
}
async function loadItems(){
  try{const r=await req('GetSceneItemList',{sceneName:cur});items=r.sceneItems.reverse();drawItems()}catch(e){toast(e.message)}
}
function drawItems(){
  \$('#sources').innerHTML=items.length?items.map(i=>\`<div class="srcrow"><span class="nm">\${esc(i.sourceName)}</span><input class="sw" type="checkbox" data-id="\${i.sceneItemId}" \${i.sceneItemEnabled?'checked':''} aria-label="\${esc(i.sourceName)} 표시"></div>\`).join(''):'<div class="empty">이 장면에는 소스가 없어요.</div>';
}

async function loadAudio(){
  try{
    const r=await req('GetInputList'),list=[];
    await Promise.all(r.inputs.map(async i=>{
      try{const v=await req('GetInputVolume',{inputName:i.inputName}),m=await req('GetInputMute',{inputName:i.inputName});
        list.push({n:i.inputName,db:v.inputVolumeDb,mute:m.inputMuted})}catch{}}));
    audio=list.sort((a,b)=>a.n.localeCompare(b.n));drawAudio();
  }catch(e){toast(e.message)}
}
function drawAudio(){
  \$('#audio').innerHTML=audio.length?audio.map((a,i)=>\`
    <div class="auditem" data-i="\${i}">
      <div class="top"><span class="nm">\${esc(a.n)}</span><span class="db">\${fmtDb(a.db)}</span>
        <button class="mutebtn\${a.mute?' on':''}" aria-label="\${esc(a.n)} 음소거">\${a.mute?'🔇':'🔊'}</button></div>
      <div class="meter"><i style="width:\${Math.max(0,Math.min(100,(a.db+60)/60*100))}%"></i></div>
      <input class="vol" type="range" min="-100" max="0" step="0.5" value="\${Math.max(-100,a.db)}" aria-label="\${esc(a.n)} 볼륨">
    </div>\`).join(''):'<div class="empty card">오디오 입력이 없어요.</div>';
}
const fmtDb=v=>v<=-100?'-∞ dB':v.toFixed(1)+' dB';
const audioCard=n=>[...document.querySelectorAll('#audio .auditem')].find(c=>audio[c.dataset.i]?.n===n);

function drawDeck(){
  \$('#deck').innerHTML=\`
    <button class="deckbtn red" id="dStream"><span class="ico">📡</span>방송 종료</button>
    <button class="deckbtn red" id="dRecord"><span class="ico">⏺</span>녹화 종료</button>
    <button class="deckbtn" id="dPause"><span class="ico">⏸</span>녹화 일시정지</button>
    <button class="deckbtn" id="dVcam"><span class="ico">📷</span>가상 카메라</button>
    <button class="deckbtn" id="dRb"><span class="ico">↺</span>리플레이 버퍼</button>
    <button class="deckbtn" id="dSave"><span class="ico">💾</span>리플레이 저장</button>\`;
  \$('#dStream').onclick=()=>act('ToggleStream');
  \$('#dRecord').onclick=()=>act('ToggleRecord');
  \$('#dPause').onclick=()=>act('ToggleRecordPause');
  \$('#dVcam').onclick=()=>act('ToggleVirtualCam');
  \$('#dRb').onclick=()=>act('ToggleReplayBuffer');
  \$('#dSave').onclick=()=>act('SaveReplayBuffer');
}

function tc(s){const h=Math.floor(s/3600),m=Math.floor(s%3600/60),sec=Math.floor(s%60);return [h,m,sec].map(n=>String(n).padStart(2,'0')).join(':')}
async function poll(){
  try{
    const [s,r,st]=await Promise.all([req('GetStreamStatus'),req('GetRecordStatus'),req('GetStats')]);
    const live=s.outputActive,rec=r.outputActive;
    ['pLive','pLive2','pLive3'].forEach(id=>\$('#'+id).style.display=live?'inline-block':'none');
    ['pRec','pRec2','pRec3'].forEach(id=>\$('#'+id).style.display=rec?'inline-block':'none');

    \$('#streamTc').textContent=live?tc(s.outputDuration/1000):'대기 중';
    \$('#dBitrate').textContent=live&&s.outputBytes?Math.round(s.outputBytes*8/1024/Math.max(1,s.outputDuration/1000))+' Kbps':'-';
    \$('#dDrop').textContent=live?\`\${s.outputSkippedFrames} / \${s.outputTotalFrames} (\${s.outputTotalFrames?(s.outputSkippedFrames/s.outputTotalFrames*100).toFixed(2):'0.00'}%)\`:'-';
    \$('#bStream').textContent=live?'방송 종료':'방송 시작';

    \$('#recTc').textContent=rec?tc(r.outputDuration/1000):'대기 중';
    \$('#dFile').textContent=rec?(r.outputBytes/1048576).toFixed(1)+' MB':'-';
    \$('#bRecord').textContent=rec?'녹화 종료':'녹화 시작';
    \$('#bPause').textContent=r.outputPaused?'이어하기':'일시정지';
    \$('#bPause').disabled=!rec;

    \$('#sCpu').textContent=st.cpuUsage.toFixed(1)+'%';
    \$('#sFps').textContent=st.activeFps.toFixed(1);
    \$('#sRender').textContent=st.averageFrameRenderTime.toFixed(1)+'ms';
    \$('#sMem').textContent=Math.round(st.memoryUsage)+'MB';
    \$('#sSkip').textContent=st.outputSkippedFrames+'/'+st.outputTotalFrames;
    \$('#sDisk').textContent=(st.availableDiskSpace/1024).toFixed(1)+'GB';

    \$('#statStreamTc').textContent=\$('#streamTc').textContent;
    \$('#statBitrate').textContent=\$('#dBitrate').textContent;
    \$('#statDrop').textContent=\$('#dDrop').textContent;
    \$('#statSent').textContent=live?(s.outputBytes/1073741824).toFixed(2)+' GB':'-';
    \$('#statRecTc').textContent=\$('#recTc').textContent;
    \$('#statFile').textContent=\$('#dFile').textContent;
    \$('#pCpu').textContent=\$('#sCpu').textContent;
    \$('#pFps').textContent=\$('#sFps').textContent;
    \$('#pRender').textContent=\$('#sRender').textContent;
    \$('#pRskip').textContent=st.renderSkippedFrames+' / '+st.renderTotalFrames;
    \$('#pOskip').textContent=st.outputSkippedFrames+' / '+st.outputTotalFrames;
    \$('#pMem').textContent=\$('#sMem').textContent;
    \$('#pDisk').textContent=\$('#sDisk').textContent;
  }catch{}
}

async function preview(){
  if(pvBusy||!ready||!cur||document.hidden||!\$('#t-dash').classList.contains('on'))return;
  pvBusy=true;
  try{
    const r=await req('GetSourceScreenshot',{sourceName:cur,imageFormat:'jpeg',imageWidth:640,imageHeight:vh,imageCompressionQuality:55});
    \$('#pv').src=r.imageData;\$('#pv').style.display='block';\$('#pvmsg').style.display='none';
  }catch(e){\$('#pv').style.display='none';\$('#pvmsg').style.display='block';\$('#pvmsg').textContent='프리뷰를 가져오지 못했어요: '+e.message}
  pvBusy=false;
}

function setStudio(on){
  \$('#studioToggle').textContent=on?'ON':'OFF';
  \$('#studioToggle').classList.toggle('on',on);
}

function onEvent(d){
  const t=d.eventType,e=d.eventData||{};
  if(t==='CurrentProgramSceneChanged'){cur=e.sceneName;drawScenes();loadItems()}
  else if(t==='SceneListChanged')loadScenes();
  else if(['SceneItemEnableStateChanged','SceneItemCreated','SceneItemRemoved','SceneItemListReindexed'].includes(t)){if(e.sceneName===cur)loadItems()}
  else if(['InputCreated','InputRemoved','InputNameChanged'].includes(t))loadAudio();
  else if(t==='InputMuteStateChanged'){const c=audioCard(e.inputName);if(c){const a=audio[c.dataset.i];a.mute=e.inputMuted;const b=c.querySelector('.mutebtn');b.classList.toggle('on',a.mute);b.textContent=a.mute?'🔇':'🔊'}}
  else if(t==='InputVolumeChanged'){const c=audioCard(e.inputName);if(c){audio[c.dataset.i].db=e.inputVolumeDb;c.querySelector('.db').textContent=fmtDb(e.inputVolumeDb);c.querySelector('.meter i').style.width=Math.max(0,Math.min(100,(e.inputVolumeDb+60)/60*100))+'%';const r=c.querySelector('.vol');if(document.activeElement!==r)r.value=Math.max(-100,e.inputVolumeDb)}}
  else if(t==='StreamStateChanged'||t==='RecordStateChanged')poll();
  else if(t==='StudioModeStateChanged')setStudio(e.studioModeEnabled);
  else if(t==='ExitStarted')toast('OBS가 종료되고 있어요');
}

\$('#go').onclick=connect;
\$('#pw').onkeydown=\$('#addr').onkeydown=\$('#port').onkeydown=e=>{if(e.key==='Enter')connect()};
\$('#bye').onclick=()=>{ready=false;ws&&ws.close();\$('#msg').textContent=''};
\$('#nav').onclick=e=>{const b=e.target.closest('button');const t=b&&b.dataset.t;if(!t)return;
  document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('on',x===b));
  document.querySelectorAll('.tab').forEach(s=>s.classList.toggle('on',s.id==='t-'+t));
  if(t==='dash')preview()};
\$('#sceneSel').onchange=e=>act('SetCurrentProgramScene',{sceneName:e.target.value});
\$('#scenes').onclick=e=>{const b=e.target.closest('button');const n=b&&b.dataset.n;if(n)act('SetCurrentProgramScene',{sceneName:n})};
\$('#sources').onchange=e=>{const id=e.target.dataset.id;if(id)act('SetSceneItemEnabled',{sceneName:cur,sceneItemId:+id,sceneItemEnabled:e.target.checked})};
let vt=0;
\$('#audio').addEventListener('input',e=>{if(!e.target.classList.contains('vol'))return;
  const c=e.target.closest('.auditem'),a=audio[c.dataset.i],v=+e.target.value;a.db=v;c.querySelector('.db').textContent=fmtDb(v);c.querySelector('.meter i').style.width=Math.max(0,Math.min(100,(v+60)/60*100))+'%';
  const now=Date.now();if(now-vt<60)return;vt=now;act('SetInputVolume',{inputName:a.n,inputVolumeDb:v})});
\$('#audio').addEventListener('change',e=>{if(!e.target.classList.contains('vol'))return;const a=audio[e.target.closest('.auditem').dataset.i];act('SetInputVolume',{inputName:a.n,inputVolumeDb:+e.target.value})});
\$('#audio').addEventListener('click',e=>{const b=e.target.closest('.mutebtn');if(!b)return;act('ToggleInputMute',{inputName:audio[b.closest('.auditem').dataset.i].n})});
\$('#bStream').onclick=()=>act('ToggleStream');
\$('#bRecord').onclick=()=>act('ToggleRecord');
\$('#bPause').onclick=()=>act('ToggleRecordPause');
\$('#bVcam').onclick=()=>act('ToggleVirtualCam');
\$('#bRb').onclick=()=>act('ToggleReplayBuffer');
\$('#bSave').onclick=()=>act('SaveReplayBuffer');
\$('#studioToggle').onclick=async()=>{try{const s=await req('GetStudioModeEnabled');await act('SetStudioModeEnabled',{studioModeEnabled:!s.studioModeEnabled})}catch(e){toast(e.message)}};
\$('#rsend').onclick=async()=>{
  const out=\$('#rout');let data={};
  try{data=\$('#rdata').value.trim()?JSON.parse(\$('#rdata').value):{}}catch{return out.textContent='JSON 형식이 올바르지 않아요.'}
  try{out.textContent=JSON.stringify(await req(\$('#rtype').value.trim(),data),null,2)}catch(e){out.textContent='오류: '+e.message}
};
try{\$('#addr').value=localStorage.getItem('obsAddr')||'';\$('#port').value=localStorage.getItem('obsPort')||''}catch{}
</script>
</body>
</html>`;
