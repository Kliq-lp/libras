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
 {id:'bonito',palavra:'BONITO',fala:'bonito',emoji:'✨',como:'Mão aberta em frente ao rosto faz movimento circular/varrendo a face e fecha no final, perto do queixo.'},
 {id:'amor',palavra:'AMOR',fala:'amor',emoji:'❤️',como:'Mão aberta no peito, na altura do coração, fecha em punho — como fechar o coração. (Não é o 🤟 da ASL.)'},
 {id:'oi',palavra:'OI / OLÁ',fala:'oi',emoji:'👋',como:'Configuração em “O” abrindo para “I” (mindinho erguido), com movimento; ou mão aberta acenando perto da têmpora.'},
 {id:'obrigado',palavra:'OBRIGADO',fala:'obrigado',emoji:'🙏',como:'Pontas dos dedos da mão aberta/B tocam a testa (variação: queixo) e a mão projeta para frente, em direção à pessoa.'},
 {id:'legal',palavra:'LEGAL',fala:'legal',emoji:'😎',como:'Configuração de CONHECER, com quatro dedos, ao lado do rosto na linha do osso (da costeleta para baixo), batendo. Sorriso aberto = legal de verdade.'},
 {id:'paz',palavra:'PAZ',fala:'paz',emoji:'🕊️',como:'Duas mãos em configuração “P” descendo levemente juntas à frente do peito. (Não é o V popular.)'},
 {id:'sim',palavra:'SIM',fala:'sim',emoji:'✅',como:'Mão em “S” flexionando para baixo pelo pulso, duas vezes, como aceno afirmativo de cabeça.'},
 {id:'nao',palavra:'NÃO',fala:'não',emoji:'🚫',como:'Indicador e médio estendidos e juntos balançando lateralmente, com negação de cabeça.'},
 {id:'bom',palavra:'BOM',fala:'bom',emoji:'👍',como:'Mão em “B”/dedos unidos toca o queixo/boca e se abre projetando para frente.'},
 {id:'feliz',palavra:'FELIZ',fala:'feliz',emoji:'😄',como:'Duas mãos em “F” ao lado do rosto descendo em zigue-zague, como confetes caindo, com sorriso.'},
 {id:'amigo',palavra:'AMIGO',fala:'amigo',emoji:'🤝',como:'Mão em “B”, palma para cima, bate duas vezes no peito, na altura do coração.'},
 {id:'casa',palavra:'CASA',fala:'casa',emoji:'🏠',como:'Pontas dos dedos das duas mãos unidas e inclinadas formando o telhado, à frente do peito.'},
 {id:'comer',palavra:'COMER',fala:'comer',emoji:'🍽️',como:'Mão em pinça, pontas dos dedos reunidas, tocando repetidamente a boca.'},
 {id:'agua',palavra:'ÁGUA',fala:'água',emoji:'💧',como:'Mão em “L” (indicador dobrado em variação) batendo suavemente a ponta do indicador no queixo.'},
 {id:'ajuda',palavra:'AJUDA',fala:'ajuda',emoji:'🆘',como:'Mão fechada em “A” sobre a palma aberta da outra mão, movendo-se para frente/para cima, na direção de quem recebe.'},
 {id:'porfavor',palavra:'POR FAVOR',fala:'por favor',emoji:'🥺',como:'Palmas unidas à frente do peito, dedos para cima, movimentando levemente para frente e para trás, expressão suave.'},
 {id:'desculpa',palavra:'DESCULPA',fala:'desculpa',emoji:'🙏',como:'Mão em “Y” (polegar e mindinho), polegar tocando o queixo, vindo de baixo para cima / toque curto, expressão de pesar.'},
];
const porId = Object.fromEntries(SINAIS.map(s=>[s.id,s]));

// ---------- voz (do aparelho; seletor, preferindo não-Google) ----------
let vozLiberada=false, vozEscolhida=null;
window.__falou=[];
function liberarVoz(){ if(vozLiberada)return; vozLiberada=true;
  try{const u=new SpeechSynthesisUtterance('');u.volume=0;speechSynthesis.speak(u);}catch(e){} }
addEventListener('pointerdown',liberarVoz);
function vozesPt(){ return ('speechSynthesis' in window)?speechSynthesis.getVoices().filter(v=>/^pt/i.test(v.lang)):[]; }
function montarSeletorVoz(){
  const sel=$('voz'); if(!sel) return;
  const vs=vozesPt(); sel.innerHTML='';
  if(!vs.length){ sel.innerHTML='<option value="">voz padrão do aparelho</option>'; return; }
  vs.forEach((v,i)=>{ const o=document.createElement('option'); o.value=i;
    o.textContent='🔊 '+v.name.replace(/Microsoft |Google /,'')+( /google/i.test(v.name)?' (Google)':'');
    sel.append(o); });
  const salva=localStorage.getItem('libras-voz');
  let idx=vs.findIndex(v=>v.name===salva);
  if(idx<0) idx=vs.findIndex(v=>!/google/i.test(v.name));   // prefere não-Google
  if(idx<0){ idx=0; const o=document.createElement('option'); o.disabled=true;
    o.textContent='(só há voz do Google neste aparelho)'; sel.append(o); }
  sel.value=idx; vozEscolhida=vs[idx];
  sel.onchange=()=>{ vozEscolhida=vs[+sel.value]; localStorage.setItem('libras-voz',vozEscolhida.name); falar('oi, essa é a minha voz'); };
}
if('speechSynthesis' in window){ montarSeletorVoz(); speechSynthesis.onvoiceschanged=montarSeletorVoz; }
function falar(texto){
  window.__falou.push(texto);
  if(!('speechSynthesis' in window)) return;
  try{ speechSynthesis.cancel();
    const u=new SpeechSynthesisUtterance(texto);
    u.lang='pt-BR'; u.rate=.92; u.pitch=1.05;               // ritmo/tom mais naturais
    if(vozEscolhida) u.voice=vozEscolhida;
    speechSynthesis.speak(u);
  }catch(e){}
}
$('btn-voz-teste')?.addEventListener('click',()=>{liberarVoz();falar('bonito, amor, obrigado');});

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
    pinca: Math.max(dist(lm[8],lm[4]),dist(lm[12],lm[4]),dist(lm[16],lm[4])) < tamanho*1.1 && !ext.indicador,
    formaL: ext.polegar && ext.indicador && !ext.medio && !ext.anelar && !ext.mindinho,
    formaY: ext.polegar && ext.mindinho && !ext.indicador && !ext.medio && !ext.anelar,
    formaF: dist(lm[4],lm[8]) < tamanho*.55 && ext.medio && ext.anelar && ext.mindinho,
    formaP: ext.indicador && ext.medio && !ext.anelar && !ext.mindinho,
    quatro: ext.indicador && ext.medio && ext.anelar && ext.mindinho,
    punho: !ext.indicador && !ext.medio && !ext.anelar && !ext.mindinho,
    aberta: ext.indicador && ext.medio && ext.anelar && ext.mindinho };
}

// histórico de trajetórias (configuração + posição ao longo do tempo)
let historico = [];
function oscilacao(eixo, janelaMs, amplitudeMin, hist=historico){
  const agora = performance.now(), pts = hist.filter(p=>agora-p.t < janelaMs);
  if (pts.length < 6) return false;
  let trocas=0, ultimo=0, min=1, max=0;
  for(let i=1;i<pts.length;i++){ const d=pts[i][eixo]-pts[i-1][eixo]; min=Math.min(min,pts[i][eixo]); max=Math.max(max,pts[i][eixo]);
    if(Math.abs(d)<.004) continue; const sg=Math.sign(d); if(ultimo&&sg!==ultimo)trocas++; ultimo=sg; }
  return trocas>=2 && (max-min)>amplitudeMin;
}
let cooldowns={};
function sequencia(id, condInicio, condFim, janela=3000){
  const agora=performance.now(); if(agora<(cooldowns[id]||0)) return false;
  const pts=historico.filter(p=>agora-p.t<janela);
  const ini=pts.find(p=>condInicio(p)); if(!ini) return false;
  const fim=pts.filter(p=>p.t>ini.t+180).find(p=>condFim(p,ini));
  if(fim && condFim(historico[historico.length-1],ini)){ cooldowns[id]=agora+3000; return true; }
  return false;
}
function classificar(maos, agora){
  if(!maos.length) return null;
  const m=maos[0], e=m.ext, h=historico[historico.length-1]||{};
  // duas mãos
  if(maos.length>=2){
    const [a,b]=maos, juntas=dist(a.centro,b.centro)<a.tamanho*2.6;
    if(a.formaP&&b.formaP&&sequencia('paz',p=>p.duasP&&p.y<.62,p=>p.duasP&&p.y>.55)) return 'paz!';
    if(a.formaF&&b.formaF&&oscilacao('x',1600,.05)&&sequencia('feliz',p=>p.duasF&&p.y<.5,p=>p.duasF&&p.y>.45)) return 'feliz!';
    if(juntas&&a.aberta&&b.aberta&&a.centro.y>.4&&a.centro.y<.8&&oscilacao('y',1600,.035)) return 'porfavor';
    if(juntas&&a.aberta&&b.aberta&&Math.abs(a.lm[8].x-b.lm[8].x)<.24&&Math.abs(a.lm[8].y-b.lm[8].y)<.12&&a.centro.y>.35&&a.centro.y<.75) return 'casa';
    if(juntas&&((a.punho&&b.aberta)||(b.punho&&a.aberta))&&sequencia('ajuda',p=>p.ajuda&&p.y>.55,p=>p.ajuda&&p.y<.5)) return 'ajuda!';
  }
  // sequências de movimento (início -> fim)
  if(sequencia('bonito',p=>p.aberta&&p.y<.48,p=>p.punho&&p.y>.42)) return 'bonito!';
  if(sequencia('amor',p=>p.aberta&&p.y>.42&&p.y<.8,p=>p.punho&&p.y>.42&&p.y<.85)) return 'amor!';
  if(sequencia('bom',p=>p.pinca&&p.y<.55,p=>p.aberta&&p.y>.45)) return 'bom!';
  if(maos.length===1&&sequencia('obrigado',p=>p.aberta&&p.juntos&&p.y<.5,p=>p.aberta&&p.y>.52)) return 'obrigado!';
  if(sequencia('desculpa',p=>p.formaY&&p.y>.45,p=>p.formaY&&p.y<.48)) return 'desculpa!';
  // repetições / oscilações com configuração certa
  if(m.pinca&&m.centro.y<.55&&oscilacao('y',1500,.045)) return 'comer';
  if(m.formaL&&m.centro.y<.6&&oscilacao('y',1500,.04)) return 'agua';
  if(m.quatro&&m.centro.y<.6&&oscilacao('y',1500,.05)) return 'legal';
  if(m.aberta&&m.centro.y>.42&&m.centro.y<.85&&oscilacao('y',1500,.04)&&!oscilacao('x',1500,.08)) return 'amigo';
  if(e.mindinho&&!e.indicador&&!e.medio&&!e.anelar&&oscilacao('x',1400,.06)) return 'oi';
  if(m.aberta&&m.centro.y<.55&&oscilacao('x',1400,.09)) return 'oi';
  if(m.formaP&&m.abertura<=.55&&oscilacao('x',1300,.07)) return 'nao';
  if(m.punho&&oscilacao('y',1500,.06)) return 'sim!';
  return null;
}
function registrar(maos,agora){
  if(!maos.length){historico=[];return;}
  const m=maos[0];
  historico.push({t:agora,x:m.centro.x,y:m.centro.y,aberta:m.aberta,punho:m.punho,pinca:m.pinca,formaY:m.formaY,
    juntos:m.abertura<=.4, duasP:maos.length>=2&&maos[0].formaP&&maos[1].formaP,
    duasF:maos.length>=2&&maos[0].formaF&&maos[1].formaF,
    ajuda:maos.length>=2&&((maos[0].punho&&maos[1].aberta)||(maos[1].punho&&maos[0].aberta))});
  historico=historico.filter(p=>agora-p.t<3200);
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
  registrar(maos, agora);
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
  if (agora - ultimaDeteccao >= 55 && video.readyState >= 2 && video.videoWidth){  // ~15/s, frame 320px
    ultimaDeteccao = agora;
    try{
      const esc = Math.min(1, 256 / Math.max(video.videoWidth, video.videoHeight));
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
  const AB=TODOS, PU=PUNHO, BJ={polegar:false,indicador:true,medio:true,anelar:true,mindinho:true};
  const roteiro=[
    u=>u<.45?[maoSintetica(.5,.32,AB,.95)]:[maoSintetica(.5,.55,PU)],                       // bonito
    u=>u<.45?[maoSintetica(.5,.62,AB,.9)]:[maoSintetica(.5,.64,PU)],                        // amor
    u=>[maoSintetica(.5+Math.sin(u*18)*.1,.36,{polegar:false,indicador:false,medio:false,anelar:false,mindinho:true})], // oi
    u=>[maoSintetica(.5,.34+u*.3,BJ,.3)],                                                   // obrigado
    u=>[maoSintetica(.72,.42+Math.sin(u*16)*.05,BJ,.8)],                                    // legal
    u=>{const y=.42+u*.25,P={polegar:false,indicador:true,medio:true,anelar:false,mindinho:false},a=maoSintetica(.38,y,P,.4),b=maoSintetica(.62,y,P,.4);b.forEach(p=>p.x=1-p.x);return[a,b];}, // paz
    u=>[maoSintetica(.5,.55+Math.sin(u*16)*.05,PU)],                                        // sim
    u=>[maoSintetica(.5+Math.sin(u*16)*.09,.48,{polegar:false,indicador:true,medio:true,anelar:false,mindinho:false},.3)], // não
    u=>u<.45?[maoSintetica(.5,.42,PU)]:[maoSintetica(.5,.6,AB,.9)],                         // bom (pinça aprox punho->aberta)
    u=>{const y=.34+u*.28,x=Math.sin(u*20)*.04,F={polegar:false,ok:true,indicador:true,medio:true,anelar:true,mindinho:true};return[maoSintetica(.3+x,y,F,.8),maoSintetica(.7-x,y,F,.8)];}, // feliz
    u=>[maoSintetica(.5,.62+Math.sin(u*16)*.04,BJ,.9)],                                     // amigo
    u=>[maoSintetica(.38,.55,AB,.7),maoSintetica(.62,.55,AB,.7)],                             // casa (pontas próximas)
    u=>[maoSintetica(.5,.42+Math.sin(u*16)*.04,PU)],                                        // comer (pinça aprox)
    u=>[maoSintetica(.5,.48+Math.sin(u*16)*.04,{polegar:true,indicador:true,medio:false,anelar:false,mindinho:false})], // água L
    u=>{const y=.66-u*.22;return[maoSintetica(.5,y,PU),maoSintetica(.5,y+.14,BJ,.9)];},     // ajuda
    u=>[maoSintetica(.46,.6+Math.sin(u*14)*.035,AB,.7),maoSintetica(.54,.6+Math.sin(u*14)*.035,AB,.7)], // por favor
    u=>[maoSintetica(.5,.62-u*.24,{polegar:true,indicador:false,medio:false,anelar:false,mindinho:true})], // desculpa Y
  ];
  const ciclo=2.6,i=Math.floor(t/ciclo)%roteiro.length,dentro=t%ciclo;
  if(dentro>2.15) return [];
  return roteiro[i](dentro/2.15);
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
    registrar(maos, agora);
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
