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
const PELE = '#e3ad86';
const PELE_LUZ = '#f6cda8';
const PELE_SOMBRA = '#b57a52';
const PELE_VINCO = '#95603c';
// A manga é CLARA de propósito, camisa de manga comprida. Com o tom escuro que
// tinha antes o braço sumia dentro do painel escuro: existia no desenho e não
// existia na tela.
const MANGA = '#c2cad5';
const MANGA_LUZ = '#e9eef4';
const MANGA_SOMBRA = '#8e97a4';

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
const PEGADA_MAXIMA = 0.45;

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
  luzDaCabine(ctx, L, A);
}

/**
 * A luz de dentro do carro, por cima de tudo.
 *
 * Dentro de um carro a luz entra por um buraco só — o pára-brisa — e cai
 * depressa para os cantos: o fundo do painel, os pés das colunas e o pé das
 * portas ficam bem mais escuros que o meio. Sem essa queda cada peça fica com o
 * seu tom sozinha, e a cabine parece um desenho montado por cima da cena em vez
 * de um lugar com luz própria.
 */
function luzDaCabine(ctx, L, A) {
  ctx.save();
  const g = ctx.createRadialGradient(L * 0.5, A * 0.42, A * 0.3, L * 0.5, A * 0.5, A * 1.08);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.62, 'rgba(4,7,12,0.16)');
  g.addColorStop(1, 'rgba(4,7,12,0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, L, A);
  ctx.restore();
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
  // Cinza de painel, não preto: de dia entra muita luz pelo pára-brisa e o
  // interior de um carro é cinza-médio. Pintado quase preto, como estava, some
  // o relevo todo — grelha, vinco e console viram uma mancha escura só.
  const base = misturarCor(cor, 0x3b4350, 0.93);
  return {
    plastico: corTexto(base),
    plasticoLuz: corTexto(tonalizar(base, 1.42)),
    plasticoSombra: corTexto(tonalizar(base, 0.66)),
    teto: corTexto(tonalizar(base, 0.86)),
    fundo: corTexto(tonalizar(base, 0.44)),
  };
}

// ---------------------------------------------------------------------------
// A carcaça: teto, colunas e o furo do pára-brisa.
// ---------------------------------------------------------------------------

/** O contorno do pára-brisa. Quem desenha a cabine e quem recorta nela usam este. */
function caminhoDoVidro(ctx, arranjo, L, A) {
  const topo = arranjo.painelTopo;
  const topoVidro = A * 0.085;
  // O painel é mais BAIXO na beira e mais ALTO no meio. Não é capricho: o meio
  // do painel é a parte mais longe do olho, e o que está longe sobe na tela em
  // direção ao horizonte. Painel reto é a marca de cabine desenhada de frente.
  const baseLado = topo + A * 0.045;
  const baseMeio = topo - A * 0.028;
  const canto = A * 0.05;
  // Pára-brisa trapezoidal — mais largo embaixo que em cima, como o de qualquer
  // carro — com as quinas arredondadas: quina em bico é recorte de papel.
  ctx.moveTo(L * 0.225 + canto, topoVidro);
  ctx.quadraticCurveTo(L * 0.5, topoVidro - A * 0.028, L * 0.775 - canto, topoVidro);
  ctx.quadraticCurveTo(L * 0.80, topoVidro + canto * 0.25, L * 0.845, baseLado - A * 0.07);
  ctx.lineTo(L * 0.858, baseLado);
  ctx.quadraticCurveTo(L * 0.5, baseMeio, L * 0.142, baseLado);
  ctx.lineTo(L * 0.155, baseLado - A * 0.07);
  ctx.quadraticCurveTo(L * 0.20, topoVidro + canto * 0.25, L * 0.225 + canto, topoVidro);
  ctx.closePath();
}

/**
 * O contorno de uma janela de porta.
 *
 * É pela janela lateral que se vê o espelho preso na porta — e é por isso que
 * ela existe aqui: sem janela, o espelho vira um retângulo flutuando colado no
 * painel. O quadrilátero é maior na beira da tela que junto à coluna porque
 * aquela beira é a parte da janela mais PERTO do motorista.
 */
function caminhoDaJanela(ctx, arranjo, L, A, lado) {
  const topo = arranjo.painelTopo;
  const espelhar = (x) => (lado < 0 ? x : L - x);
  const x0 = espelhar(0);
  const x1 = espelhar(L * 0.148);
  ctx.moveTo(x0, A * 0.045);
  ctx.lineTo(x1, A * 0.175);
  ctx.lineTo(espelhar(L * 0.118), topo - A * 0.015);
  ctx.lineTo(x0, topo + A * 0.075);
  ctx.closePath();
}

function carcaca(ctx, partida, arranjo, tons, L, A) {
  ctx.save();

  // A cabine inteira é a tela MENOS os três vidros: pára-brisa e as duas
  // janelas de porta. Uma peça só, sem emenda — teto, colunas e portas.
  ctx.fillStyle = tons.teto;
  ctx.beginPath();
  ctx.rect(0, 0, L, A);
  caminhoDoVidro(ctx, arranjo, L, A);
  caminhoDaJanela(ctx, arranjo, L, A, -1);
  caminhoDaJanela(ctx, arranjo, L, A, 1);
  ctx.fill('evenodd');

  // Friso claro na beira dos vidros: é o que separa a coluna do mundo lá fora e
  // o que faz a carcaça parecer ter espessura em vez de ser um recorte.
  ctx.strokeStyle = tons.plasticoLuz;
  ctx.lineWidth = Math.max(2, A * 0.006);
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  caminhoDoVidro(ctx, arranjo, L, A);
  caminhoDaJanela(ctx, arranjo, L, A, -1);
  caminhoDaJanela(ctx, arranjo, L, A, 1);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Um fio de fumê na janela de porta, só para o vidro existir.
  for (const lado of [-1, 1]) {
    ctx.save();
    ctx.beginPath();
    caminhoDaJanela(ctx, arranjo, L, A, lado);
    ctx.clip();
    const g = ctx.createLinearGradient(0, A * 0.04, 0, arranjo.painelTopo);
    g.addColorStop(0, 'rgba(16,24,36,0.42)');
    g.addColorStop(0.5, 'rgba(16,24,36,0.06)');
    g.addColorStop(1, 'rgba(16,24,36,0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, L, A);
    ctx.restore();
  }

  // Daqui para baixo, só dentro do pára-brisa.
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
  const baseLado = topo + A * 0.045;
  const baseMeio = topo - A * 0.028;

  ctx.save();
  // O painel tem DOIS andares, como o de um carro: a prateleira de cima, que
  // pega a luz do pára-brisa, e a frente escura embaixo, onde ficam as saídas
  // de ar e os comandos. Um retângulo com gradiente só não tem andar nenhum.
  const g = ctx.createLinearGradient(0, baseMeio, 0, A);
  g.addColorStop(0, tons.plasticoLuz);
  g.addColorStop(0.13, tons.plastico);
  g.addColorStop(0.5, tons.plastico);
  g.addColorStop(1, tons.plasticoSombra);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, baseLado);
  ctx.quadraticCurveTo(L * 0.5, baseMeio, L, baseLado);
  ctx.lineTo(L, A);
  ctx.lineTo(0, A);
  ctx.closePath();
  ctx.fill();

  // Linha de luz correndo na borda de cima do painel.
  ctx.strokeStyle = 'rgba(236,244,255,0.24)';
  ctx.lineWidth = Math.max(1.5, A * 0.004);
  ctx.beginPath();
  ctx.moveTo(0, baseLado);
  ctx.quadraticCurveTo(L * 0.5, baseMeio, L, baseLado);
  ctx.stroke();

  // O vinco que separa a prateleira da frente do painel.
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = Math.max(1.5, A * 0.005);
  ctx.beginPath();
  ctx.moveTo(0, baseLado + A * 0.075);
  ctx.quadraticCurveTo(L * 0.5, baseMeio + A * 0.075, L, baseLado + A * 0.075);
  ctx.stroke();

  // Saídas de ar: grelhas retangulares na frente do painel, uma de cada lado.
  // Detalhe barato que dá escala — sem elas o painel é uma rampa escura sem
  // tamanho, e é pela grelha que o olho sabe o quanto o painel é largo.
  const yAr = baseLado + A * 0.105;
  grelha(ctx, L * 0.045, yAr + A * 0.012, L * 0.105, A * 0.05, tons);
  grelha(ctx, L * 0.205, yAr, L * 0.105, A * 0.05, tons);
  grelha(ctx, L * 0.695, yAr, L * 0.105, A * 0.05, tons);
  grelha(ctx, L * 0.855, yAr + A * 0.012, L * 0.105, A * 0.05, tons);

  // E as portas, por último: elas estão mais perto do motorista que o painel.
  for (const lado of [-1, 1]) painelDaPorta(ctx, arranjo, tons, L, A, lado);
  ctx.restore();
}

/**
 * O painel da porta: o que se vê do carro abaixo da janela lateral, com o
 * friso de cima, o descanso de braço e a maçaneta afundada.
 */
function painelDaPorta(ctx, arranjo, tons, L, A, lado) {
  const topo = arranjo.painelTopo;
  const espelhar = (x) => (lado < 0 ? x : L - x);
  const xDentro = espelhar(L * 0.135);
  const xFora = espelhar(0);

  ctx.save();
  const g = ctx.createLinearGradient(0, topo - A * 0.02, 0, A);
  g.addColorStop(0, tons.plastico);
  g.addColorStop(0.3, tons.plasticoSombra);
  g.addColorStop(1, tons.fundo);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(xFora, topo + A * 0.07);
  ctx.lineTo(espelhar(L * 0.118), topo - A * 0.015);
  ctx.lineTo(xDentro, topo + A * 0.10);
  ctx.lineTo(xDentro, A);
  ctx.lineTo(xFora, A);
  ctx.closePath();
  ctx.fill();

  // Friso de luz no topo da porta, na linha da janela.
  ctx.strokeStyle = 'rgba(236,244,255,0.22)';
  ctx.lineWidth = Math.max(1.5, A * 0.005);
  ctx.beginPath();
  ctx.moveTo(xFora, topo + A * 0.07);
  ctx.lineTo(espelhar(L * 0.118), topo - A * 0.015);
  ctx.stroke();

  // Descanso de braço: a peça que avança da porta para dentro do carro.
  const yBraco = topo + A * 0.135;
  ctx.fillStyle = tons.plastico;
  ctx.beginPath();
  ctx.moveTo(xFora, yBraco);
  ctx.lineTo(espelhar(L * 0.105), yBraco + A * 0.03);
  ctx.lineTo(espelhar(L * 0.105), yBraco + A * 0.115);
  ctx.lineTo(xFora, yBraco + A * 0.145);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(236,244,255,0.16)';
  ctx.lineWidth = Math.max(1, A * 0.004);
  ctx.beginPath();
  ctx.moveTo(xFora, yBraco);
  ctx.lineTo(espelhar(L * 0.105), yBraco + A * 0.03);
  ctx.stroke();

  // Maçaneta afundada, logo acima do descanso.
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  arredondado(ctx, Math.min(xFora, espelhar(L * 0.085)) + L * 0.012,
    yBraco - A * 0.075, L * 0.058, A * 0.034, A * 0.012);
  ctx.fill();
  ctx.restore();
}

function grelha(ctx, x, y, largura, altura, tons) {
  ctx.save();
  // A boca da saída de ar é um rasgo escuro com a aleta clara dentro: é o
  // contraste do escuro com a aleta que faz o olho ver um buraco no painel.
  const g = ctx.createLinearGradient(0, y, 0, y + altura);
  g.addColorStop(0, 'rgba(4,6,9,0.92)');
  g.addColorStop(1, 'rgba(16,20,26,0.8)');
  ctx.fillStyle = g;
  ctx.beginPath();
  arredondado(ctx, x, y, largura, altura, altura * 0.26);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = Math.max(1, altura * 0.06);
  ctx.stroke();

  ctx.strokeStyle = tons.plasticoLuz;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = Math.max(1, altura * 0.08);
  for (let i = 1; i <= 3; i++) {
    const yy = y + (altura * i) / 4;
    ctx.beginPath();
    ctx.moveTo(x + largura * 0.07, yy);
    ctx.lineTo(x + largura * 0.93, yy);
    ctx.stroke();
  }
  // A aleta de cima pega mais luz que as outras.
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.moveTo(x + largura * 0.07, y + altura * 0.22);
  ctx.lineTo(x + largura * 0.93, y + altura * 0.22);
  ctx.stroke();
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
  const vol = arranjo.volante;
  const xGiro = i.x - i.separacao;
  const xVelocidade = i.x + i.separacao;
  const largura = i.separacao * 2 + r * 2.5;
  const altura = r * 2.5;
  const x = i.x - largura / 2;
  const y = i.y - altura / 2;

  ctx.save();

  // A CAPA DA COLUNA DE DIREÇÃO: o tronco de plástico que desce do quadro até o
  // cubo do volante. Sem ela o quadro vira um tablet pendurado no painel — é a
  // peça que amarra os instrumentos ao volante, e é o que um carro tem ali.
  ctx.fillStyle = tons.plasticoSombra;
  ctx.beginPath();
  ctx.moveTo(i.x - largura * 0.17, i.y);
  ctx.lineTo(i.x + largura * 0.17, i.y);
  ctx.lineTo(vol.x + vol.raio * 0.22, vol.y);
  ctx.lineTo(vol.x - vol.raio * 0.22, vol.y);
  ctx.closePath();
  ctx.fill();

  // O CAPÔ EM BINÓCULO: dois arcos, um por mostrador, com a ponte no meio. É o
  // formato do capô de instrumentos de qualquer carro de passeio — e é ele que
  // dá a sombra que afunda os relógios no painel.
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  caminhoDoBinoculo(ctx, xGiro, xVelocidade, i.y + r * 0.1, r * 1.3);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = tons.plastico;
  ctx.beginPath();
  caminhoDoBinoculo(ctx, xGiro, xVelocidade, i.y - r * 0.06, r * 1.26);
  ctx.fill();
  ctx.strokeStyle = 'rgba(236,244,255,0.26)';
  ctx.lineWidth = Math.max(1.5, r * 0.05);
  ctx.beginPath();
  ctx.arc(xGiro, i.y - r * 0.06, r * 1.26, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(xVelocidade, i.y - r * 0.06, r * 1.26, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();

  // O fundo do quadro, bem escuro, com a sombra do capô caindo no alto.
  const fundo = ctx.createLinearGradient(0, y, 0, y + altura);
  fundo.addColorStop(0, '#05070a');
  fundo.addColorStop(0.45, '#0d1116');
  fundo.addColorStop(1, '#070a0e');
  ctx.fillStyle = fundo;
  ctx.beginPath();
  caminhoDoBinoculo(ctx, xGiro, xVelocidade, i.y, r * 1.15);
  ctx.fill();

  // Dois mostradores do mesmo tamanho, lado a lado: conta-giros à esquerda,
  // velocímetro à direita — a dupla que todo painel de carro tem.
  relogioDoPainel(ctx, xVelocidade, i.y, r, {
    valor: Math.abs(carro.vx) * 3.6,
    maximo: 200,
    passo: 20,
    rotulo: 'km/h',
    corPonteiro: '#f08030',
    digitos: true,
  });
  relogioDoPainel(ctx, xGiro, i.y, r, {
    valor: carro.rotacao / 1000,
    maximo: Math.max(1, Math.round(carro.ficha.rotacaoMaxima / 1000)),
    passo: 1,
    rotulo: 'x1000',
    corPonteiro: carro.cortando ? '#ff6a52' : '#f08030',
    digitos: true,
  });

  // O combustível é uma fita fina DENTRO do velocímetro, embaixo: num painel de
  // dois relógios é onde ele mora, e assim não rouba lugar de nenhum deles.
  const tanque = partida.missao.combustivel !== undefined
    ? carro.combustivel / partida.missao.combustivel
    : carro.combustivel / carro.ficha.tanque;
  fitaDeCombustivel(ctx, xVelocidade, i.y + r * 0.62, r * 0.78, r * 0.16,
    limitar(tanque, 0, 1));

  // Luzes-espia: as setas no alto de cada mostrador, como em qualquer painel, e
  // as duas luzes de aviso na ponte estreita entre eles — o único lugar do
  // quadro onde não passa ponteiro nenhum.
  // `aroVolante` negativo é aro girado para a ESQUERDA — é a mesma convenção do
  // comando, e é por isso que a seta da esquerda acende no valor negativo.
  const piscando = Math.sin(tempo * 5.2) > 0;
  const aro = carro.aroVolante;
  seta(ctx, xGiro, i.y - r * 0.62, r, -1, piscando && aro < -0.9);
  seta(ctx, xVelocidade, i.y - r * 0.62, r, 1, piscando && aro > 0.9);
  espia(ctx, i.x, i.y - r * 0.3, r, 'ABS',
    carro.travandoFreio > 0 && carro.ficha.abs ? '#ffd24a' : null);
  espia(ctx, i.x, i.y + r * 0.3, r, '!',
    carro.dano > 0.66 && piscando ? '#ff5b4a' : null);

  // Vidro do quadro: um brilho diagonal por cima de tudo.
  const brilho = ctx.createLinearGradient(x, y, x + largura * 0.5, y + altura);
  brilho.addColorStop(0, 'rgba(226,238,250,0.12)');
  brilho.addColorStop(0.5, 'rgba(226,238,250,0.02)');
  brilho.addColorStop(1, 'rgba(226,238,250,0)');
  ctx.fillStyle = brilho;
  ctx.beginPath();
  caminhoDoBinoculo(ctx, xGiro, xVelocidade, i.y, r * 1.15);
  ctx.fill();
  ctx.restore();
}

/** O contorno do capô de instrumentos: dois círculos emendados por uma ponte. */
function caminhoDoBinoculo(ctx, xEsquerda, xDireita, y, raio) {
  ctx.moveTo(xEsquerda, y - raio);
  ctx.arc(xEsquerda, y, raio, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(xDireita, y + raio);
  ctx.arc(xDireita, y, raio, Math.PI / 2, -Math.PI / 2, true);
  ctx.closePath();
}

/** A fita de combustível, com o risco vermelho na reserva. */
function fitaDeCombustivel(ctx, cx, cy, largura, altura, fracao) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.beginPath();
  arredondado(ctx, cx - largura / 2, cy - altura / 2, largura, altura, altura * 0.5);
  ctx.fill();
  ctx.fillStyle = fracao < 0.18 ? '#ff6a52' : '#f0a850';
  ctx.beginPath();
  arredondado(ctx, cx - largura / 2 + altura * 0.16, cy - altura * 0.28,
    Math.max(altura * 0.56, (largura - altura * 0.32) * fracao), altura * 0.56, altura * 0.28);
  ctx.fill();
  ctx.fillStyle = 'rgba(236,240,246,0.6)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.max(7, Math.round(altura * 0.92))}px ${FONTE}`;
  ctx.fillText('F', cx + largura / 2 - altura * 0.2, cy);
  ctx.textAlign = 'left';
  ctx.fillText('E', cx - largura / 2 + altura * 0.2, cy);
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

  // A sombra que o volante joga no painel atrás dele. Cai para baixo e para a
  // direita porque a luz entra pelo pára-brisa, de cima e da esquerda — e é ela
  // que afasta o aro do painel em vez de deixá-lo colado como um adesivo.
  // É um ANEL, não um disco: a sombra é a do aro, e um disco cheio tapava o
  // quadro de instrumentos inteiro — os relógios ficavam atrás de um véu preto
  // que ninguém sabia de onde vinha.
  ctx.save();
  ctx.globalAlpha = 0.3;
  ctx.strokeStyle = '#000';
  ctx.lineWidth = v.raio * 0.17;
  ctx.beginPath();
  ctx.ellipse(v.x + v.raio * 0.03, v.y + v.raio * v.achatamento * 0.07,
    v.raio, v.raio * v.achatamento, 0, 0, TAU);
  ctx.stroke();
  ctx.restore();

  // A perspectiva é do próprio volante agora: ele recebe o achatamento e se
  // desenha deitado, com a luz parada e só os raios girando.
  desenharVolante(ctx, partida.modelo.volante, {
    x: v.x, y: v.y, raio: v.raio,
    angulo: carro.aroVolante,
    achatamento: v.achatamento,
    destaque: entrada.arrasto ? 0.35 : 0,
  });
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
  // O raio do ARO, não o do arranjo: é no aro que a mão pega, e o aro deste
  // carro pode ser bem maior ou menor que a medida de referência da cabine.
  const R = v.raioDoAro || v.raio;
  const grossura = v.espessuraDoAro || R * 0.12;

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

  // Os ombros ficam fora da tela, nos cantos de baixo: é de lá que os braços
  // de quem está sentado chegam ao volante, e é o que faz o antebraço entrar na
  // tela em diagonal em vez de brotar de dois cotocos na borda.
  const ombroY = A + R * 0.18;
  desenharBraco(ctx, v.x - R * 1.16, ombroY, esquerda, -1, R);
  desenharBraco(ctx, v.x + R * 1.2, ombroY, direita, 1, R);
  desenharMao(ctx, esquerda, R, -1, grossura);
  desenharMao(ctx, direita, R, 1, grossura);
}

/**
 * Um braço: do ombro, fora da tela, até a mão no aro.
 *
 * Não é um traço grosso — é uma PEÇA, com largura que afina do braço para o
 * punho, manga de camisa até perto da mão e um pedaço de antebraço aparecendo
 * na ponta. Traço de espessura única é o que deixava o braço com cara de
 * mangueira de jardim saindo do painel.
 */
function desenharBraco(ctx, ombroX, ombroY, mao, lado, R) {
  const ombro = { x: ombroX, y: ombroY };
  const meio = {
    x: (ombroX + mao.x) / 2 + lado * R * 0.24,
    y: (ombroY + mao.y) / 2 + R * 0.08,
  };

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // A sombra do braço no painel e no volante, deslocada para baixo.
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  contornoDoMembro(ctx, ombro, { x: meio.x + R * 0.03, y: meio.y + R * 0.05 },
    { x: mao.x + R * 0.02, y: mao.y + R * 0.05 }, R * 0.26, R * 0.195, R * 0.13);
  ctx.fill();
  ctx.globalAlpha = 1;

  // O antebraço de pele, que aparece entre o punho da camisa e a mão. Vai antes
  // para a manga cobrir a emenda.
  const pulso = pontoNaCurva(ombro, meio, mao, 0.62);
  ctx.fillStyle = PELE;
  ctx.beginPath();
  contornoDoMembro(ctx, pulso, pontoNaCurva(ombro, meio, mao, 0.82), mao,
    R * 0.17, R * 0.15, R * 0.125);
  ctx.fill();
  ctx.strokeStyle = PELE_SOMBRA;
  ctx.lineWidth = Math.max(1, R * 0.012);
  ctx.stroke();

  // A manga, da borda da tela até o punho.
  const fimDaManga = pontoNaCurva(ombro, meio, mao, 0.70);
  const meioDaManga = pontoNaCurva(ombro, meio, mao, 0.35);
  const g = ctx.createLinearGradient(
    meioDaManga.x - lado * R * 0.2, meioDaManga.y - R * 0.2,
    meioDaManga.x + lado * R * 0.2, meioDaManga.y + R * 0.2);
  g.addColorStop(0, MANGA_LUZ);
  g.addColorStop(0.5, MANGA);
  g.addColorStop(1, MANGA_SOMBRA);
  ctx.fillStyle = g;
  ctx.beginPath();
  contornoDoMembro(ctx, ombro, meioDaManga, fimDaManga, R * 0.26, R * 0.195, R * 0.145);
  ctx.fill();
  ctx.strokeStyle = 'rgba(28,34,44,0.55)';
  ctx.lineWidth = Math.max(1, R * 0.013);
  ctx.stroke();

  // Os vincos do tecido na dobra do cotovelo e o punho da camisa.
  ctx.strokeStyle = 'rgba(90,100,114,0.5)';
  ctx.lineWidth = Math.max(1, R * 0.012);
  for (const t of [0.42, 0.52]) {
    const p = pontoNaCurva(ombro, meio, mao, t);
    const d = direcaoNaCurva(ombro, meio, mao, t);
    ctx.beginPath();
    ctx.moveTo(p.x - d.ny * R * 0.09, p.y + d.nx * R * 0.09);
    ctx.quadraticCurveTo(p.x + d.nx * R * 0.03, p.y + d.ny * R * 0.03,
      p.x + d.ny * R * 0.09, p.y - d.nx * R * 0.09);
    ctx.stroke();
  }
  const d = direcaoNaCurva(ombro, meio, mao, 0.70);
  ctx.strokeStyle = MANGA_SOMBRA;
  ctx.lineWidth = Math.max(2, R * 0.022);
  ctx.beginPath();
  ctx.moveTo(fimDaManga.x - d.ny * R * 0.082, fimDaManga.y + d.nx * R * 0.082);
  ctx.lineTo(fimDaManga.x + d.ny * R * 0.082, fimDaManga.y - d.nx * R * 0.082);
  ctx.stroke();
  ctx.restore();
}

/** Um ponto na curva do braço (Bézier de três pontos). */
function pontoNaCurva(p0, pc, p1, t) {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * pc.x + t * t * p1.x,
    y: u * u * p0.y + 2 * u * t * pc.y + t * t * p1.y,
  };
}

/** A direção e a normal da curva em `t`, já normalizadas. */
function direcaoNaCurva(p0, pc, p1, t) {
  const u = 1 - t;
  const dx = 2 * u * (pc.x - p0.x) + 2 * t * (p1.x - pc.x);
  const dy = 2 * u * (pc.y - p0.y) + 2 * t * (p1.y - pc.y);
  const n = Math.hypot(dx, dy) || 1;
  return { nx: dx / n, ny: dy / n };
}

/**
 * O contorno de um membro: a curva engrossada com largura variável.
 *
 * Percorre a curva, e em cada passo anda meia largura para cada lado da normal
 * — uma borda de ida e outra de volta. É assim que se desenha um braço que é
 * grosso no cotovelo e fino no punho sem desenhar cada pedaço à mão.
 */
function contornoDoMembro(ctx, p0, pc, p1, w0, wm, w1, passos = 16) {
  const umLado = [];
  const outro = [];
  for (let i = 0; i <= passos; i++) {
    const t = i / passos;
    const p = pontoNaCurva(p0, pc, p1, t);
    const d = direcaoNaCurva(p0, pc, p1, t);
    const w = (t < 0.5 ? misturar(w0, wm, t * 2) : misturar(wm, w1, (t - 0.5) * 2)) / 2;
    umLado.push([p.x - d.ny * w, p.y + d.nx * w]);
    outro.push([p.x + d.ny * w, p.y - d.nx * w]);
  }
  ctx.moveTo(umLado[0][0], umLado[0][1]);
  for (const p of umLado) ctx.lineTo(p[0], p[1]);
  for (let i = outro.length - 1; i >= 0; i--) ctx.lineTo(outro[i][0], outro[i][1]);
  ctx.closePath();
}

/**
 * Uma mão fechada no aro.
 *
 * Como a mão agarra um volante de verdade: o dorso por cima do aro, os quatro
 * dedos dobrando para FORA e sumindo atrás dele, e o polegar deitado por
 * DENTRO, apontando para o centro do volante. Quem põe os dedos por dentro e o
 * polegar por fora desenha uma mão que não fecha em nada.
 *
 * Desenhada deitada na tangente da ELIPSE, não na do círculo: girada assim, o
 * +y local aponta sempre para o centro do aro, em qualquer ponto da volta — é o
 * que deixa a mesma mão servir em cima, embaixo e de cabeça para baixo.
 */
function desenharMao(ctx, mao, R, lado, grossuraDoAro) {
  // A mão é medida pelo ARO, não pelo volante: ela tem que ser larga o bastante
  // para cobrir a grossura do aro, senão parece pousada ao lado dele. Num aro
  // fino manda a proporção da mão; num aro gordo, manda o aro.
  const w = Math.max(R * 0.118, grossuraDoAro * 0.82);   // meia largura, atravessando o aro
  const c = w * 1.26;                                     // metade do dorso, ao longo do aro
  const paraOTopo = -lado;   // para que lado do aro o polegar aponta

  ctx.save();
  ctx.translate(mao.x, mao.y);
  ctx.rotate(mao.tangente);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // A sombra da mão no aro.
  ctx.globalAlpha = 0.32;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(0, w * 0.2, c * 1.12, w * 1.15, 0, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Os dedos. Numa mão FECHADA num aro eles não aparecem soltos como quatro
  // salsichas: encostam uns nos outros e o que se vê é um bloco com três
  // sulcos e os nós arredondados por cima da borda do aro. Então é assim que
  // são desenhados — um bloco só, e os sulcos por cima.
  const comprimentos = [0.62, 0.74, 0.70, 0.56];
  const xDoDedo = (i) => -c * 0.66 + (i * c * 1.32) / 3;
  const fundo = ctx.createLinearGradient(0, w * 0.2, 0, -w * 0.8);
  fundo.addColorStop(0, PELE);
  fundo.addColorStop(0.6, PELE_SOMBRA);
  fundo.addColorStop(1, PELE_VINCO);
  ctx.fillStyle = fundo;
  ctx.beginPath();
  ctx.moveTo(xDoDedo(0) - c * 0.24, w * 0.3);
  for (let i = 0; i < 4; i++) {
    const x = xDoDedo(i) + paraOTopo * c * 0.06;
    const fora = -w * comprimentos[i];
    // A ponta de cada dedo é uma meia-lua; entre uma e outra, o sulco.
    ctx.lineTo(x - c * 0.21, fora * 0.72);
    ctx.quadraticCurveTo(x, fora * 1.12, x + c * 0.21, fora * 0.72);
    if (i < 3) {
      const meio = (x + xDoDedo(i + 1) + paraOTopo * c * 0.06) / 2;
      ctx.quadraticCurveTo(meio, fora * 0.42, meio + c * 0.02, fora * 0.5);
    }
  }
  ctx.lineTo(xDoDedo(3) + c * 0.3, w * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,48,30,0.45)';
  ctx.lineWidth = Math.max(0.8, c * 0.045);
  ctx.stroke();

  // Os sulcos entre os dedos e o brilho no alto de cada nó.
  for (let i = 0; i < 4; i++) {
    const x = xDoDedo(i) + paraOTopo * c * 0.06;
    const fora = -w * comprimentos[i];
    if (i < 3) {
      const meio = (x + xDoDedo(i + 1) + paraOTopo * c * 0.06) / 2;
      ctx.strokeStyle = 'rgba(110,66,40,0.45)';
      ctx.lineWidth = Math.max(0.7, c * 0.05);
      ctx.beginPath();
      ctx.moveTo(meio, fora * 0.5);
      ctx.lineTo(meio - paraOTopo * c * 0.04, w * 0.18);
      ctx.stroke();
    }
    ctx.fillStyle = PELE_LUZ;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.ellipse(x, fora * 0.76, c * 0.15, w * 0.12, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // O dorso da mão, por cima da raiz dos dedos: mais largo nos nós e afinando
  // para o pulso.
  const g = ctx.createLinearGradient(0, -w * 0.8, 0, w * 1.1);
  g.addColorStop(0, PELE_LUZ);
  g.addColorStop(0.45, PELE);
  g.addColorStop(1, PELE_SOMBRA);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-c * 0.92, -w * 0.45);
  ctx.quadraticCurveTo(0, -w * 0.72, c * 0.92, -w * 0.45);
  ctx.quadraticCurveTo(c * 1.1, 0, c * 0.78, w * 0.78);
  ctx.quadraticCurveTo(0, w * 1.02, -c * 0.78, w * 0.78);
  ctx.quadraticCurveTo(-c * 1.1, 0, -c * 0.92, -w * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,48,30,0.42)';
  ctx.lineWidth = Math.max(0.8, c * 0.04);
  ctx.stroke();

  // Os tendões: três riscos finos no dorso, na direção dos dedos.
  ctx.strokeStyle = 'rgba(149,96,60,0.35)';
  ctx.lineWidth = Math.max(0.6, c * 0.035);
  for (let i = 0; i < 3; i++) {
    const x = -c * 0.44 + (i * c * 0.88) / 2;
    ctx.beginPath();
    ctx.moveTo(x, w * 0.55);
    ctx.lineTo(x + paraOTopo * c * 0.05, -w * 0.3);
    ctx.stroke();
  }

  // O polegar, deitado por dentro do aro, apontando para o alto do volante.
  ctx.fillStyle = PELE;
  ctx.beginPath();
  contornoDoMembro(ctx,
    { x: -paraOTopo * c * 0.5, y: w * 0.45 },
    { x: paraOTopo * c * 0.35, y: w * 0.82 },
    { x: paraOTopo * c * 1.15, y: w * 0.72 },
    c * 0.42, c * 0.38, c * 0.3, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,48,30,0.45)';
  ctx.lineWidth = Math.max(0.8, c * 0.04);
  ctx.stroke();
  // A unha do polegar, só um toque claro na ponta.
  ctx.fillStyle = PELE_LUZ;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.ellipse(paraOTopo * c * 0.95, w * 0.7, c * 0.14, w * 0.1, 0, 0, TAU);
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
