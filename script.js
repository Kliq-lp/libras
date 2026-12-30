// Libras que fala — protótipo por regras dos 21 pontos (MediaPipe HandLandmarker)
// Honesto: reconhece só sinais cuja configuração de dedos/movimento simples dá pra distinguir.
// Libras completa tem movimento, expressão facial e variação regional — isto é um começo.
const $ = id => document.getElementById(id);
const video = $('camera'), tela = $('tela'), ctx = tela.getContext('2d');
const statusEl = $('status'), inicio = $('inicio'), erroEl = $('erro'), passosEl = $('passos');
const controlesEl = $('controles'), btnCamera = $('btn-camera'), btnTrocar = $('btn-trocar'), btnRetry = $('btn-retry');
const palavraEl = $('palavra'), palavraTexto = $('palavra-texto'), palavraEmoji = $('palavra-emoji'), progresso = $('palavra-progresso');
const params = new URLSearchParams(location.search);
const demo = params.has('demo');

const SINAIS = [
  { id:'bonito', palavra:'BONITO', fala:'bonito', emoji:'✨', como:'Mão aberta com dedos separados na frente do rosto, fazendo um círculo e fechando em “A” na frente do queixo. Aqui: abra a mão no alto e feche embaixo.' },
  { id:'amor', palavra:'EU TE AMO', fala:'eu te amo', emoji:'🤟', como:'Polegar, indicador e mindinho esticados; médio e anelar dobrados. (Sinal popular do “I love you”; em Libras, AMOR também se faz com as mãos cruzadas no peito.)' },
  { id:'oi', palavra:'OI', fala:'oi', emoji:'👋', como:'Mão aberta acenando de um lado pro outro, perto da altura da cabeça.' },
  { id:'obrigado', palavra:'OBRIGADO', fala:'obrigado', emoji:'🙏', como:'Mão aberta com dedos juntos perto do queixo, movendo pra frente. Aqui: comece perto do rosto e desça a mão aberta.' },
  { id:'legal', palavra:'LEGAL', fala:'legal', emoji:'👌', como:'Polegar e indicador formando um círculo (OK), os outros três dedos esticados.' },
  { id:'paz', palavra:'PAZ', fala:'paz', emoji:'✌️', como:'Indicador e médio esticados e separados em V. (Gesto popular da paz; em Libras o sinal é com as duas mãos em “P”.)' },
  { id:'sim', palavra:'SIM', fala:'sim', emoji:'✅', como:'Mão fechada em “S” balançando pra baixo e pra cima pelo pulso, como um “sim” com a cabeça.' },
  { id:'nao', palavra:'NÃO', fala:'não', emoji:'🚫', como:'Indicador e médio esticados e juntinhos, balançando de um lado pro outro.' },
  { id:'bom', palavra:'BOM', fala:'bom', emoji:'👍', como:'Polegar pra cima, resto da mão fechado — positivo! (Em Libras, BOM também sai da boca com a mão abrindo.)' },
];
const porId = Object.fromEntries(SINAIS.map(s=>[s.id,s]));

// ---------- voz ----------
let vozLiberada = false;
window.__falou = [];
function liberarVoz(){
  if (vozLiberada) return; vozLiberada = true;
  try{ const u = new SpeechSynthesisUtterance(''); u.volume = 0; speechSynthesis.speak(u); }catch(e){}
}
addEventListener('pointerdown', liberarVoz, { once:false });
function falar(texto){
  window.__falou.push(texto);
  if (!('speechSynthesis' in window)) return;
  try{
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = 'pt-BR'; u.rate = .95;
    const v = speechSynthesis.getVoices().find(v=>/^pt[-_]BR/i.test(v.lang)) || speechSynthesis.getVoices().find(v=>/^pt/i.test(v.lang));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  }catch(e){}
}

// ---------- guia ----------
const guia = $('guia');
for (const s of SINAIS){
  const b = document.createElement('button');
  b.className = 'card'; b.type = 'button';
  b.innerHTML = `<div class="emoji">${s.emoji}</div><strong>${s.palavra}</strong><span>${s.como}</span>`;
  b.addEventListener('click', ()=>{ liberarVoz(); mostrarPalavra(s, 1); falar(s.fala); });
  guia.append(b);
}

// ---------- geometria dos 21 pontos ----------
const dist = (a,b)=>Math.hypot(a.x-b.x, a.y-b.y);
function caracteristicas(lm){
  const pulso = lm[0], tamanho = Math.max(.01, dist(pulso, lm[9]));
  const esticado = (ponta, meio)=>dist(lm[ponta], pulso) > dist(lm[meio], pulso) * 1.14;
  const ext = {
    polegar: dist(lm[4], lm[17]) > dist(lm[2], lm[17]) * 1.08 && dist(lm[4], lm[5]) > tamanho * .55,
    indicador: esticado(8,6), medio: esticado(12,10), anelar: esticado(16,14), mindinho: esticado(20,18),
  };
  const centro = { x:(lm[0].x+lm[5].x+lm[9].x+lm[13].x+lm[17].x)/5, y:(lm[0].y+lm[5].y+lm[9].y+lm[13].y+lm[17].y)/5 };
  return { lm, ext, centro, tamanho,
    abertura: dist(lm[8], lm[12]) / tamanho,           // indicador x médio: separado ou juntinho
    ok: dist(lm[4], lm[8]) < tamanho * .5 && ext.medio && ext.anelar && ext.mindinho,
    punho: !ext.indicador && !ext.medio && !ext.anelar && !ext.mindinho,
    aberta: ext.indicador && ext.medio && ext.anelar && ext.mindinho };
}

// histórico curto do centro da mão (aceno, balanço, sequência)
let historico = []; // {t,x,y,aberta,abertura,punho}
function oscilacao(eixo, janelaMs, amplitudeMin){
  const agora = performance.now();
  const pts = historico.filter(p=>agora-p.t < janelaMs);
  if (pts.length < 6) return false;
  let trocas = 0, ultimoSinal = 0, min = 1, max = 0;
  for (let i=1;i<pts.length;i++){
    const d = pts[i][eixo] - pts[i-1][eixo];
    min = Math.min(min, pts[i][eixo]); max = Math.max(max, pts[i][eixo]);
    if (Math.abs(d) < .004) continue;
    const sinal = Math.sign(d);
    if (ultimoSinal && sinal !== ultimoSinal) trocas++;
    ultimoSinal = sinal;
  }
  return trocas >= 2 && (max-min) > amplitudeMin;
}

let seqBonito = null, seqObrigado = null, bonitoCooldown = 0;
function classificar(maos, agora){
  if (!maos.length) return null;
  const m = maos[0], e = m.ext;
  // AMOR com duas mãos fechadas juntinhas (peito) — reserva além do ILY
  if (maos.length >= 2 && maos[0].punho && maos[1].punho &&
      dist(maos[0].centro, maos[1].centro) < maos[0].tamanho * 2.2) return 'amor';
  if (e.polegar && e.indicador && e.mindinho && !e.medio && !e.anelar) return 'amor';
  if (m.ok) return 'legal';
  if (e.indicador && e.medio && !e.anelar && !e.mindinho){
    if (m.abertura > .55) return 'paz';
    if (oscilacao('x', 1300, .07)) return 'nao';
    return null;
  }
  if (e.polegar && !e.indicador && !e.medio && !e.anelar && !e.mindinho &&
      m.lm[4].y < m.lm[0].y - m.tamanho * .5) return 'bom';

  // sequências com movimento (bonito / obrigado) — disparam ao completar
  if (m.aberta && m.abertura > .32 && m.centro.y < .5 && agora > bonitoCooldown) seqBonito = { t:agora, y:m.centro.y };
  if (seqBonito && m.punho && agora - seqBonito.t < 2800 && m.centro.y > seqBonito.y + .07){
    seqBonito = null; bonitoCooldown = agora + 3500; return 'bonito!';
  }
  if (m.aberta && m.abertura <= .32 && !e.polegar && m.centro.y > .3 && m.centro.y < .68 && !seqObrigado)
    seqObrigado = { t:agora, y:m.centro.y };
  if (seqObrigado && m.aberta && agora - seqObrigado.t > 250 && agora - seqObrigado.t < 2800 &&
      m.centro.y > seqObrigado.y + .13){ seqObrigado = null; return 'obrigado!'; }
  if (seqObrigado && agora - seqObrigado.t >= 2800) seqObrigado = null;

  if (m.aberta && oscilacao('x', 1400, .09)) return 'oi';
  if (m.punho && !e.polegar && oscilacao('y', 1500, .06)) return 'sim';
  return null;
}

// ---------- segurar 0,6s, falar uma vez, só repetir depois de soltar ----------
let candidato = null, candidatoDesde = 0, travado = null, semSinalDesde = 0, palavraAte = 0;
window.__reconhecidos = [];
function mostrarPalavra(sinal, fracao){
  palavraEl.hidden = false;
  palavraTexto.textContent = sinal.palavra;
  palavraEmoji.textContent = sinal.emoji;
  progresso.style.width = Math.round(fracao*100) + '%';
  palavraAte = performance.now() + 2600;
}
function confirmar(id){
  const sinal = porId[id]; if (!sinal) return;
  mostrarPalavra(sinal, 1);
  falar(sinal.fala);
  window.__reconhecidos.push(id);
  statusEl.textContent = `${sinal.emoji} ${sinal.palavra.toLowerCase()}! solte o sinal pra fazer outro`;
  travado = id; candidato = null;
}
function processarSinal(idBruto, agora){
  const imediato = idBruto && idBruto.endsWith('!');
  const id = imediato ? idBruto.slice(0,-1) : idBruto;
  if (!id){
    candidato = null;
    if (!semSinalDesde) semSinalDesde = agora;
    if (agora - semSinalDesde > 450) travado = null;   // soltou: pode falar de novo
    if (agora > palavraAte) palavraEl.hidden = true;
    return;
  }
  semSinalDesde = 0;
  if (travado === id) { mostrarPalavra(porId[id], 1); return; }
  if (imediato){ confirmar(id); return; }
  if (candidato !== id){ candidato = id; candidatoDesde = agora; }
  const fracao = Math.min(1, (agora - candidatoDesde) / 600);
  mostrarPalavra(porId[id], fracao);
  statusEl.textContent = `👀 ${porId[id].palavra.toLowerCase()}… segure firme`;
  if (fracao >= 1) confirmar(id);
}

// ---------- desenho do esqueleto ----------
const CONEXOES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
let espelhado = true;
function ajustarCanvas(){
  const dpr = 1; // leve no celular
  tela.width = Math.round(innerWidth*dpr); tela.height = Math.round(innerHeight*dpr);
}
addEventListener('resize', ajustarCanvas); ajustarCanvas();
function desenhar(maos){
  ctx.clearRect(0,0,tela.width,tela.height);
  for (const m of maos){
    const px = p=>({ x:(espelhado ? 1-p.x : p.x)*tela.width, y:p.y*tela.height });
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [a,b] of CONEXOES){ const A=px(m.lm[a]), B=px(m.lm[b]); ctx.moveTo(A.x,A.y); ctx.lineTo(B.x,B.y); }
    ctx.stroke();
    ctx.fillStyle = '#7bf1a8';
    for (const p of m.lm){ const P=px(p); ctx.beginPath(); ctx.arc(P.x,P.y,4,0,7); ctx.fill(); }
  }
}
function processar(landmarks, agora){
  const maos = landmarks.map(caracteristicas);
  desenhar(maos);
  if (maos.length){
    historico.push({ t:agora, x:maos[0].centro.x, y:maos[0].centro.y });
    historico = historico.filter(p=>agora-p.t < 2200);
  } else historico = [];
  processarSinal(classificar(maos, agora), agora);
  if (!maos.length && !travado) statusEl.textContent = '👀 procurando suas mãos… mostre uma mão';
}

// ---------- câmera (leve, igual hand-tracking v5) ----------
let landmarker = null, streamAtual = null, facingAtual = 'user', rodando = false, abrindoCamera = false;
function marcarPasso(nome, estado){
  const li = passosEl.querySelector(`[data-passo="${nome}"]`);
  if (li) li.className = estado;
}
function mostrarErro(titulo, e, dica){
  erroEl.hidden = false;
  erroEl.innerHTML = `<strong>${titulo}</strong><br>${dica}<br><small>Erro exato: ${e?.name || 'Erro'} — ${e?.message || e}</small>`;
}
function pararStream(){ streamAtual?.getTracks().forEach(t=>t.stop()); streamAtual = null; }
function esperarVideoPronto(){
  return new Promise((resolve, reject)=>{
    const limite = setTimeout(()=>reject(Object.assign(new Error('A câmera demorou demais pra responder.'),{name:'TimeoutError'})), 8000);
    const pronto = ()=>{ clearTimeout(limite); video.play().then(resolve).catch(resolve); };
    if (video.readyState >= 2 && video.videoWidth) pronto();
    else video.addEventListener('loadedmetadata', pronto, { once:true });
  });
}
async function abrirCamera(facing){
  if (!window.isSecureContext) throw Object.assign(new Error('A página não está em HTTPS (contexto seguro), então o navegador bloqueia a câmera.'),{name:'InsecureContextError'});
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('navigator.mediaDevices.getUserMedia não existe neste navegador.'),{name:'NotSupportedError'});
  const tentativas = [
    { video:{ width:{ideal:640}, height:{ideal:480}, frameRate:{ideal:24, max:30}, facingMode:{ideal:facing} }, audio:false },
    { video:{ width:{ideal:480}, height:{ideal:640}, frameRate:{ideal:24, max:30}, facingMode:{ideal:facing} }, audio:false },
    { video:{ facingMode:{ideal:facing} }, audio:false },
    { video:true, audio:false },
  ];
  let ultimoErro = null;
  for (const constraints of tentativas){
    try{
      pararStream();
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamAtual = stream; video.srcObject = stream;
      video.playsInline = true; video.muted = true; video.autoplay = true;
      await esperarVideoPronto();
      const settings = stream.getVideoTracks()[0]?.getSettings?.() || {};
      facingAtual = settings.facingMode || facing;
      espelhado = facingAtual !== 'environment';
      video.classList.toggle('sem-espelho', !espelhado);
      return stream;
    }catch(e){
      ultimoErro = e;
      if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') break;
    }
  }
  throw ultimoErro || new Error('Não foi possível abrir a câmera.');
}
async function carregarIA(){
  marcarPasso('ia','ativo');
  statusEl.textContent = '📷 câmera aberta! carregando a IA das mãos…';
  let vision = null, fileset = null, erroCDN = null;
  for (const base of ['https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14',
                      'https://unpkg.com/@mediapipe/tasks-vision@0.10.14']){
    try{
      vision = await import(base + '/vision_bundle.mjs');
      fileset = await vision.FilesetResolver.forVisionTasks(base + '/wasm');
      break;
    }catch(e){ erroCDN = e; }
  }
  if (!vision || !fileset) throw erroCDN || new Error('Não foi possível baixar a IA das mãos.');
  const opcoes = delegate => ({
    baseOptions:{ modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', delegate },
    runningMode:'VIDEO', numHands:2,
    minHandDetectionConfidence:.3, minHandPresenceConfidence:.3, minTrackingConfidence:.3 });
  try{ landmarker = await vision.HandLandmarker.createFromOptions(fileset, opcoes('GPU')); }
  catch(e){ landmarker = await vision.HandLandmarker.createFromOptions(fileset, opcoes('CPU')); }
  marcarPasso('ia','ok'); marcarPasso('pronto','ok');
  btnRetry.hidden = true;
  statusEl.textContent = '👀 procurando suas mãos… faça um sinal do guia';
}
async function iniciarCamera(facing = facingAtual){
  if (abrindoCamera) return;
  abrindoCamera = true; btnCamera.disabled = true; liberarVoz();
  erroEl.hidden = true; erroEl.classList.remove('flutuante');
  document.querySelector('.cartao').append(erroEl);
  passosEl.hidden = false;
  ['permissao','camera','ia','pronto'].forEach(p=>marcarPasso(p,''));
  marcarPasso('permissao','ativo');
  statusEl.textContent = '📷 pedindo permissão da câmera…';
  try{
    await abrirCamera(facing);                       // câmera primeiro: a pessoa aparece na hora
    marcarPasso('permissao','ok'); marcarPasso('camera','ok');
    inicio.hidden = true; controlesEl.hidden = false;
    statusEl.textContent = '📷 câmera aberta! você está na tela';
    try{ await carregarIA(); }
    catch(eIA){
      marcarPasso('ia','falhou'); btnRetry.hidden = false;
      statusEl.textContent = '📷 câmera aberta, mas a IA das mãos não carregou';
      document.querySelector('.palco').append(erroEl); erroEl.classList.add('flutuante');
      mostrarErro('Sua câmera abriu ✅, mas a IA das mãos falhou ao carregar.', eIA,
        'Confira a internet e toque em "Tentar de novo". Você continua aparecendo atrás deste aviso.');
      return;
    }
    if (!rodando){ rodando = true; requestAnimationFrame(loopCamera); }
  }catch(e){
    marcarPasso('permissao','falhou');
    inicio.hidden = false; controlesEl.hidden = true;
    const dicas = {
      NotAllowedError:'A câmera foi bloqueada. Toque no cadeado/ícone da câmera na barra do navegador, permita o acesso e tente de novo.',
      NotFoundError:'Nenhuma câmera foi encontrada neste aparelho.',
      NotReadableError:'A câmera está ocupada por outro aplicativo. Feche Zoom/Meet/câmera do celular e tente de novo.',
      OverconstrainedError:'A câmera não aceitou a resolução pedida.',
      AbortError:'A abertura da câmera foi interrompida. Tente de novo.',
    };
    mostrarErro('Não consegui abrir a câmera.', e, dicas[e?.name] || 'Tente no Chrome atualizado, ou veja o modo demo sem câmera.');
    statusEl.textContent = 'sem câmera por enquanto';
  }finally{ abrindoCamera = false; btnCamera.disabled = false; }
}
const mini = document.createElement('canvas'), miniCtx = mini.getContext('2d');
let ultimaDeteccao = 0;
function loopCamera(agora){
  if (!rodando) return;
  if (agora - ultimaDeteccao >= 66 && video.readyState >= 2 && video.videoWidth){  // ~15/s, frame 320px
    ultimaDeteccao = agora;
    try{
      const esc = Math.min(1, 320 / Math.max(video.videoWidth, video.videoHeight));
      mini.width = Math.max(2, Math.round(video.videoWidth*esc));
      mini.height = Math.max(2, Math.round(video.videoHeight*esc));
      miniCtx.drawImage(video, 0, 0, mini.width, mini.height);
      processar(landmarker.detectForVideo(mini, agora).landmarks || [], agora);
    }catch(e){ /* quadro pulado */ }
  }
  requestAnimationFrame(loopCamera);
}

// ---------- modo demo: mão sintética fazendo os sinais (QA/prévia) ----------
function maoSintetica(cx, cy, dedos, abertura = .8){
  // dedos: {polegar,indicador,medio,anelar,mindinho} true = esticado
  const s = .16, lm = new Array(21);
  lm[0] = { x:cx, y:cy + s };                                   // pulso
  const bases = { indicador:-.55, medio:-.18, anelar:.18, mindinho:.55 };
  const indices = { indicador:5, medio:9, anelar:13, mindinho:17 };
  for (const nome of Object.keys(bases)){
    const bx = cx + bases[nome]*s*(nome==='indicador'||nome==='mindinho' ? abertura : 1), by = cy;
    const i = indices[nome];
    lm[i] = { x:bx, y:by };
    if (dedos[nome]){
      lm[i+1] = { x:bx, y:by - s*.55 }; lm[i+2] = { x:bx, y:by - s*1.0 }; lm[i+3] = { x:bx, y:by - s*1.35 };
    } else {
      lm[i+1] = { x:bx, y:by - s*.4 }; lm[i+2] = { x:bx, y:by - s*.12 }; lm[i+3] = { x:bx, y:by + s*.18 };
    }
  }
  if (dedos.polegar){ lm[1]={x:cx-s*.5,y:cy+s*.5}; lm[2]={x:cx-s*.85,y:cy+s*.1}; lm[3]={x:cx-s*1.05,y:cy-s*.35}; lm[4]={x:cx-s*1.15,y:cy-s*.8}; }
  else if (dedos.ok){ lm[1]={x:cx-s*.5,y:cy+s*.5}; lm[2]={x:cx-s*.7,y:cy}; lm[3]={x:cx-s*.55,y:cy-s*.8}; lm[4]={x:cx+bases.indicador*s,y:cy-s*1.35}; }
  else { lm[1]={x:cx-s*.45,y:cy+s*.55}; lm[2]={x:cx-s*.35,y:cy+s*.25}; lm[3]={x:cx-s*.1,y:cy+s*.3}; lm[4]={x:cx+s*.15,y:cy+s*.35}; }
  return lm;
}
const TODOS = { polegar:true, indicador:true, medio:true, anelar:true, mindinho:true };
const PUNHO = { polegar:false, indicador:false, medio:false, anelar:false, mindinho:false };
function cenaDemo(t){
  // cada sinal ~2,4s, com pausa entre eles pra soltar a trava
  const roteiro = [
    ()=> t%1 < .45 ? maoSintetica(.5,.34,TODOS,.95) : maoSintetica(.5,.55,PUNHO),                       // bonito
    ()=> maoSintetica(.5,.48,{polegar:true,indicador:true,medio:false,anelar:false,mindinho:true}),   // amor
    ()=> maoSintetica(.5+Math.sin(t*9)*.13,.36,TODOS,.9),                                               // oi
    ()=> maoSintetica(.5,.38+(t%1)*.24,{polegar:false,indicador:true,medio:true,anelar:true,mindinho:true},.35), // obrigado
    ()=> maoSintetica(.5,.48,{polegar:false,ok:true,indicador:true,medio:true,anelar:true,mindinho:true}),       // legal
    ()=> maoSintetica(.5,.48,{polegar:false,indicador:true,medio:true,anelar:false,mindinho:false},1.5),         // paz
    ()=> maoSintetica(.5,.5+Math.sin(t*8)*.05,PUNHO),                                                   // sim
    ()=> maoSintetica(.5+Math.sin(t*9)*.1,.48,{polegar:false,indicador:true,medio:true,anelar:false,mindinho:false},.3), // não
    ()=> maoSintetica(.5,.55,{polegar:true,indicador:false,medio:false,anelar:false,mindinho:false}), // bom
  ];
  const ciclo = 2.4, i = Math.floor(t/ciclo) % roteiro.length, dentro = (t % ciclo);
  if (dentro > 2.0) return [];                    // pausa: solta o sinal
  return [roteiro[i](dentro/2.0 + Math.floor(t/ciclo))];
}
let demoInicio = 0, ultimaDemo = 0;
function loopDemo(agora){
  if (!demoInicio) demoInicio = agora;
  const t = (agora - demoInicio)/1000 + (parseFloat(params.get('t')||'0')||0);
  // fundo desenhado (sem câmera)
  const g = ctx.createLinearGradient(0,0,0,tela.height);
  g.addColorStop(0,'#2b1450'); g.addColorStop(1,'#10131f');
  ctx.fillStyle = g; ctx.fillRect(0,0,tela.width,tela.height);
  ctx.font = `${Math.round(tela.width*.5)}px serif`; ctx.textAlign = 'center';
  ctx.fillText('🧑', tela.width/2, tela.height*.78);
  if (agora - ultimaDemo >= 66){ ultimaDemo = agora; const maos = cenaDemo(t).map(caracteristicas); desenhar(maos);
    if (maos.length){ historico.push({t:agora,x:maos[0].centro.x,y:maos[0].centro.y}); historico = historico.filter(p=>agora-p.t<2200); }
    else historico = [];
    processarSinal(classificar(maos, agora), agora);
  }
  requestAnimationFrame(loopDemo);
}

btnCamera.addEventListener('click', ()=>iniciarCamera(facingAtual));
btnTrocar.addEventListener('click', ()=>iniciarCamera(facingAtual === 'environment' ? 'user' : 'environment'));
btnRetry.addEventListener('click', ()=>iniciarCamera(facingAtual));
$('btn-guia').addEventListener('click', ()=>{ inicio.hidden = !inicio.hidden; });
document.getElementById('btn-demo').addEventListener('click', ()=>{
  liberarVoz();
  inicio.hidden = true; controlesEl.hidden = false;
  statusEl.textContent = '🎬 modo demo — mão animada fazendo os sinais';
  requestAnimationFrame(loopDemo);
});
if (demo) document.getElementById('btn-demo').click();
