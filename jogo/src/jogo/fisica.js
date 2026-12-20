// A FÍSICA DO CARRO — quatro rodas, um motor, uma embreagem.
//
// A versão antiga era um modelo de bicicleta: os dois pneus da frente viravam
// um só, os dois de trás também, e a força do motor virava força no chão por
// uma regra de três. Dava para dirigir, mas não dava para SENTIR: o carro não
// patinava uma roda só, não travava a de dentro na freada, não perdia o pico
// de aderência e, principalmente, a aderência era um teto em vez de uma curva.
//
// Esta aqui simula o que existe de verdade:
//
//   motor → embreagem → caixa → diferencial → roda → pneu → chão
//
// Cada peça tem o seu estado. O motor tem rotação própria e inércia de
// volante; a embreagem patina (é ela que deixa você sair do lugar em primeira
// e é ela que te castiga se você sair em quinta); cada uma das quatro rodas
// tem velocidade angular própria, e é por isso que uma pode patinar e a outra
// não, e é por isso que travar o freio tira a direção.
//
// O pneu está em pneu.js, com as referências. O que importa aqui:
// longitudinal e lateral saem do mesmo estoque de atrito, então acelerar no
// meio da curva CUSTA curva, e frear no limite custa tudo.
//
// ---------------------------------------------------------------------------
// AS CONVENÇÕES, que é onde se erra o sinal e se dirige invertido
// ---------------------------------------------------------------------------
//
// Referencial do corpo: x para FRENTE, y para a ESQUERDA, z para CIMA.
// Com isso `giro` positivo vira à esquerda — o mesmo sentido em que `angulo`
// cresce, porque no mundo `frente(a) = (-sen a, -cos a)` e a derivada disso em
// relação a `a` aponta para `esquerda(a) = (-cos a, sen a)`.
//
// Portanto, e isto vale para o arquivo inteiro:
//   `giro` > 0        → virando à esquerda
//   `vy` > 0          → escorregando para a ESQUERDA
//   `esterco` > 0     → rodas apontadas para a ESQUERDA
//                       (é o que faz a roda desenhada em `angulo + esterco`)
//   `comandos.volante` > 0 → motorista virando para a DIREITA
//
// Daí o menos em `-comandos.volante`, que não é um ajuste: é a tradução entre
// o que o dedo faz na tela e o que o eixo do carro faz. O jogo já passou
// semanas dirigindo invertido por causa dele.
//
// E daí também a ida para o mundo: `vx` anda ao longo de `frente(a)` e `vy` ao
// longo de `esquerda(a)`. A versão antiga mandava o `vy` para `direita(a)` —
// as contas de guinada diziam esquerda e a de posição dizia direita, então o
// carro derrapava para o lado errado no mundo. Está consertado, e `paraMundo`
// / `paraCorpo` existem para que não haja um segundo lugar onde errar isso.

import { limitar, misturar, sinal, TAU } from '../nucleo/matematica.js';
import { forcaDoPneu, picoDoPneu, coeficienteDeCarga, rastroPneumatico } from './pneu.js';

const GRAVIDADE = 9.81;
const DENSIDADE_AR = 1.225;
const VELOCIDADE_PARADO = 0.06;   // m/s — abaixo disso consideramos parado

/**
 * Passo máximo da integração, em segundos.
 *
 * A roda é a parte mais "dura" do sistema: ela é leve e o pneu reage forte,
 * então ela precisa de passo curto. 1/240 s com o amortecimento implícito de
 * `girarRoda` segura tudo, inclusive largada em primeira na chuva. O quadro
 * chega em 1/120 ou 1/60 e é fatiado aqui dentro — o resto do jogo não precisa
 * saber.
 */
export const PASSO_MAXIMO = 1 / 240;

/** Comprimento de relaxação do pneu, em metros. */
const RELAXACAO = 0.5;

/**
 * Giro do aro do centro até cada batente: 360°.
 *
 * Duas voltas de batente a batente é o que um carro de rua tem, e é o que o
 * motorista desenhado na cabine gira. Era isto que faltava: o volante antigo
 * balançava uns 50° e pronto.
 */
// Quanto o ARO gira de centro ao batente: uma volta e um quarto, 450°.
//
// É a medida de um carro de rua de verdade (2,5 voltas de batente a batente), e
// resolve um problema que 360° criava: no batente o aro ficava EXATAMENTE onde
// começou, e um volante que parece reto com as rodas todas viradas é volante
// que a pessoa acha quebrado. Em 450° o batente mostra o aro a 90° — torto, sem
// chance de dúvida. Mudar isto não mexe na direção: o esterço é a FRAÇÃO do
// batente, e a velocidade do aro escala junto, então o tempo até o batente e o
// ângulo das rodas continuam os mesmos. É só o desenho que gira mais.
export const ARO_TOTAL = Math.PI * 2.5;

const FE = 0, FD = 1, TE = 2, TD = 3;       // frente/trás, esquerda/direita

/** Converte m/s para km/h, que é o que o painel mostra. */
export function paraKmh(metrosPorSegundo) {
  return metrosPorSegundo * 3.6;
}

function rpmParaRad(rpm) { return (rpm * TAU) / 60; }
function radParaRpm(rad) { return (rad * 60) / TAU; }

/** Bitola (distância entre as rodas do mesmo eixo), em metros. */
function bitolaDe(ficha) {
  return ficha.bitola || ficha.largura * 0.84;
}

/** Inércia de uma roda com pneu e disco, em kg·m². */
function inerciaDaRoda(ficha) {
  return ficha.inerciaRoda || 0.9 + ficha.raioRoda * 2.6;
}

/** Inércia do volante do motor, em kg·m². */
function inerciaDoMotor(ficha) {
  return ficha.inerciaMotor || 0.12 + ficha.torqueMaximo / 1200;
}

/**
 * A perna esquerda do motorista, em fórmula.
 *
 * Quanto a embreagem pode fechar sem puxar o motor para baixo da rotação que
 * ele quer segurar: 0 quando o motor já está morrendo, 1 quando tem giro de
 * sobra. É isto que faz patinar a embreagem na largada e no rastejo serem a
 * mesma coisa com alvos diferentes, em vez de dois truques separados.
 */
function pernaEsquerda(omegaMotor, alvo) {
  return limitar((omegaMotor - alvo * 0.62) / (alvo * 0.42), 0, 1);
}

/**
 * Velocidade do mundo a partir da velocidade no corpo.
 * `vx` segue `frente(a) = (-sen a, -cos a)`, `vy` segue `esquerda(a) = (-cos a, sen a)`.
 */
export function paraMundo(angulo, vx, vy) {
  const sen = Math.sin(angulo), cos = Math.cos(angulo);
  return { x: -sen * vx - cos * vy, z: -cos * vx + sen * vy };
}

/** O caminho de volta. */
export function paraCorpo(angulo, mundoX, mundoZ) {
  const sen = Math.sin(angulo), cos = Math.cos(angulo);
  return { vx: -sen * mundoX - cos * mundoZ, vy: -cos * mundoX + sen * mundoZ };
}

/**
 * Cria o estado de um carro. `ficha` vem do catálogo (carros.js) e descreve o
 * hardware: massa, entre-eixos, motor, aderência.
 */
export function criarCarro(ficha, posicao = { x: 0, z: 0 }, angulo = 0) {
  const marchaLenta = rpmParaRad(ficha.marchaLenta);
  const carro = {
    ficha,
    x: posicao.x,
    z: posicao.z,
    angulo,                 // guinada, em radianos (crescendo = virando à esquerda)
    vx: 0,                  // velocidade para frente, no referencial do carro
    vy: 0,                  // velocidade lateral (positiva = escorregando para a ESQUERDA)
    giro: 0,                // velocidade angular, rad/s (positiva = à esquerda)
    esterco: 0,             // ângulo médio das rodas dianteiras (positivo = à esquerda)
    estercoEsquerda: 0,     // com Ackermann: a de dentro vira mais
    estercoDireita: 0,
    aroVolante: 0,          // ângulo do ARO na mão do motorista, radianos (+ = horário)
    torqueVolante: 0,       // -1..1 — o que a mão sente voltando do pneu
    marcha: 1,
    rotacao: ficha.marchaLenta,       // rpm, suavizado para o ponteiro
    rotacaoReal: ficha.marchaLenta,   // rpm de verdade, do eixo do motor
    rotacaoDoEixo: 0,                 // rpm que a marcha engatada PEDE do motor
    omegaMotor: marchaLenta,          // rad/s
    embreagem: 0,           // 0 = pisada/aberta, 1 = colada
    patinandoEmbreagem: 0,  // 0..1 — quanto ela está deslizando agora
    afogando: 0,            // 0..1 — marcha alta demais para a velocidade
    cortando: false,        // bateu no limitador: precisa subir a marcha
    noCorte: false,         // estado interno do limitador (com histerese)
    corteLatente: 0,        // segundos de aviso ainda acesos depois do corte
    trocouMarcha: 0,        // segundos de embreagem pisada ainda por correr
    sentido: 1,             // 1 = drive, -1 = ré
    combustivel: ficha.tanque,
    dano: 0,                // 0..1
    derrapando: 0,          // 0..1, quanto os pneus estão escorregando agora
    travandoFreio: 0,       // 1 quando alguma roda travou (ou o ABS está pulsando)
    aceleracaoLateral: 0,   // em g — a carga frágil se importa com isso
    aceleracaoFrontal: 0,
    forcaImpacto: 0,        // pico do último toque, zerado por quem consome
    toqueRecente: 0,        // carência entre batidas: um toque dura vários quadros
    distancia: 0,           // metros rodados
    combustivelGasto: 0,
    noChao: true,
    inclinacao: 0,          // mergulho do capô (visual)
    rolagem: 0,             // inclinação lateral (visual)

    // Gesto do motorista: a mão que sai do volante e vai na alavanca.
    gestoTipo: 'nenhum',    // 'marcha' | 're' | 'alavanca' | 'nenhum'
    gestoTempo: 0,          // segundos que faltam
    gestoDuracao: 0,
    gestoDirecao: 0,        // +1 empurra para frente, -1 puxa para trás
    gestoForca: 0,          // 0..1 — quão pronunciado é o gesto
    gestoFase: 0,           // 0..1 — onde está dentro do gesto
    maoNaMarcha: 0,         // 0..1 — quanto a mão direita está fora do aro

    rodas: [],
    rodasSincronizadas: false,
  };
  for (let i = 0; i < 4; i++) {
    carro.rodas.push({
      omega: 0,           // rad/s (positiva = rodando para frente)
      carga: 0,           // N
      vc: 0,              // velocidade lateral do contato, já relaxada (m/s)
      escorrega: 0,       // módulo do escorregamento normalizado
      uso: 0,             // escorrega / escorregaDoPico
      fl: 0, fc: 0,       // força no referencial do pneu (N)
      travada: false,
      patinando: false,
    });
  }
  return carro;
}

/**
 * Põe as rodas girando de acordo com a velocidade do carro.
 *
 * Quem larga um carro no mundo com velocidade já na mão — um respawn, um teste,
 * uma missão que começa a 60 — precisa disto, senão a primeira fração de
 * segundo é um escorregão de pneu travado contra o asfalto.
 */
export function sincronizarRodas(carro) {
  const omega = carro.vx / carro.ficha.raioRoda;
  for (const roda of carro.rodas) { roda.omega = omega; roda.vc = 0; }
  const relacao = relacaoAtual(carro);
  const idle = rpmParaRad(carro.ficha.marchaLenta);
  carro.omegaMotor = Math.max(idle, Math.abs(omega * relacao));
  carro.rodasSincronizadas = true;
}

function relacaoAtual(carro) {
  const f = carro.ficha;
  const caixa = carro.sentido < 0
    ? -(f.relacaoRe || f.relacoes[0] * 1.15)
    : f.relacoes[limitar(carro.marcha, 1, f.relacoes.length) - 1];
  return caixa * f.diferencial;
}

function rodasMotrizes(ficha) {
  if (ficha.tracao === 'dianteira') return [FE, FD];
  if (ficha.tracao === 'integral') return [FE, FD, TE, TD];
  return [TE, TD];
}

/**
 * Um quadro de simulação.
 *
 * `comandos` = { acelerador 0..1, freio 0..1, volante -1..1, mao (bool),
 *                sentido 1|-1, neutro (bool), cambio 'manual'|'auto' }
 * `pista` = { atrito 1.0 normal, menor em chuva/areia }
 *
 * O quadro inteiro é fatiado em passos de no máximo `PASSO_MAXIMO`. As
 * decisões que são ATOS — trocar de marcha, mexer na alavanca — acontecem uma
 * vez por quadro, não uma vez por fatia.
 */
export function passo(carro, comandos, dt, pista = { atrito: 1 }) {
  if (!carro.rodasSincronizadas) sincronizarRodas(carro);

  carro.sentido = comandos.sentido === undefined ? 1 : comandos.sentido;
  if (carro.toqueRecente > 0) carro.toqueRecente = Math.max(0, carro.toqueRecente - dt);
  if (carro.trocouMarcha > 0) carro.trocouMarcha = Math.max(0, carro.trocouMarcha - dt);
  if (carro.corteLatente > 0) carro.corteLatente = Math.max(0, carro.corteLatente - dt);
  atualizarAro(carro, comandos, dt);
  atualizarGesto(carro, dt);

  const fatias = Math.max(1, Math.ceil(dt / PASSO_MAXIMO - 1e-9));
  const h = dt / fatias;
  for (let i = 0; i < fatias; i++) fatia(carro, comandos, h, pista);

  decidirMarcha(carro, comandos);

  // O ponteiro do conta-giros não acompanha solavanco de motor: ele é pesado.
  carro.rotacao = misturar(carro.rotacao, carro.rotacaoReal, Math.min(1, dt * 11));

  const acelerador = carro.combustivel > 0 && !comandos.neutro
    ? limitar(comandos.acelerador || 0, 0, 1) : 0;
  gastarCombustivel(carro, acelerador, dt);
  return carro;
}

/**
 * O ARO do volante.
 *
 * Ele é o dono do esterço, não o contrário: a mão gira o aro, o aro gira a
 * caixa de direção, a caixa gira as rodas. Duas voltas de batente a batente
 * (±360°) é o que um carro de rua tem, e é o que a cabine desenha.
 */
function atualizarAro(carro, comandos, dt) {
  const f = carro.ficha;
  const alvo = limitar(comandos.volante || 0, -1, 1) * ARO_TOTAL;
  // Velocidade de mão: deriva da ficha para cada carro continuar diferente.
  const porSegundo = f.velocidadeAro
    || (f.velocidadeVolante * (ARO_TOTAL / Math.max(0.2, f.estercoMaximo)) * 0.42);
  const taxa = porSegundo * dt;
  carro.aroVolante += limitar(alvo - carro.aroVolante, -taxa, taxa);
}

/**
 * O gesto da mão na alavanca.
 *
 * Trocar de marcha não é um número que muda: é a mão direita saindo do aro,
 * indo na alavanca, empurrando para frente ou puxando para trás, e voltando.
 * A física guarda o cronômetro; a cabine desenha o braço.
 */
function atualizarGesto(carro, dt) {
  if (carro.gestoTempo <= 0) {
    carro.gestoTempo = 0;
    carro.gestoTipo = 'nenhum';
    carro.gestoFase = 0;
    carro.maoNaMarcha = Math.max(0, carro.maoNaMarcha - dt * 5);
    return;
  }
  carro.gestoTempo = Math.max(0, carro.gestoTempo - dt);
  const fase = carro.gestoDuracao > 0
    ? limitar(1 - carro.gestoTempo / carro.gestoDuracao, 0, 1) : 1;
  carro.gestoFase = fase;
  // Sobe, segura no meio (é onde a marcha entra), desce.
  carro.maoNaMarcha = Math.sin(Math.PI * Math.pow(fase, 0.78)) * carro.gestoForca;
}

/** Começa um gesto de mão. Quem chama é quem mexeu na marcha. */
export function iniciarGesto(carro, tipo, direcao, forca = 1, duracao = 0.5) {
  carro.gestoTipo = tipo;
  carro.gestoDirecao = direcao;
  carro.gestoForca = limitar(forca, 0, 1);
  carro.gestoDuracao = duracao;
  carro.gestoTempo = duracao;
  carro.gestoFase = 0;
}

/**
 * A fatia de simulação. Tudo o que é contínuo acontece aqui.
 */
function fatia(carro, comandos, dt, pista) {
  const f = carro.ficha;
  const peso = f.massa * GRAVIDADE;
  const bitola = bitolaDe(f);
  const aFrente = f.entreEixos * f.distribuicaoTraseira;        // CG → eixo dianteiro
  const aTras = f.entreEixos * (1 - f.distribuicaoTraseira);    // CG → eixo traseiro

  // -------------------------------------------------------------------
  // 1. DIREÇÃO — do aro para as rodas, com Ackermann
  // -------------------------------------------------------------------
  // O esterço máximo cai com a velocidade. Sem isso, um toque no volante a
  // 80 km/h capota o carro e dirigir vira loteria.
  const velocidade = Math.hypot(carro.vx, carro.vy);
  const reducao = Math.max(0.28, 1 / (1 + velocidade * f.reducaoEsterco));

  // O MENOS AQUI É O ASSUNTO INTEIRO — ver o cabeçalho.
  const fracaoDoAro = limitar(carro.aroVolante / ARO_TOTAL, -1, 1);
  const alvoEsterco = -fracaoDoAro * f.estercoMaximo * reducao;
  const taxaRack = f.velocidadeVolante * dt;
  carro.esterco += limitar(alvoEsterco - carro.esterco, -taxaRack, taxaRack);

  // Ackermann: as duas rodas da frente giram em volta do MESMO centro, então a
  // de dentro vira mais que a de fora. É o que tira o arrasto da baliza.
  const raioInverso = limitar(
    Math.tan(carro.esterco) / f.entreEixos, -1.4 / bitola, 1.4 / bitola,
  );
  const meiaBitola = bitola / 2;
  const estercoEsq = Math.atan((f.entreEixos * raioInverso) / (1 - raioInverso * meiaBitola));
  const estercoDir = Math.atan((f.entreEixos * raioInverso) / (1 + raioInverso * meiaBitola));
  carro.estercoEsquerda = estercoEsq;
  carro.estercoDireita = estercoDir;

  // -------------------------------------------------------------------
  // 2. CARGA EM CADA PNEU — transferência de peso nos dois eixos
  // -------------------------------------------------------------------
  // Acelerar joga peso para trás, frear joga para frente, virar joga para
  // fora. Usa a aceleração da fatia ANTERIOR: é uma defasagem de 1/240 s,
  // invisível, e evita resolver um sistema implícito inteiro.
  const h = f.alturaCentroMassa;
  const transfLong = (f.massa * carro.aceleracaoFrontal * GRAVIDADE * h) / f.entreEixos;
  const transfLat = (f.massa * carro.aceleracaoLateral * GRAVIDADE * h) / bitola;
  const rolagemFrente = f.rolagemFrente === undefined ? 0.55 : f.rolagemFrente;

  const frenteTotal = Math.max(peso * 0.05, peso * (1 - f.distribuicaoTraseira) - transfLong);
  const trasTotal = Math.max(peso * 0.05, peso * f.distribuicaoTraseira + transfLong);
  // `vy`/`aceleracaoLateral` positivos apontam para a ESQUERDA: acelerar para a
  // esquerda é virar à esquerda, e virar à esquerda joga peso para a DIREITA.
  const latFrente = transfLat * rolagemFrente;
  const latTras = transfLat * (1 - rolagemFrente);

  const cargas = [
    Math.max(0, frenteTotal / 2 - latFrente),
    Math.max(0, frenteTotal / 2 + latFrente),
    Math.max(0, trasTotal / 2 - latTras),
    Math.max(0, trasTotal / 2 + latTras),
  ];

  const atrito = pista.atrito * f.aderencia;
  const cargaNominal = peso / 4;
  const picoFrente = picoDoPneu(f.rigidezFrente);
  const picoTras = picoDoPneu(f.rigidezTras);

  // -------------------------------------------------------------------
  // 3. MOTOR
  // -------------------------------------------------------------------
  const idle = rpmParaRad(f.marchaLenta);
  const rotacaoMaxRad = rpmParaRad(f.rotacaoMaxima);
  const motrizes = rodasMotrizes(f);
  const relacao = relacaoAtual(carro);

  let somaOmega = 0;
  for (const i of motrizes) somaOmega += carro.rodas[i].omega;
  const omegaRoda = somaOmega / motrizes.length;
  const omegaEixo = omegaRoda * relacao;     // lado do motor, rad/s
  carro.rotacaoDoEixo = Math.abs(radParaRpm(omegaEixo));

  // Elétrico não tem marcha lenta nem embreagem: o motor é parafusado no eixo.
  // Quem tem marcha lenta tem embreagem; quem não tem, é eixo direto.
  const direto = idle <= 0;
  const semCombustivel = carro.combustivel <= 0;
  const neutro = !!comandos.neutro;
  let pedal = (semCombustivel || neutro) ? 0 : limitar(comandos.acelerador || 0, 0, 1);

  // Durante a troca o motorista ALIVIA o pé. Quem não alivia, com a embreagem
  // aberta e a borboleta escancarada, manda o motor direto para o limitador —
  // e com o automático decidindo pela rotação do motor, esse estouro pedia
  // outra troca, que abria a embreagem de novo: o carro subia da primeira para
  // a quarta num segundo.
  if (carro.trocouMarcha > 0) pedal *= 0.15;

  // Controle de tração, quando o carro tem: olha o escorregamento da fatia
  // passada e tira o pé por você.
  if (f.controleTracao && pedal > 0) {
    let pior = 0;
    for (const i of motrizes) pior = Math.max(pior, carro.rodas[i].uso);
    pedal *= 1 - limitar((pior - 1.15) / 0.8, 0, 0.9);
  }

  // Marcha lenta: um motor de verdade tem quem segure a rotação no semáforo.
  const governador = (semCombustivel || direto) ? 0
    : limitar((idle * 1.04 - carro.omegaMotor) / (idle * 0.45), 0, 0.38);
  const abertura = Math.max(pedal, governador);

  // Limitador PROGRESSIVO. Um corte seco liga e desliga dezenas de vezes por
  // segundo e o motor fica quicando 200 giros para cima e para baixo; um corte
  // que entra aos poucos nos últimos 1,5% da faixa prende a rotação colada no
  // limite, que é o que um limitador de verdade faz e o que se ouve.
  const excesso = limitar(
    (carro.omegaMotor - rotacaoMaxRad * 0.985) / (rotacaoMaxRad * 0.02), 0, 1,
  );
  carro.noCorte = excesso > 0.25;
  // E uma latência, para o aviso na tela não piscar junto com a injeção.
  if (carro.noCorte) carro.corteLatente = 0.55;

  // A borboleta não é linear: a 20% de pedal um motor entrega bem mais que 20%
  // do torque, porque a restrição de ar cai rápido. O expoente é o que faz
  // manobrar com o pé de leve ser possível em vez de ser tudo ou nada.
  let torqueMotor = semCombustivel ? 0
    : curvaDeTorque(radParaRpm(carro.omegaMotor), f) * f.torqueMaximo
      * Math.pow(abertura, 0.8);
  torqueMotor *= 1 - 0.97 * excesso;

  // Arrasto interno: bombeamento, atrito, acessórios — e, no elétrico, a
  // regeneração. É daqui que sai o freio-motor: não existe mais uma força de
  // freio-motor inventada direto no corpo do carro. `freioMotor` da ficha
  // continua valendo, agora como o caráter de cada motor (2,4 é o normal).
  const arrastoMotor = f.torqueMaximo
    * (0.045 + 0.19 * limitar(carro.omegaMotor / rotacaoMaxRad, 0, 1.2))
    * (1 - 0.72 * abertura)
    * (f.freioMotor ? f.freioMotor / 2.4 : 1);
  const torqueLiquido = torqueMotor - arrastoMotor;

  // -------------------------------------------------------------------
  // 4. EMBREAGEM
  // -------------------------------------------------------------------
  // Aberta no neutro e durante a troca. Colada quando o eixo já gira rápido o
  // bastante. E PATINANDO no meio — que é a perna esquerda do motorista, e é
  // o que faz sair do lugar em primeira ser possível e sair em quinta doer.
  const semMarcha = f.relacoes.length === 0;
  let engate;
  if (neutro || carro.trocouMarcha > 0 || semMarcha) {
    engate = 0;
  } else if (direto) {
    engate = 1;
  } else {
    const pelaVelocidade = limitar(
      (Math.abs(omegaEixo) - idle * 0.55) / (idle * 0.85), 0, 1,
    );
    // Na largada quem decide é o pé direito. Pé no fundo, o motorista segura o
    // motor ALTO e deixa a embreagem patinar — é por isso que arrancar com o
    // pé no fundo funciona. A versão de antes mirava a marcha lenta, e aí a
    // embreagem puxava o motor para baixo e o carro largava afogado: com
    // aderência boa ele ficava mais lento do que com aderência ruim, que é o
    // mundo ao contrário.
    let naLargada = 0;
    if (Math.abs(omegaEixo) < idle * 1.5) {
      const alvo = idle * (1 + 1.9 * pedal);
      naLargada = pedal * 0.85 * pernaEsquerda(carro.omegaMotor, alvo);
    }
    // RASTEJO. A embreagem encostada no ponto de atrito, com o pé fora do
    // freio, faz o carro andar sozinho a passo de fila — e a marcha lenta tem
    // torque de sobra para isso, é só o governador abrir a borboleta. Todo
    // carro de câmbio faz isso no trânsito, todo automático faz pelo conversor,
    // e é o que torna baliza e autoescola possíveis: manobra se faz com o pé
    // fora do acelerador. Sem este termo o carro só andava com o pé no fundo.
    let rastejoDaEmbreagem = 0;
    if (Math.abs(omegaEixo) < idle * 1.5 && (comandos.freio || 0) < 0.25) {
      rastejoDaEmbreagem = (f.rastejo === undefined ? 0.14 : f.rastejo)
        * pernaEsquerda(carro.omegaMotor, idle);
    }
    engate = Math.max(pelaVelocidade, naLargada, rastejoDaEmbreagem);
    // Parado com o freio pisado: ninguém segura o carro na embreagem.
    if (Math.abs(carro.vx) < 0.7 && (comandos.freio || 0) > 0.35 && pedal < 0.05) engate = 0;
  }
  carro.embreagem = engate;

  let torquePorRodaMotriz = 0;
  let inerciaExtraMotriz = 0;

  if (direto) {
    // Eixo rígido. O que o motor faz chega inteiro na roda, e a inércia do
    // rotor é sentida pela roda multiplicada pelo QUADRADO da relação — é ela
    // que faz um elétrico pesado não sair girando pneu à toa.
    carro.patinandoEmbreagem = 0;
    const passa = neutro ? 0 : torqueLiquido;
    torquePorRodaMotriz = (passa * relacao * f.rendimento) / motrizes.length;
    if (!neutro) {
      inerciaExtraMotriz = (inerciaDoMotor(f) * relacao * relacao) / motrizes.length;
    }
    carro.omegaMotor = Math.abs(omegaRoda * relacao);
    carro.rotacaoReal = radParaRpm(carro.omegaMotor);
  } else {
    const capacidade = f.capacidadeEmbreagem || f.torqueMaximo * 1.5;
    const diferencaDeGiro = carro.omegaMotor - omegaEixo;
    const torqueEmbreagem = engate * capacidade * Math.tanh(diferencaDeGiro / 14);
    carro.patinandoEmbreagem = engate > 0
      ? limitar(Math.abs(diferencaDeGiro) / Math.max(1, idle * 0.8), 0, 1) * engate : 0;

    carro.omegaMotor += ((torqueLiquido - torqueEmbreagem) / inerciaDoMotor(f)) * dt;
    carro.omegaMotor = Math.max(carro.omegaMotor, semCombustivel ? 0 : idle * 0.2);
    carro.rotacaoReal = radParaRpm(carro.omegaMotor);

    // O que sai do câmbio e chega ao chão. Diferencial aberto: o mesmo torque
    // dos dois lados. Se uma roda patina, o eixo acelera, a diferença de giro
    // contra o motor cai, e a embreagem passa menos — que é a pouca tração que
    // se sente de verdade quando uma roda está no barro.
    torquePorRodaMotriz = (torqueEmbreagem * relacao * f.rendimento) / motrizes.length;
  }

  // -------------------------------------------------------------------
  // 5. FREIOS
  // -------------------------------------------------------------------
  const pedalFreio = limitar(comandos.freio || 0, 0, 1);
  const torqueFreioTotal = f.forcaFreio * f.raioRoda * pedalFreio;
  const reparticao = f.reparticaoFreio === undefined ? 0.62 : f.reparticaoFreio;
  const freioFrente = (torqueFreioTotal * reparticao) / 2;
  const freioTras = (torqueFreioTotal * (1 - reparticao)) / 2;
  // Freio de mão: trava as traseiras. O rabo sair é consequência, não botão.
  const freioMao = comandos.mao ? (f.forcaFreio * f.raioRoda * 0.9) / 2 : 0;
  const temAbs = f.abs === undefined ? false : !!f.abs;

  // -------------------------------------------------------------------
  // 6. AS QUATRO RODAS
  // -------------------------------------------------------------------
  let somaFx = 0, somaFy = 0, momento = 0, alinhamento = 0;
  let piorUso = 0, algumaTravada = false, algumaPatinando = false;

  for (let i = 0; i < 4; i++) {
    const roda = carro.rodas[i];
    const dianteira = i < 2;
    const esquerda = (i % 2) === 0;
    const a = dianteira ? aFrente : -aTras;
    const b = esquerda ? meiaBitola : -meiaBitola;
    const delta = dianteira ? (esquerda ? estercoEsq : estercoDir) : 0;
    const carga = cargas[i];
    roda.carga = carga;

    // Velocidade do ponto de contato, no corpo: v + ω × r.
    const vpx = carro.vx - carro.giro * b;
    const vpy = carro.vy + carro.giro * a;
    // E no referencial do pneu (que aponta `delta` para a esquerda).
    const cosD = Math.cos(delta), senD = Math.sin(delta);
    const vl = vpx * cosD + vpy * senD;
    const vcBruto = -vpx * senD + vpy * cosD;

    // Comprimento de relaxação: a carcaça precisa torcer antes de a força
    // aparecer. É o que dá peso ao volante e o que impede o pneu de brigar
    // consigo mesmo quando o carro está quase parado.
    const taxaRelax = Math.min(1, ((Math.abs(vl) + 0.8) * dt) / RELAXACAO);
    roda.vc = misturar(roda.vc, vcBruto, taxaRelax);

    const pico = dianteira ? picoFrente : picoTras;
    const r = forcaDoPneu(vl, roda.vc, roda.omega, f.raioRoda, carga, cargaNominal, atrito, pico);
    roda.fl = r.fl;
    roda.fc = r.fc;
    roda.escorrega = r.escorrega;
    roda.uso = r.uso;
    if (r.uso > piorUso) piorUso = r.uso;

    // --- giro da roda ---
    const motriz = motrizes.indexOf(i) >= 0;
    const inercia = inerciaDaRoda(f) * (motriz ? 1.2 : 1)
      + (motriz ? inerciaExtraMotriz : 0);
    const rolamento = f.rolamento * carga * f.raioRoda * Math.tanh(roda.omega * 2);
    const torqueLivre = (motriz ? torquePorRodaMotriz : 0) - r.fl * f.raioRoda - rolamento;

    // Amortecimento implícito. A roda é leve e o pneu é duro: integrada do
    // jeito ingênuo, ela oscila e o carro treme. Tratar a inclinação do pneu
    // de forma implícita custa uma divisão e resolve de vez.
    const referencia = Math.max(Math.abs(roda.omega * f.raioRoda), Math.abs(vl), 1.6);
    const inclinacaoPneu = atrito * coeficienteDeCarga(carga, cargaNominal) * carga
      * (Math.PI / 2) / pico
      * limitar(pico / Math.max(r.escorrega, pico), 0.2, 1);
    const amortece = (inclinacaoPneu * f.raioRoda * f.raioRoda) / referencia;
    let omegaNova = roda.omega
      + ((torqueLivre * dt) / inercia) / (1 + (amortece * dt) / inercia);

    // Freio: no máximo o que faz a roda parar. Mais que isso ela trava — e
    // roda travada não vira, que é a lição inteira do ABS.
    let torqueFreio = dianteira ? freioFrente : (freioTras + freioMao);
    if (temAbs && pedalFreio > 0.02 && !comandos.mao) {
      const cedendo = limitar((r.escorrega - pico * 1.3) / (pico * 0.9), 0, 1);
      torqueFreio *= 1 - 0.9 * cedendo;
      if (cedendo > 0.25) algumaTravada = true;
    }
    const freioMaximo = (Math.abs(omegaNova) * inercia) / dt;
    const freioAplicado = Math.min(torqueFreio, freioMaximo);
    omegaNova -= sinal(omegaNova) * ((freioAplicado * dt) / inercia);
    roda.omega = omegaNova;

    roda.travada = torqueFreio > freioMaximo && Math.abs(vl) > 1;
    roda.patinando = motriz && Math.abs(roda.omega * f.raioRoda) > Math.abs(vl) + 1.2;
    if (roda.travada) algumaTravada = true;
    if (roda.patinando) algumaPatinando = true;

    // --- força no corpo ---
    const fx = r.fl * cosD - r.fc * senD;
    const fy = r.fl * senD + r.fc * cosD;
    somaFx += fx;
    somaFy += fy;
    momento += a * fy - b * fx;

    if (dianteira) {
      // O que volta pela coluna de direção: força lateral vezes o rastro.
      // Quando o pneu larga, o rastro encolhe e o volante fica leve — o aviso
      // na mão que separa dirigir de adivinhar.
      const rastro = rastroPneumatico(r.escorrega, pico, f.pisada || 0.15);
      alinhamento -= r.fc * (rastro + (f.caster || 0.03));
    }
  }

  carro.travandoFreio = algumaTravada ? 1 : 0;
  carro.derrapando = limitar((piorUso - 1.25) / 1.3, 0, 1);
  if (algumaPatinando) carro.derrapando = Math.max(carro.derrapando, 0.6);
  if (comandos.mao && Math.abs(carro.vx) > 0.5) {
    carro.derrapando = Math.max(carro.derrapando, 0.55);
  }
  // Normalizado para a mão: um volante pesado de verdade sente uns 8 N·m.
  carro.torqueVolante = limitar(alinhamento / (f.massa * 0.9), -1, 1);

  // -------------------------------------------------------------------
  // 7. O CORPO
  // -------------------------------------------------------------------
  const arrasto = 0.5 * DENSIDADE_AR * f.coeficienteAr * f.areaFrontal
    * carro.vx * Math.abs(carro.vx);

  const aceleracaoX = (somaFx - arrasto) / f.massa + carro.giro * carro.vy;
  const aceleracaoY = somaFy / f.massa - carro.giro * carro.vx;

  carro.vx += aceleracaoX * dt;
  carro.vy += aceleracaoY * dt;
  carro.giro += (momento / f.inerciaGuinada) * dt;
  carro.giro -= carro.giro * f.amortecimentoGuinada * dt;

  // Em manobra o carro segue a GEOMETRIA do esterço, sem escorregar: é o que a
  // baliza precisa, previsível e obediente. Abaixo de ~3 m/s o modelo de pneu
  // perde sentido (o escorregamento normalizado vira divisão por quase zero) e
  // o certo é deixar a cinemática mandar. O peso cai numa rampa, sem degrau —
  // quando havia degrau, o carro dava um repuxo a cada saída de vaga.
  //
  // E o alvo da velocidade lateral NÃO é zero. Num giro cinemático o centro
  // instantâneo fica na linha do eixo traseiro, então é o EIXO TRASEIRO que
  // tem velocidade lateral zero — o centro de massa, que está à frente dele,
  // caminha de lado `giro × distância`. Isso não é escorregar: é geometria de
  // rotação. Puxando `vy` para zero (que é o que esta conta fazia antes), a
  // roda dianteira ganha um ângulo de deriva que não existe, responde com
  // força lateral cheia, e a componente dessa força ao longo do carro vira um
  // arrasto de esterço enorme. O sintoma era um caminhão de 430 N·m que não
  // conseguia andar a 3 km/h com o volante todo virado.
  const rastejo = limitar((Math.abs(carro.vx) - 0.8) / 2.6, 0, 1);
  if (rastejo < 1) {
    const giroAlvo = carro.vx * raioInverso;
    carro.giro = misturar(carro.giro, giroAlvo, (1 - rastejo) * Math.min(1, dt * 14));
    const lateralAlvo = carro.giro * aTras;
    carro.vy = misturar(carro.vy, lateralAlvo, (1 - rastejo) * Math.min(1, dt * 12));
  }

  // Freio e atrito não empurram o carro para trás depois que ele parou.
  if (pedalFreio > 0.01 && Math.abs(carro.vx) < 0.25) {
    carro.vx = 0;
    carro.vy *= 0.5;
    for (const roda of carro.rodas) roda.omega = 0;
  }
  // E nada de atrito residual sacudindo um carro que está parado de verdade.
  // Mas só quando NADA está empurrando: com a embreagem no ponto de atrito o
  // carro rasteja, e rastejar começa devagar — se este corte não olhasse o
  // torque, ele zerava o rastejo a cada passo e a manobra ficava impossível.
  const semTracao = Math.abs(torquePorRodaMotriz) < 2;
  if (pedal < 0.02 && semTracao && Math.abs(carro.vx) < VELOCIDADE_PARADO) carro.vx = 0;

  carro.angulo += carro.giro * dt;
  if (carro.angulo > Math.PI) carro.angulo -= TAU;
  if (carro.angulo < -Math.PI) carro.angulo += TAU;

  const sen = Math.sin(carro.angulo);
  const cos = Math.cos(carro.angulo);
  // frente = (-sen, -cos); esquerda = (-cos, sen)
  const dx = (-sen * carro.vx - cos * carro.vy) * dt;
  const dz = (-cos * carro.vx + sen * carro.vy) * dt;
  carro.x += dx;
  carro.z += dz;
  carro.distancia += Math.hypot(dx, dz);

  // -------------------------------------------------------------------
  // 8. LEITURAS PARA O RESTO DO JOGO
  // -------------------------------------------------------------------
  carro.aceleracaoFrontal = aceleracaoX / GRAVIDADE;
  carro.aceleracaoLateral = aceleracaoY / GRAVIDADE;

  // Mergulho e rolagem: puramente visuais, mas é o que dá peso à imagem.
  carro.inclinacao = misturar(carro.inclinacao,
    limitar(-carro.aceleracaoFrontal * 0.05, -0.05, 0.05), Math.min(1, dt * 8));
  carro.rolagem = misturar(carro.rolagem,
    limitar(-carro.aceleracaoLateral * 0.06, -0.07, 0.07), Math.min(1, dt * 8));

  // Afogando: marcha alta demais para a velocidade. Com o motor de verdade
  // isso é mensurável — é o quanto o eixo pede abaixo da marcha lenta.
  if (comandos.cambio === 'manual' && f.relacoes.length > 1 && carro.sentido > 0) {
    let afogando = limitar(1 - Math.abs(omegaEixo) / (idle * 1.25), 0, 1);
    if (pedal < 0.05) afogando = 0;
    // A embreagem cobre a saída em primeira e segunda. Da terceira para cima,
    // sair do lugar é o castigo que tem que ser.
    if (carro.marcha <= 2 && Math.abs(carro.vx) < 5) afogando *= 0.12;
    carro.afogando = afogando;
    carro.cortando = carro.noCorte || carro.corteLatente > 0;
  } else {
    carro.afogando = 0;
    carro.cortando = false;
  }
}

/**
 * Quanto um eixo aguenta de força lateral, dada a carga em cima dele.
 *
 * Não é `atrito * carga`. Pneu real perde coeficiente conforme a carga sobe —
 * dois pneus com o dobro do peso em cima não seguram o dobro. Continua
 * exportada porque é a mesma conta que o pneu usa por dentro, e porque é fácil
 * de conferir sozinha.
 */
export function limiteDoEixo(atrito, carga, cargaNominal) {
  return atrito * carga * coeficienteDeCarga(carga, cargaNominal);
}

/**
 * Curva de torque normalizada: fraco embaixo, cheio no meio, caindo no fim.
 *
 * É uma parábola com o pico onde a ficha mandar. A versão antiga caía para 33%
 * do pico no corte, e por isso o carro NUNCA chegava no limitador — ele morria
 * de falta de torque antes. Motor de verdade entrega uns 75% no corte, e é aí
 * que o limitador tem alguma coisa para cortar.
 *
 * Elétrico é outra história: entrega tudo desde parado e só cai lá em cima.
 */
function curvaDeTorque(rotacao, ficha) {
  const t = limitar(
    (rotacao - ficha.marchaLenta) / (ficha.rotacaoMaxima - ficha.marchaLenta), 0, 1,
  );
  if (ficha.curvaPlana) return 1 - 0.42 * t * t;
  const pico = ficha.picoDeTorque === undefined ? 0.55 : ficha.picoDeTorque;
  const abertura = ficha.aberturaDaCurva === undefined ? 1.26 : ficha.aberturaDaCurva;
  const d = t - pico;
  return limitar(1 - abertura * d * d, 0.22, 1);
}

/**
 * O câmbio automático, uma vez por quadro.
 *
 * No manual quem troca é você, e aí a rotação é a do motor de verdade: ela
 * AFUNDA se a marcha for alta demais e ESTOURA se for baixa demais, porque
 * agora o motor é um corpo com inércia e não um número derivado da velocidade.
 */
function decidirMarcha(carro, comandos) {
  const f = carro.ficha;
  if (carro.sentido < 0) { carro.marcha = 1; return; }
  if (comandos.cambio === 'manual' && f.relacoes.length > 1) return;
  if (f.relacoes.length <= 1) { carro.marcha = 1; return; }

  // Durante a troca anterior não se troca de novo, e com a embreagem patinando
  // na largada também não: trocar ali é só perder o impulso. A rotação do
  // motor só vale como critério enquanto ele está LIGADO na roda — com a
  // embreagem aberta ela não diz nada sobre a velocidade do carro.
  if (carro.trocouMarcha > 0 || carro.embreagem < 0.6) return;
  // O critério é a rotação que a MARCHA pede, não a que o motor está marcando.
  // Elas são a mesma coisa com a embreagem colada, mas logo depois de uma troca
  // o motor ainda está em cima enquanto o eixo já caiu — e aí o automático
  // trocava de novo na hora, e de novo, e subia da primeira para a quarta.
  if (carro.rotacaoDoEixo > f.rotacaoTroca && carro.marcha < f.relacoes.length) {
    carro.marcha++;
    carro.trocouMarcha = 0.12 * (1 - (f.trocaMaisRapida || 0));
    iniciarGesto(carro, 'marcha', 1, 0.4, 0.3);
  } else if (carro.rotacaoDoEixo < f.rotacaoReduz && carro.marcha > 1
    && Math.abs(carro.vx) > 0.4) {
    carro.marcha--;
    carro.trocouMarcha = 0.12 * (1 - (f.trocaMaisRapida || 0));
    iniciarGesto(carro, 'marcha', -1, 0.4, 0.3);
  }
}

/**
 * Sobe ou desce uma marcha. Chame UMA vez por quadro, não por fatia de física:
 * trocar de marcha é um ato, não um estado.
 *
 * Devolve o que aconteceu, para o som, o painel e o braço reagirem:
 * 'trocou', 'no-limite' (já está na última ou na primeira) ou 'sem-cambio'.
 */
export function trocarMarcha(carro, direcao) {
  const f = carro.ficha;
  if (f.relacoes.length <= 1) return 'sem-cambio';
  if (carro.sentido < 0) return 'sem-cambio';
  const nova = limitar(carro.marcha + direcao, 1, f.relacoes.length);
  if (nova === carro.marcha) return 'no-limite';
  carro.marcha = nova;
  // Câmbio melhorado corta menos tempo de embreagem pisada.
  carro.trocouMarcha = 0.22 * (1 - (f.trocaMaisRapida || 0));
  // A mão sai do aro, vai na alavanca e empurra. Subir marcha é para frente
  // nas ímpares e para trás nas pares; aqui basta o sentido do movimento.
  iniciarGesto(carro, 'marcha', direcao > 0 ? 1 : -1, 1, 0.5);
  return 'trocou';
}

/**
 * Marca o gesto de mexer na alavanca de P/R/N/D.
 *
 * A ré é diferente de subir uma marcha: é apertar o anel embaixo do manopla (ou
 * o botão, ou levantar o colar) e PUXAR. Quem chama isto é a entrada, quando a
 * pessoa toca na coluna P R N D.
 */
export function gestoDeAlavanca(carro, posicao) {
  const re = posicao === 'R';
  iniciarGesto(carro, re ? 're' : 'alavanca', re ? -1 : 1, re ? 1 : 0.8, re ? 0.62 : 0.45);
}

/**
 * Consumo. Tem uma parte fixa (o motor ligado já bebe) e uma parte que cresce
 * com rotação e acelerador. É o que transforma "chegar" em "chegar direito":
 * dá para vencer a missão dirigindo feito louco e mesmo assim tirar uma
 * estrela só.
 */
function gastarCombustivel(carro, acelerador, dt) {
  if (carro.combustivel <= 0) { carro.combustivel = 0; return; }
  const f = carro.ficha;
  const carga = 0.18 + 0.82 * acelerador;
  const giroRelativo = carro.rotacao / f.rotacaoMaxima;
  const litros = f.consumoBase * (0.25 + carga * (0.4 + giroRelativo * 1.5)) * dt;
  carro.combustivel = Math.max(0, carro.combustivel - litros);
  carro.combustivelGasto += litros;
}

/**
 * Aplica um impacto: perde velocidade, ganha dano, dá um tranco no giro.
 *
 * `velocidadeDeImpacto` é a velocidade CONTRA o obstáculo. Quem chama sabe
 * disso melhor que aqui — de lado, raspando, a velocidade total é alta e o
 * impacto é quase nada. Sem ela, cai na velocidade total, que é o pior palpite
 * possível mas é melhor que nenhum.
 */
export function bater(carro, normalX, normalZ, severidade, velocidadeDeImpacto) {
  const velocidade = velocidadeDeImpacto !== undefined
    ? Math.abs(velocidadeDeImpacto)
    : Math.hypot(carro.vx, carro.vy);
  const impacto = velocidade * severidade;
  carro.forcaImpacto = Math.max(carro.forcaImpacto, impacto);
  carro.dano = limitar(carro.dano + impacto * 0.012, 0, 1);

  const mundo = paraMundo(carro.angulo, carro.vx, carro.vy);
  let mundoX = mundo.x, mundoZ = mundo.z;

  const projecao = mundoX * normalX + mundoZ * normalZ;
  if (projecao < 0) {
    const restituicao = 0.28;
    mundoX -= (1 + restituicao) * projecao * normalX;
    mundoZ -= (1 + restituicao) * projecao * normalZ;
  }
  const perda = 0.62;
  mundoX *= perda;
  mundoZ *= perda;

  const corpo = paraCorpo(carro.angulo, mundoX, mundoZ);
  carro.vx = corpo.vx;
  carro.vy = corpo.vy;
  carro.giro *= 0.55;
  // A batida arrasta os pneus: as rodas vão junto, senão a fatia seguinte vê
  // uma roda girando a 60 num carro parado e devolve uma freada fantasma.
  const omega = carro.vx / carro.ficha.raioRoda;
  for (const roda of carro.rodas) roda.omega = misturar(roda.omega, omega, 0.7);
}

/** Os quatro cantos do carro no mundo — usado por colisão e por sombra. */
export function cantos(carro, folga = 0) {
  const f = carro.ficha;
  const meiaLargura = f.largura / 2 + folga;
  const meioComprimento = f.comprimento / 2 + folga;
  const seno = Math.sin(carro.angulo);
  const cosseno = Math.cos(carro.angulo);
  const frenteX = -seno, frenteZ = -cosseno;
  const direitaX = cosseno, direitaZ = -seno;
  const saida = [];
  for (const [df, dl] of [[1, -1], [1, 1], [-1, 1], [-1, -1]]) {
    saida.push({
      x: carro.x + frenteX * meioComprimento * df + direitaX * meiaLargura * dl,
      z: carro.z + frenteZ * meioComprimento * df + direitaZ * meiaLargura * dl,
    });
  }
  return saida;
}
