// A CABINE — o jogo visto de dentro do carro.
//
// Aqui mora tudo o que só existe na câmera de primeira pessoa: a carcaça (teto,
// colunas, pára-brisa), o painel com o quadro de instrumentos, o console com a
// alavanca, o volante no lugar de volante, e o motorista — os dois braços no
// aro, a mão que larga o volante e vai na marcha quando você troca, e a que
// aperta e puxa para engatar a ré.
//
// Quatro decisões que valem o comentário:
//
//   1. A CABINE É UM FURO. O pára-brisa não é pintado: é o buraco que sobra
//      quando se pinta a carcaça inteira com 'evenodd'. Assim coluna, teto e
//      painel são uma peça só, encostadas no vidro sem emenda — a primeira
//      versão desenhava três retângulos soltos e o resultado parecia moldura
//      de quadro torta colada na tela.
//
//   2. TUDO DESCE DA LINHA DO PAINEL, que vem pronta do arranjo do HUD. Capô
//      dos instrumentos, relógios, aro, console e alavanca saem uns dos outros,
//      nessa ordem. Medir cada peça pela beira da tela foi o erro da primeira
//      cabine: o aro cobria o velocímetro e a alavanca flutuava no pára-brisa.
//
//   3. O volante fica à ESQUERDA, que é onde fica num carro brasileiro. Na
//      câmera de fora ele é só um controle e mora no canto que o polegar
//      alcança; aqui dentro ele é o volante do carro, e volante do lado errado
//      é a primeira coisa que denuncia cabine falsificada. Por isso os pedais
//      trocam de lado na cabine: polegar esquerdo no aro, direito nos pedais.
//
//   4. As mãos pegam em 10 e 2, giram COM o aro até uns 120° e depois escorregam
//      nele. É o que a mão faz de verdade: ninguém gira duas voltas sem trocar
//      a pegada — e sem esse limite a mão ia parar de cabeça para baixo embaixo
//      do volante. Pegar em 10 e 2 (e não em 9 e 3) também é o que deixa o
//      antebraço aparecer na tela: em 9 e 3 ele fica todo debaixo da borda.

import { desenharVolante } from '../jogo/volante.js';
import {
  TAU, limitar, misturar, corTexto, tonalizar, misturarCor,
  criarSorteio, entre,
} from '../nucleo/matematica.js';

const FONTE = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

/** Tom de pele e de manga do motorista. Um lugar só, fácil de trocar. */
const PELE = '#c08a66';
const PELE_LUZ = '#d79f78';
const PELE_SOMBRA = '#8d5d44';
// A manga é AZUL-CLARA de propósito. Com o tom escuro que tinha antes o braço
// sumia dentro do painel escuro: existia no desenho e não existia na tela.
const MANGA = '#55688a';
const MANGA_LUZ = '#7d93b4';

/**
 * Até onde a mão acompanha o aro antes de escorregar nele (radianos).
 *
 * O giro da pegada não é o giro do aro cortado num batente: é
 * `MAXIMA * tanh(aro / MAXIMA)`, que anda junto com o aro no começo e satura
 * macio no fim. Cortar no batente punha as duas mãos no mesmo ponto quando o
 * aro passava de meia volta — a esquerda ia parar onde a direita estava e a
 * direita sumia embaixo do painel. Com o tanh elas giram um naco e ficam lá,
 * que é o que a mão faz de verdade: de meia volta em diante você troca a
 * pegada e o aro é que escorrega.
 */
const PEGADA_MAXIMA = 0.62;

/** Onde cada mão pega no aro, com o volante no centro: 10 horas e 2 horas. */
const PEGADA_ESQUERDA = -Math.PI * 5 / 6;
const PEGADA_DIREITA = -Math.PI / 6;

/**
 * Desenha a cabine inteira, da carcaça ao motorista.
 *
 * `arranjo` vem do HUD: é o mesmo que decide onde fica a área de toque do
 * volante, então o aro desenhado e o aro que o dedo pega são o mesmo aro.
 */
export function desenharCabine(ctx, partida, entrada, arranjo, retrovisores, L, A, tempo) {
  if (!arranjo.naCabine) return;
  const tons = tonsDaCabine(partida);

  carcaca(ctx, partida, arranjo, tons, L, A);
  // Os espelhos ficam colados no vidro e nas colunas: vão logo depois da
  // carcaça, antes do painel, para o painel passar por cima do pé da moldura.
  if (retrovisores) retrovisores.desenhar(ctx, arranjo, tons);
  painel(ctx, arranjo, tons, L, A);
  quadroDeInstrumentos(ctx, partida, arranjo, tons, tempo);
  consoleCentral(ctx, arranjo, tons, L, A);
  desenharAlavanca(ctx, partida, arranjo);
  desenharVolanteDaCabine(ctx, partida, entrada, arranjo);
  desenharBracos(ctx, partida, arranjo, A);
}

/**
 * As cores do interior.
 *
 * Painel de carro é cinza-escuro em qualquer carro — mas um fiapo da cor do
 * carro no plástico amarra o interior ao exterior sem virar painel vermelho em
 * carro vermelho, que é o que sai de pintar o painel com a cor do carro.
 */
function tonsDaCabine(partida) {
  const cor = partida.modelo.corpo.corSecundaria;
  const base = misturarCor(cor, 0x171b21, 0.8);
  return {
    plastico: corTexto(base),
    plasticoLuz: corTexto(tonalizar(base, 1.55)),
    plasticoSombra: corTexto(tonalizar(base, 0.5)),
    teto: corTexto(tonalizar(base, 0.72)),
    fundo: corTexto(tonalizar(base, 0.34)),
  };
}

// ---------------------------------------------------------------------------
// A carcaça: teto, colunas e o furo do pára-brisa.
// ---------------------------------------------------------------------------

/** O contorno do vidro. Quem desenha a cabine e quem recorta nela usam este. */
function caminhoDoVidro(ctx, arranjo, L, A) {
  const topo = arranjo.painelTopo;
  const topoVidro = A * 0.115;
  // O painel é mais BAIXO na beira e mais ALTO no meio. Não é capricho: o meio
  // do painel é a parte mais longe do olho, e o que está longe sobe na tela em
  // direção ao horizonte. Painel reto é a marca de cabine desenhada de frente.
  const baseLado = topo + A * 0.052;
  const baseMeio = topo - A * 0.03;
  const canto = A * 0.055;
  // As quinas são arredondadas de propósito: pára-brisa com quina em bico é
  // recorte de papel. A curva de cima é a borda do teto, as de baixo somem
  // atrás do painel.
  ctx.moveTo(L * 0.135 + canto, topoVidro);
  ctx.quadraticCurveTo(L * 0.5, topoVidro - A * 0.03, L * 0.865 - canto, topoVidro);
  ctx.quadraticCurveTo(L * 0.885, topoVidro + canto * 0.2, L * 0.93, topoVidro + canto);
  ctx.lineTo(L, baseLado);
  ctx.quadraticCurveTo(L * 0.5, baseMeio, 0, baseLado);
  ctx.lineTo(L * 0.07, topoVidro + canto);
  ctx.quadraticCurveTo(L * 0.115, topoVidro + canto * 0.2, L * 0.135 + canto, topoVidro);
  ctx.closePath();
}

function carcaca(ctx, partida, arranjo, tons, L, A) {
  ctx.save();

  // A cabine inteira é a tela MENOS o vidro. Uma peça só, sem emenda.
  ctx.fillStyle = tons.teto;
  ctx.beginPath();
  ctx.rect(0, 0, L, A);
  caminhoDoVidro(ctx, arranjo, L, A);
  ctx.fill('evenodd');

  // Friso claro na beira do vidro: é o que separa a coluna do mundo lá fora e
  // o que faz a carcaça parecer ter espessura em vez de ser um recorte.
  ctx.strokeStyle = tons.plasticoLuz;
  ctx.lineWidth = Math.max(2, A * 0.006);
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  caminhoDoVidro(ctx, arranjo, L, A);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Daqui para baixo, só dentro do vidro.
  ctx.beginPath();
  caminhoDoVidro(ctx, arranjo, L, A);
  ctx.clip();

  // A faixa fumê no alto do pára-brisa.
  const fume = ctx.createLinearGradient(0, A * 0.06, 0, A * 0.20);
  fume.addColorStop(0, 'rgba(18,26,38,0.55)');
  fume.addColorStop(1, 'rgba(18,26,38,0)');
  ctx.fillStyle = fume;
  ctx.fillRect(0, A * 0.06, L, A * 0.15);

  // Gotas, quando está molhado.
  if (partida.ambiente.molhado) {
    const sortear = criarSorteio(partida.descritor.semente ^ 0x99);
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#cfe0ee';
    for (let i = 0; i < 70; i++) {
      const x = sortear() * L;
      const y = sortear() * arranjo.painelTopo;
      ctx.beginPath();
      ctx.ellipse(x, y, entre(sortear, 1.5, 5), entre(sortear, 2, 9), 0, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // O reflexo do painel no vidro: uma mancha clara deitada logo acima do
  // painel, que é o que mais rápido convence o olho de que há vidro na frente.
  const reflexo = ctx.createLinearGradient(0, arranjo.painelTopo - A * 0.17, 0, arranjo.painelTopo);
  reflexo.addColorStop(0, 'rgba(226,238,250,0)');
  reflexo.addColorStop(1, 'rgba(226,238,250,0.13)');
  ctx.fillStyle = reflexo;
  ctx.fillRect(0, arranjo.painelTopo - A * 0.17, L, A * 0.17);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// O painel.
// ---------------------------------------------------------------------------

function painel(ctx, arranjo, tons, L, A) {
  const topo = arranjo.painelTopo;
  const baseLado = topo + A * 0.052;
  const baseMeio = topo - A * 0.03;

  ctx.save();
  const g = ctx.createLinearGradient(0, baseMeio, 0, A);
  g.addColorStop(0, tons.plasticoLuz);
  g.addColorStop(0.22, tons.plastico);
  g.addColorStop(1, tons.fundo);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, baseLado);
  ctx.quadraticCurveTo(L * 0.5, baseMeio, L, baseLado);
  ctx.lineTo(L, A);
  ctx.lineTo(0, A);
  ctx.closePath();
  ctx.fill();

  // Linha de luz correndo na borda de cima do painel.
  ctx.strokeStyle = 'rgba(236,244,255,0.22)';
  ctx.lineWidth = Math.max(1.5, A * 0.004);
  ctx.beginPath();
  ctx.moveTo(0, baseLado);
  ctx.quadraticCurveTo(L * 0.5, baseMeio, L, baseLado);
  ctx.stroke();

  // Saídas de ar: duas grelhas, uma de cada lado do quadro. Detalhe barato que
  // dá escala ao painel — sem elas ele é uma rampa escura sem tamanho.
  const yAr = topo + A * 0.10;
  grelha(ctx, L * 0.055, yAr, L * 0.075, A * 0.042, tons);
  grelha(ctx, L * 0.80, yAr - A * 0.01, L * 0.085, A * 0.046, tons);
  ctx.restore();
}

function grelha(ctx, x, y, largura, altura, tons) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,13,0.72)';
  ctx.beginPath();
  arredondado(ctx, x, y, largura, altura, altura * 0.3);
  ctx.fill();
  ctx.strokeStyle = tons.plasticoLuz;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = Math.max(1, altura * 0.07);
  for (let i = 1; i <= 3; i++) {
    const yy = y + (altura * i) / 4;
    ctx.beginPath();
    ctx.moveTo(x + largura * 0.08, yy);
    ctx.lineTo(x + largura * 0.92, yy);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// O quadro de instrumentos.
// ---------------------------------------------------------------------------

/**
 * Velocímetro, conta-giros e combustível, dentro de um capô, na frente do
 * motorista — que na cabine é a ESQUERDA, não o meio da tela.
 *
 * O capô não é enfeite: é ele que separa o quadro do resto do painel e dá a
 * sombra que faz os relógios parecerem afundados. Sem ele os três relógios
 * ficam boiando numa rampa de plástico.
 */
function quadroDeInstrumentos(ctx, partida, arranjo, tons, tempo) {
  const carro = partida.carro;
  const i = arranjo.instrumentos;
  const r = i.raio;
  const largura = r * 5.5;
  const altura = r * 2.6;
  const x = i.x - largura / 2;
  const y = i.y - altura / 2;

  ctx.save();

  // A CAPA DA COLUNA DE DIREÇÃO: um tronco de plástico que desce do quadro até
  // o cubo do volante. Sem ela o quadro vira um tablet colado no painel — é a
  // peça que amarra os instrumentos ao volante, e é também o que um carro de
  // verdade tem ali.
  const vol = arranjo.volante;
  ctx.fillStyle = tons.plasticoSombra;
  ctx.beginPath();
  ctx.moveTo(i.x - largura * 0.21, y + altura * 0.7);
  ctx.lineTo(i.x + largura * 0.21, y + altura * 0.7);
  ctx.lineTo(vol.x + vol.raio * 0.2, vol.y);
  ctx.lineTo(vol.x - vol.raio * 0.2, vol.y);
  ctx.closePath();
  ctx.fill();

  // Sombra do quadro caindo no painel: é o que tira o ar de adesivo.
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  arredondado(ctx, x - r * 0.1, y + r * 0.12, largura + r * 0.2, altura, r * 0.5);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Capô: a mesma caixa, um tiquinho maior e levantada, pintada antes.
  ctx.fillStyle = tons.plastico;
  ctx.beginPath();
  arredondado(ctx, x - r * 0.18, y - r * 0.4, largura + r * 0.36, altura + r * 0.4, r * 0.55);
  ctx.fill();
  // A pestana do capô: a faixa de luz na quina de cima é o que dá a ela a
  // espessura de uma peça dobrada em cima dos relógios.
  ctx.strokeStyle = 'rgba(236,244,255,0.26)';
  ctx.lineWidth = Math.max(2, r * 0.06);
  ctx.beginPath();
  ctx.moveTo(x - r * 0.1, y - r * 0.3);
  ctx.quadraticCurveTo(i.x, y - r * 0.56, x + largura + r * 0.1, y - r * 0.3);
  ctx.stroke();

  // O fundo do quadro, bem escuro, com a sombra do capô caindo no alto.
  const fundo = ctx.createLinearGradient(0, y, 0, y + altura);
  fundo.addColorStop(0, '#05070a');
  fundo.addColorStop(0.45, '#0d1116');
  fundo.addColorStop(1, '#070a0e');
  ctx.fillStyle = fundo;
  ctx.beginPath();
  arredondado(ctx, x, y, largura, altura, r * 0.4);
  ctx.fill();

  // Velocímetro no meio, conta-giros à esquerda, combustível à direita.
  const raioGiro = r * 0.74;
  const raioTanque = r * 0.62;
  relogioDoPainel(ctx, i.x, i.y, r, {
    valor: Math.abs(carro.vx) * 3.6,
    maximo: 200,
    passo: 20,
    rotulo: 'km/h',
    corPonteiro: '#e8412e',
    digitos: true,
  });
  relogioDoPainel(ctx, i.x - r - raioGiro - r * 0.16, i.y, raioGiro, {
    valor: carro.rotacao / 1000,
    maximo: Math.max(1, Math.round(carro.ficha.rotacaoMaxima / 1000)),
    passo: 1,
    rotulo: 'x1000',
    corPonteiro: carro.cortando ? '#ff6a52' : '#e8412e',
    digitos: true,
  });
  const tanque = partida.missao.combustivel !== undefined
    ? carro.combustivel / partida.missao.combustivel
    : carro.combustivel / carro.ficha.tanque;
  relogioDoPainel(ctx, i.x + r + raioTanque + r * 0.2, i.y, raioTanque, {
    valor: limitar(tanque, 0, 1),
    maximo: 1,
    passo: 0.5,
    extremos: ['E', 'F'],
    corPonteiro: tanque < 0.18 ? '#ff6a52' : '#e8412e',
  });

  // Luzes-espia na faixa de baixo do quadro, fora do corpo dos relógios.
  // `aroVolante` negativo é aro girado para a ESQUERDA — é a mesma convenção do
  // comando, e é por isso que a seta da esquerda acende no valor negativo.
  const piscando = Math.sin(tempo * 5.2) > 0;
  const aro = carro.aroVolante;
  const yEspia = i.y + r * 1.18;
  seta(ctx, i.x - r * 1.5, yEspia, r, -1, piscando && aro < -0.9);
  seta(ctx, i.x + r * 1.5, yEspia, r, 1, piscando && aro > 0.9);
  espia(ctx, i.x - r * 0.55, yEspia, r, 'ABS',
    carro.travandoFreio > 0 && carro.ficha.abs ? '#ffd24a' : null);
  espia(ctx, i.x + r * 0.55, yEspia, r, '!',
    carro.dano > 0.66 && piscando ? '#ff5b4a' : null);

  // Vidro do quadro: um brilho diagonal por cima de tudo.
  const brilho = ctx.createLinearGradient(x, y, x + largura * 0.5, y + altura);
  brilho.addColorStop(0, 'rgba(226,238,250,0.10)');
  brilho.addColorStop(0.5, 'rgba(226,238,250,0.02)');
  brilho.addColorStop(1, 'rgba(226,238,250,0)');
  ctx.fillStyle = brilho;
  ctx.beginPath();
  arredondado(ctx, x, y, largura, altura, r * 0.4);
  ctx.fill();
  ctx.restore();
}

function seta(ctx, x, y, raio, lado, aceso) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(lado, 1);
  // Desenhada apontando para a DIREITA; `lado` -1 espelha para a esquerda.
  ctx.fillStyle = aceso ? '#4ee07a' : 'rgba(74,92,80,0.45)';
  ctx.beginPath();
  ctx.moveTo(raio * 0.2, 0);
  ctx.lineTo(0, -raio * 0.2);
  ctx.lineTo(0, -raio * 0.09);
  ctx.lineTo(-raio * 0.2, -raio * 0.09);
  ctx.lineTo(-raio * 0.2, raio * 0.09);
  ctx.lineTo(0, raio * 0.09);
  ctx.lineTo(0, raio * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function espia(ctx, x, y, raio, texto, cor) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(raio * 0.21)}px ${FONTE}`;
  ctx.fillStyle = cor || 'rgba(104,116,132,0.4)';
  ctx.fillText(texto, x, y);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// O console e a alavanca.
// ---------------------------------------------------------------------------

/** O console entre os bancos: a base em que a alavanca e o P R N D moram. */
function consoleCentral(ctx, arranjo, tons, L, A) {
  const c = arranjo.consoleCentral;
  const recuo = (c.x1 - c.x0) * 0.1;

  ctx.save();
  // O console é o MESMO plástico do painel, um tom acima: ele é uma peça que
  // sai do painel, não uma folha solta apoiada nele. Com a cor clara que tinha
  // antes parecia papel recortado colado por cima.
  const g = ctx.createLinearGradient(0, c.topo, 0, A);
  g.addColorStop(0, tons.plastico);
  g.addColorStop(1, tons.plasticoSombra);
  ctx.fillStyle = g;
  ctx.beginPath();
  // Trapézio: estreito lá na frente, largo perto do banco. É a perspectiva que
  // faz o console parecer deitado entre os bancos em vez de colado na tela.
  ctx.moveTo(c.x0 + recuo, c.topo);
  ctx.lineTo(c.x1 - recuo, c.topo);
  ctx.lineTo(c.x1, A);
  ctx.lineTo(c.x0, A);
  ctx.closePath();
  ctx.fill();

  // Só a quina de cima pega luz — as laterais são o vinco da peça.
  ctx.strokeStyle = 'rgba(236,244,255,0.16)';
  ctx.lineWidth = Math.max(1.5, A * 0.003);
  ctx.beginPath();
  ctx.moveTo(c.x0 + recuo, c.topo);
  ctx.lineTo(c.x1 - recuo, c.topo);
  ctx.stroke();
  ctx.restore();
}

/** A alavanca de marcha, no console à direita do volante. */
function desenharAlavanca(ctx, partida, arranjo) {
  const a = arranjo.alavancaDeMarcha;
  if (!a) return;
  const carro = partida.carro;

  // O gesto empurra a alavanca para frente ou puxa para trás. A ré é diferente:
  // antes de puxar, a mão APERTA o anel embaixo da manopla — então o movimento
  // tem um mergulho antes de vir para trás.
  const onda = Math.sin(Math.PI * carro.gestoFase);
  const curso = carro.gestoTipo === 'nenhum' ? 0 : onda * carro.gestoForca;
  const inclinacao = curso * carro.gestoDirecao * 0.42;
  const mergulho = carro.gestoTipo === 're' ? onda * a.altura * 0.12 : 0;

  const px = a.x + Math.sin(inclinacao) * a.altura;
  const py = a.y - Math.cos(inclinacao) * a.altura + mergulho;
  const bola = a.altura * 0.27;

  ctx.save();
  // A coifa de couro na base, com os vincos. O disco preto chapado de antes
  // deixava a alavanca com cara de manche de fliperama espetado no console.
  const coifa = ctx.createLinearGradient(0, a.y - a.altura * 0.32, 0, a.y + a.altura * 0.1);
  coifa.addColorStop(0, '#333a45');
  coifa.addColorStop(1, '#0b0d11');
  ctx.fillStyle = coifa;
  ctx.beginPath();
  ctx.moveTo(a.x - a.altura * 0.14, a.y - a.altura * 0.34);
  ctx.quadraticCurveTo(a.x - a.altura * 0.34, a.y - a.altura * 0.08,
    a.x - a.altura * 0.44, a.y + a.altura * 0.1);
  ctx.lineTo(a.x + a.altura * 0.44, a.y + a.altura * 0.1);
  ctx.quadraticCurveTo(a.x + a.altura * 0.34, a.y - a.altura * 0.08,
    a.x + a.altura * 0.14, a.y - a.altura * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = Math.max(1, a.altura * 0.016);
  for (let i = 1; i <= 3; i++) {
    const t = i / 4;
    const meia = a.altura * (0.14 + 0.3 * t);
    const yy = a.y - a.altura * (0.34 - 0.44 * t);
    ctx.beginPath();
    ctx.moveTo(a.x - meia, yy);
    ctx.lineTo(a.x + meia, yy);
    ctx.stroke();
  }

  // Haste.
  ctx.strokeStyle = '#99a4b4';
  ctx.lineWidth = Math.max(4, a.altura * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y - a.altura * 0.26);
  ctx.lineTo(px, py);
  ctx.stroke();

  // Manopla.
  const g = ctx.createRadialGradient(px - bola * 0.4, py - bola * 0.55, bola * 0.12, px, py, bola);
  g.addColorStop(0, '#596270');
  g.addColorStop(1, '#13171c');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(px, py, bola, 0, TAU);
  ctx.fill();

  // A marcha engatada, escrita na manopla.
  ctx.fillStyle = 'rgba(236,240,246,0.9)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(bola * 1.0)}px ${FONTE}`;
  ctx.fillText(carro.sentido < 0 ? 'R' : String(carro.marcha), px, py + bola * 0.04);
  ctx.restore();

  a.manopla = { x: px, y: py, raio: bola };
}

// ---------------------------------------------------------------------------
// O volante.
// ---------------------------------------------------------------------------

/**
 * O volante, em perspectiva.
 *
 * Visto de trás do banco, um aro redondo vira uma elipse — e é esse achatamento
 * que faz o desenho parecer um objeto deitado à sua frente em vez de um adesivo
 * colado na tela. Quem pinta o aro é o mesmo `desenharVolante` do catálogo, e é
 * por isso que o Besouro continua tendo o volante do Besouro aqui dentro.
 */
function desenharVolanteDaCabine(ctx, partida, entrada, arranjo) {
  const v = arranjo.volante;
  const carro = partida.carro;

  ctx.save();

  // Sombra do aro no painel. (A coluna de direção quem desenha é o quadro de
  // instrumentos: ela nasce lá e morre aqui no cubo, e é desenhada antes para
  // o aro passar por cima dela.)
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(v.x + v.raio * 0.05, v.y + v.raio * v.achatamento * 0.12,
    v.raio * 1.04, v.raio * v.achatamento * 1.06, 0, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.translate(v.x, v.y);
  ctx.scale(1, v.achatamento);
  desenharVolante(ctx, partida.modelo.volante, {
    x: 0, y: 0, raio: v.raio,
    angulo: carro.aroVolante,
    alfa: 1,
    destaque: entrada.arrasto ? 0.45 : 0,
  });
  ctx.restore();
}

// ---------------------------------------------------------------------------
// O motorista.
// ---------------------------------------------------------------------------

/**
 * Os braços do motorista.
 *
 * Duas curvas que saem de baixo da tela — de onde estariam os ombros de quem
 * está sentado — e terminam nas mãos, no aro. A mão direita sai do aro e vai na
 * alavanca quando `carro.maoNaMarcha` sobe, que é o que a troca de marcha
 * marca; o braço acompanha, e é isso que faz a troca parecer um gesto em vez de
 * um número mudando no canto da tela.
 */
function desenharBracos(ctx, partida, arranjo, A) {
  const v = arranjo.volante;
  const carro = partida.carro;
  const R = v.raio;

  // A mão vai junto com o aro e satura macio: ver PEGADA_MAXIMA.
  const giroDaPegada = PEGADA_MAXIMA * Math.tanh(carro.aroVolante / PEGADA_MAXIMA);

  const noAro = (anguloBase) => {
    const t = anguloBase + giroDaPegada;
    // Tangente da ELIPSE, não do círculo: num aro achatado as duas diferem, e
    // é a da elipse que deixa a mão deitada em cima do aro em vez de atravessada.
    return {
      x: v.x + Math.cos(t) * R,
      y: v.y + Math.sin(t) * R * v.achatamento,
      tangente: Math.atan2(Math.cos(t) * v.achatamento, -Math.sin(t)),
    };
  };

  const esquerda = noAro(PEGADA_ESQUERDA);
  let direita = noAro(PEGADA_DIREITA);

  // A mão direita, indo e voltando da alavanca.
  const mao = limitar(carro.maoNaMarcha, 0, 1);
  const manopla = arranjo.alavancaDeMarcha && arranjo.alavancaDeMarcha.manopla;
  if (mao > 0.01 && manopla) {
    direita = {
      x: misturar(direita.x, manopla.x, mao),
      y: misturar(direita.y, manopla.y, mao),
      tangente: misturar(direita.tangente, 0, mao),
    };
  }

  // Os ombros ficam logo abaixo da borda, não enterrados: enterrados demais, o
  // antebraço vira dois cotocos nos cantos e some o gesto inteiro da marcha.
  const ombroY = A + R * 0.14;
  braco(ctx, v.x - R * 0.46, ombroY, esquerda, -1, R);
  braco(ctx, v.x + R * 0.60, ombroY, direita, 1, R);
  desenharMao(ctx, esquerda, R, -1);
  desenharMao(ctx, direita, R, 1);
}

/** Um antebraço: curva grossa do ombro até a mão, com o cotovelo para fora. */
function braco(ctx, ombroX, ombroY, mao, lado, R) {
  const meioX = (ombroX + mao.x) / 2 + lado * R * 0.3;
  const meioY = (ombroY + mao.y) / 2 + R * 0.06;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Contorno escuro: é o que separa o braço do painel escuro atrás dele.
  ctx.strokeStyle = 'rgba(8,11,16,0.85)';
  ctx.lineWidth = R * 0.275;
  ctx.beginPath();
  ctx.moveTo(ombroX, ombroY);
  ctx.quadraticCurveTo(meioX, meioY, mao.x, mao.y);
  ctx.stroke();

  // Manga, por fora.
  ctx.strokeStyle = MANGA;
  ctx.lineWidth = R * 0.235;
  ctx.beginPath();
  ctx.moveTo(ombroX, ombroY);
  ctx.quadraticCurveTo(meioX, meioY, mao.x, mao.y);
  ctx.stroke();

  // Uma luz na borda de cima, que é o que dá volume a um traço grosso.
  ctx.strokeStyle = MANGA_LUZ;
  ctx.lineWidth = R * 0.07;
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  ctx.moveTo(ombroX - lado * R * 0.05, ombroY);
  ctx.quadraticCurveTo(meioX - lado * R * 0.06, meioY - R * 0.055,
    mao.x - lado * R * 0.035, mao.y - R * 0.045);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // O punho aparecendo na ponta da manga.
  ctx.strokeStyle = PELE_SOMBRA;
  ctx.lineWidth = R * 0.155;
  ctx.beginPath();
  const puloX = misturar(mao.x, meioX, 0.26);
  const puloY = misturar(mao.y, meioY, 0.26);
  ctx.moveTo(puloX, puloY);
  ctx.lineTo(mao.x, mao.y);
  ctx.stroke();
  ctx.restore();
}

/**
 * Uma mão fechada no aro.
 *
 * Costas da mão por cima, quatro dedos dobrando para dentro do aro e o polegar
 * do lado de fora. Desenhada deitada na tangente do aro, não na do círculo:
 * é isso que faz a mão parecer apoiada no aro em vez de atravessada nele.
 */
function desenharMao(ctx, mao, R, lado) {
  const comprimento = R * 0.135;   // ao longo do aro
  const largura = R * 0.105;       // atravessando o aro

  // Girada a tangente, o +y local aponta SEMPRE para o centro do aro — some
  // para o topo, para o lado, de cabeça para baixo, em qualquer ponto da
  // elipse. É o que deixa os dedos dobrarem por dentro do aro sem um "se" por
  // quadrante do volante.
  ctx.save();
  ctx.translate(mao.x, mao.y);
  ctx.rotate(mao.tangente);

  // Dedos: quatro cilindros curtos dobrando por cima do aro, para dentro.
  ctx.lineCap = 'round';
  ctx.strokeStyle = PELE_SOMBRA;
  ctx.lineWidth = largura * 0.42;
  for (let i = 0; i < 4; i++) {
    const t = -comprimento * 0.62 + (i * comprimento * 1.24) / 3;
    ctx.beginPath();
    ctx.moveTo(t, -largura * 0.1);
    ctx.lineTo(t, largura * 1.3);
    ctx.stroke();
  }

  // Costas da mão, por cima dos dedos.
  const g = ctx.createLinearGradient(0, -largura, 0, largura);
  g.addColorStop(0, PELE_LUZ);
  g.addColorStop(0.55, PELE);
  g.addColorStop(1, PELE_SOMBRA);
  ctx.fillStyle = g;
  ctx.beginPath();
  arredondado(ctx, -comprimento, -largura * 0.78, comprimento * 2, largura * 1.56,
    largura * 0.5);
  ctx.fill();

  // Polegar, do lado de fora do aro.
  ctx.fillStyle = PELE;
  ctx.beginPath();
  ctx.ellipse(-comprimento * 0.5, -largura * 0.62,
    comprimento * 0.52, largura * 0.34, -0.35 * lado, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------------------

/**
 * Um relógio de painel: aro escuro, riscos, números e ponteiro.
 *
 * Serve para o velocímetro, para o conta-giros e para o marcador de combustível
 * — os outros são só menores, com menos riscos e com letra em vez de número nas
 * pontas. Um desenho só para os três evita que fiquem de famílias diferentes no
 * mesmo painel, que é o que mais denuncia painel montado às pressas.
 */
export function relogioDoPainel(ctx, cx, cy, raio, opcoes) {
  const inicio = Math.PI * 0.76;
  const fim = Math.PI * 2.24;
  const fracao = limitar(opcoes.valor / opcoes.maximo, 0, 1);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const fundo = ctx.createRadialGradient(cx - raio * 0.3, cy - raio * 0.4, raio * 0.1, cx, cy, raio);
  fundo.addColorStop(0, '#2a2f36');
  fundo.addColorStop(1, '#0d1013');
  ctx.fillStyle = fundo;
  ctx.beginPath();
  ctx.arc(cx, cy, raio, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(210,216,224,0.5)';
  ctx.lineWidth = Math.max(2, raio * 0.05);
  ctx.stroke();

  // Riscos e números.
  const quantos = Math.round(opcoes.maximo / opcoes.passo);
  for (let i = 0; i <= quantos; i++) {
    const t = i / quantos;
    const a = inicio + (fim - inicio) * t;
    const grande = i % 2 === 0;
    ctx.strokeStyle = t > 0.82 ? 'rgba(232,74,58,0.9)' : 'rgba(236,240,246,0.78)';
    ctx.lineWidth = Math.max(1.4, raio * (grande ? 0.045 : 0.028));
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * raio * 0.84, cy + Math.sin(a) * raio * 0.84);
    ctx.lineTo(cx + Math.cos(a) * raio * (grande ? 0.68 : 0.74),
      cy + Math.sin(a) * raio * (grande ? 0.68 : 0.74));
    ctx.stroke();

    if (opcoes.digitos && grande) {
      ctx.fillStyle = 'rgba(236,240,246,0.85)';
      ctx.font = `600 ${Math.round(raio * 0.17)}px ${FONTE}`;
      ctx.fillText(String(Math.round(opcoes.maximo * t)),
        cx + Math.cos(a) * raio * 0.54, cy + Math.sin(a) * raio * 0.54);
    }
  }
  if (opcoes.extremos) {
    ctx.fillStyle = 'rgba(236,240,246,0.85)';
    ctx.font = `700 ${Math.round(raio * 0.26)}px ${FONTE}`;
    ctx.fillText(opcoes.extremos[0],
      cx + Math.cos(inicio) * raio * 0.52, cy + Math.sin(inicio) * raio * 0.52);
    ctx.fillText(opcoes.extremos[1],
      cx + Math.cos(fim) * raio * 0.52, cy + Math.sin(fim) * raio * 0.52);
  }
  if (opcoes.rotulo) {
    ctx.fillStyle = 'rgba(236,240,246,0.55)';
    ctx.font = `600 ${Math.round(raio * 0.15)}px ${FONTE}`;
    ctx.fillText(opcoes.rotulo, cx, cy + raio * 0.42);
  }

  // Ponteiro, com o eixo por cima.
  const a = inicio + (fim - inicio) * fracao;
  ctx.strokeStyle = opcoes.corPonteiro;
  ctx.lineWidth = Math.max(2, raio * 0.055);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(a) * raio * 0.14, cy - Math.sin(a) * raio * 0.14);
  ctx.lineTo(cx + Math.cos(a) * raio * 0.78, cy + Math.sin(a) * raio * 0.78);
  ctx.stroke();
  ctx.fillStyle = '#20242a';
  ctx.beginPath();
  ctx.arc(cx, cy, raio * 0.11, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Retângulo de cantos redondos, sem depender de `roundRect` do navegador. */
function arredondado(ctx, x, y, largura, altura, raio) {
  const r = Math.min(raio, largura / 2, altura / 2);
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + largura - r, y);
  ctx.quadraticCurveTo(x + largura, y, x + largura, y + r);
  ctx.lineTo(x + largura, y + altura - r);
  ctx.quadraticCurveTo(x + largura, y + altura, x + largura - r, y + altura);
  ctx.lineTo(x + r, y + altura);
  ctx.quadraticCurveTo(x, y + altura, x, y + altura - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
