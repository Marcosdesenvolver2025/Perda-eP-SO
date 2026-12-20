// O EXAME DA AUTOESCOLA, FEITO NO PAPEL.
//
// Este modo é o único em que a pessoa pode FICAR TRAVADA: se uma etapa não
// aceita o que ela fez, não existe "deixa pra lá, vou para a próxima" — o exame
// para ali. Então a suíte faz o exame inteiro, etapa por etapa, e confere duas
// coisas em cada uma: que ela ACEITA o gesto certo e que ela RECUSA o errado.
//
// O carro é posto nas marcas de propósito, sem dirigir até elas. O que está em
// teste aqui é o examinador — a física já tem a suíte dela.

import test from 'node:test';
import assert from 'node:assert/strict';

import { descritorDeModo, montarModo, andarModo, avaliarModo, alvoDoModo } from '../src/jogo/modos.js';
import { anotar, GRAVIDADES, LIMITE_DE_PONTOS } from '../src/jogo/autoescola.js';
import { criarCarro } from '../src/jogo/fisica.js';
import { criarSorteio } from '../src/nucleo/matematica.js';
import { carroPorId } from '../src/jogo/carros.js';
import { dentroDe } from '../src/jogo/colisao.js';

const SEMENTES = [4211, 9007, 28801];
const PASSO = 1 / 60;

function montarExame(semente, modelo = carroPorId('pao-quente')) {
  const descritor = descritorDeModo('autoescola', semente);
  const missao = montarModo(descritor, modelo);
  const inicio = missao.mundo.inicio;
  const carro = criarCarro(modelo.ficha, { x: inicio.x, z: inicio.z }, inicio.angulo);
  const partida = {
    missao, carro, tempo: 0, piso: 'asfalto', cambioPosicao: 'D',
    comandosDoQuadro: { acelerador: 0, freio: 0, mao: false, volante: 0 },
    exameTocado: false,
    estatisticas: { batidas: 0, forcaMaxima: 0, tempoNoAr: 0 },
    camera: { guinada: inicio.angulo },
  };
  return { partida, missao, modelo };
}

/** Um quadro do exame. Devolve o evento, se houve. */
function quadro(partida, dt = PASSO) {
  partida.tempo += dt;
  const evento = andarModo(partida, dt);
  // O toque e o impacto são de UM quadro: quem lê, consome.
  partida.exameTocado = false;
  partida.carro.forcaImpacto = 0;
  return evento;
}

function quadros(partida, segundos) {
  const eventos = [];
  for (let i = 0; i < Math.round(segundos / PASSO); i++) {
    const e = quadro(partida);
    if (e) eventos.push(e);
    if (partida.missao.falhou || partida.missao.concluida) break;
  }
  return eventos;
}

/** Põe o carro parado em cima de uma marca, apontado como ela. */
function porNaMarca(carro, marca, desvio = 0) {
  carro.x = marca.x;
  carro.z = marca.z;
  carro.angulo = marca.angulo + desvio;
  carro.vx = 0;
  carro.vy = 0;
  carro.guinada = 0;
  carro.derrapando = 0;
  carro.afogando = 0;
  return carro;
}

/** Faz o exame inteiro, do cinto ao P, e devolve os eventos pelo caminho. */
function fazerOExame(partida) {
  const missao = partida.missao;
  const eventos = [];
  const anda = (segundos) => eventos.push(...quadros(partida, segundos));

  // 1. cinto
  partida.exameTocado = true;
  anda(PASSO);
  // 2. partida: já está em D com o freio de mão solto
  anda(PASSO * 2);
  // 3. parada na marca azul
  porNaMarca(partida.carro, missao.marcas[0]);
  anda(1.1);
  // 4. baliza, confirmada no N
  porNaMarca(partida.carro, missao.vagaBaliza);
  partida.cambioPosicao = 'N';
  anda(PASSO * 2);
  partida.cambioPosicao = 'D';
  // 5. percurso: um ponto por quadro
  for (const ponto of missao.percurso) {
    partida.carro.x = ponto.x;
    partida.carro.z = ponto.z;
    anda(PASSO);
  }
  // 6. encostar na marca laranja e pôr em P
  porNaMarca(partida.carro, missao.marcas[1]);
  partida.cambioPosicao = 'P';
  anda(1.1);
  return eventos;
}

// ---------------------------------------------------------------------------
// A PISTA DO EXAME
// ---------------------------------------------------------------------------

test('o exame monta com seis etapas, três marcas de cores diferentes e os cones da baliza', () => {
  for (const semente of SEMENTES) {
    const { missao } = montarExame(semente);
    const onde = `autoescola/${semente}`;
    assert.equal(missao.etapas.length, 6, `${onde}: número de etapas`);
    assert.equal(missao.etapa, 0, `${onde}: não começa na primeira etapa`);
    assert.equal(missao.pontosDeFalta, 0, `${onde}: já começa com falta`);
    assert.equal(missao.cones.length, 4, `${onde}: cones da baliza`);

    const tintas = [missao.marcas[0].tinta, missao.vagaBaliza.tinta, missao.marcas[1].tinta];
    assert.deepEqual(tintas, ['azul', 'verde', 'laranja'], `${onde}: tintas das marcas`);
    // Três retângulos da mesma cor na mesma rua seriam indistinguíveis, e o
    // enunciado de cada etapa chama a marca PELA COR.
    assert.equal(new Set(tintas).size, 3, `${onde}: marcas da mesma cor`);
  }
});

test('a baliza cabe o carro e os cones ficam nos cantos dela', () => {
  for (const modelo of [carroPorId('pao-quente'), carroPorId('boiadeira')]) {
    for (const semente of SEMENTES) {
      const { missao } = montarExame(semente, modelo);
      const onde = `autoescola/${semente}/${modelo.id}`;
      const vaga = missao.vagaBaliza;
      assert.ok(vaga.comprimento > modelo.ficha.comprimento * 1.5,
        `${onde}: baliza curta demais (${vaga.comprimento.toFixed(1)}m)`);
      assert.ok(vaga.largura > modelo.ficha.largura,
        `${onde}: baliza estreita demais`);
      for (const cone of missao.cones) {
        const d = Math.hypot(cone.x - vaga.x, cone.z - vaga.z);
        assert.ok(d < vaga.comprimento, `${onde}: cone longe da baliza`);
      }
    }
  }
});

test('a bússola aponta para a marca da etapa em curso', () => {
  const { partida, missao } = montarExame(4211);
  partida.exameTocado = true;
  quadro(partida);                                   // passa o cinto
  quadros(partida, PASSO * 2);                       // passa a partida
  assert.equal(missao.etapa, 2, 'não chegou na etapa da parada');
  assert.equal(alvoDoModo(missao), missao.marcas[0], 'não aponta para a marca azul');

  porNaMarca(partida.carro, missao.marcas[0]);
  quadros(partida, 1.1);
  assert.equal(missao.etapa, 3, 'não chegou na baliza');
  assert.equal(alvoDoModo(missao), missao.vagaBaliza, 'não aponta para a baliza');
});

// ---------------------------------------------------------------------------
// AS ETAPAS, UMA A UMA
// ---------------------------------------------------------------------------

test('a primeira etapa pede o cinto e só anda com o botão', () => {
  const { partida, missao } = montarExame(9007);
  quadros(partida, 2);
  assert.equal(missao.etapa, 0, 'passou do cinto sozinha');
  assert.equal(missao.botao, 'AFIVELAR O CINTO', 'não pediu o cinto no botão');
  assert.ok(missao.instrucao.startsWith('1/6'), `instrução sem a etapa: ${missao.instrucao}`);

  partida.exameTocado = true;
  quadro(partida);
  assert.equal(missao.etapa, 1, 'o botão não afivelou o cinto');
  assert.ok(missao.cintoPosto, 'não marcou o cinto');
  // Passada a etapa do botão, ele some — senão fica um botão verde no meio da
  // tela o exame inteiro, sem servir para nada.
  assert.equal(missao.botao, null, 'o botão ficou na tela');
});

test('a partida cobra alavanca em D e freio de mão solto', () => {
  const { partida, missao } = montarExame(9007);
  partida.exameTocado = true;
  quadro(partida);

  partida.cambioPosicao = 'P';
  partida.comandosDoQuadro.mao = true;
  quadro(partida);
  assert.equal(missao.etapa, 1, 'deixou sair com o carro travado');
  assert.equal(missao.aviso, 'ponha em D');

  partida.cambioPosicao = 'D';
  quadro(partida);
  assert.equal(missao.etapa, 1, 'deixou sair de freio de mão puxado');
  assert.equal(missao.aviso, 'solte o freio de mão');

  partida.comandosDoQuadro.mao = false;
  quadro(partida);
  assert.equal(missao.etapa, 2, 'não liberou a saída');
});

test('a parada só vale dentro da marca azul e com o carro firme', () => {
  const { partida, missao } = montarExame(28801);
  partida.exameTocado = true;
  quadro(partida);
  quadros(partida, PASSO * 2);
  assert.equal(missao.etapa, 2);

  // Parado no lugar errado: não conta.
  partida.carro.vx = 0;
  quadros(partida, 1.2);
  assert.equal(missao.etapa, 2, 'aceitou parada fora da marca');

  // Dentro da marca, mas andando: também não.
  porNaMarca(partida.carro, missao.marcas[0]);
  partida.carro.vx = 3;
  quadros(partida, 0.5);
  assert.equal(missao.etapa, 2, 'aceitou parada com o carro andando');
  assert.equal(missao.aviso, 'pare o carro aqui');

  // Parado dentro dela: conta, depois de segurar.
  partida.carro.vx = 0;
  quadros(partida, 1.1);
  assert.equal(missao.etapa, 3, 'não aceitou a parada certa');
});

test('passar reto da marca de parada é falta grave', () => {
  const { partida, missao } = montarExame(4211);
  partida.exameTocado = true;
  quadro(partida);
  quadros(partida, PASSO * 2);

  const marca = missao.marcas[0];
  const frente = { x: -Math.sin(marca.angulo), z: -Math.cos(marca.angulo) };
  const longe = 14;
  partida.carro.x = marca.x + frente.x * longe;
  partida.carro.z = marca.z + frente.z * longe;
  partida.carro.angulo = marca.angulo;
  quadro(partida);

  assert.equal(missao.pontosDeFalta, GRAVIDADES.grave.pontos, 'não anotou a falta');
  assert.equal(missao.faltas[0].texto, 'passou da marca de parada');
  // Uma vez só: o carro continua lá adiante nos quadros seguintes.
  quadros(partida, 1);
  assert.equal(missao.faltas.length, 1, 'anotou a mesma falta várias vezes');
});

test('a baliza só é confirmada com o carro encaixado, parado e no N', () => {
  const { partida, missao } = montarExame(9007);
  partida.exameTocado = true;
  quadro(partida);
  quadros(partida, PASSO * 2);
  porNaMarca(partida.carro, missao.marcas[0]);
  quadros(partida, 1.1);
  assert.equal(missao.etapa, 3, 'não chegou na baliza');

  const vaga = missao.vagaBaliza;

  // Fora da vaga, com a alavanca no N: é o atalho que o jogador tentaria.
  partida.carro.x = vaga.x + 9;
  partida.carro.z = vaga.z + 9;
  partida.carro.angulo = vaga.angulo;
  partida.carro.vx = 0;
  partida.cambioPosicao = 'N';
  quadros(partida, 0.6);
  assert.equal(missao.etapa, 3, 'confirmou a baliza fora da vaga');

  // Dentro, mas atravessado: o exame mede o alinhamento, não só a posição.
  porNaMarca(partida.carro, vaga, Math.PI / 3);
  quadros(partida, 0.3);
  assert.equal(missao.etapa, 3, 'confirmou a baliza com o carro atravessado');

  // Encaixado e alinhado, mas andando.
  porNaMarca(partida.carro, vaga);
  assert.ok(dentroDe(partida.carro, vaga), 'o carro não coube na baliza');
  partida.carro.vx = 2;
  quadro(partida);
  assert.equal(missao.aviso, 'encaixou — pare o carro');

  // Parado e encaixado, mas ainda em D: falta o gesto de confirmar.
  partida.carro.vx = 0;
  partida.cambioPosicao = 'D';
  quadro(partida);
  assert.equal(missao.etapa, 3, 'confirmou a baliza sem o N');
  assert.equal(missao.aviso, 'ponha em N para confirmar a baliza');

  partida.cambioPosicao = 'N';
  quadro(partida);
  assert.equal(missao.etapa, 4, 'não aceitou a baliza certa');
  assert.ok(missao.notaDaBaliza > 0.9, `nota baixa numa baliza perfeita: ${missao.notaDaBaliza}`);
});

test('derrubar cone da baliza é falta grave, um ponto por cone', () => {
  const { partida, missao } = montarExame(28801);
  partida.exameTocado = true;
  quadro(partida);

  missao.cones[0].derrubado = true;
  quadro(partida);
  assert.equal(missao.pontosDeFalta, GRAVIDADES.grave.pontos);
  missao.cones[1].derrubado = true;
  quadro(partida);
  assert.equal(missao.pontosDeFalta, GRAVIDADES.grave.pontos * 2, 'o segundo cone saiu de graça');
  assert.equal(missao.faltas.length, 2);
});

test('a última etapa pede a marca laranja e a alavanca em P', () => {
  const { partida, missao } = montarExame(4211);
  fazerOExame(partida);
  assert.ok(missao.concluida, `não terminou: ${missao.motivo}`);
  assert.equal(missao.etapa, missao.etapas.length, 'parou antes do fim');
});

// ---------------------------------------------------------------------------
// O EXAMINADOR
// ---------------------------------------------------------------------------

test('passar do limite de velocidade é falta grave, uma por excesso', () => {
  const { partida, missao } = montarExame(4211);
  partida.exameTocado = true;
  quadro(partida);

  partida.carro.vx = 22;                 // 79 km/h
  quadros(partida, 0.3);
  assert.equal(missao.pontosDeFalta, GRAVIDADES.grave.pontos, 'não anotou o excesso');
  assert.equal(missao.faltas.length, 1, 'anotou o mesmo excesso em cada quadro');

  // Voltando para baixo do limite e estourando de novo, aí sim é outra.
  partida.carro.vx = 5;
  quadros(partida, 0.2);
  partida.carro.vx = 22;
  quadros(partida, 0.2);
  assert.equal(missao.faltas.length, 2, 'o segundo excesso saiu de graça');
});

test('subir na calçada reprova na hora', () => {
  const { partida, missao } = montarExame(9007);
  partida.exameTocado = true;
  quadro(partida);

  partida.piso = 'calcada';
  partida.carro.vx = 4;
  const eventos = quadros(partida, 1.2);

  assert.ok(missao.falhou, 'não reprovou quem subiu na calçada');
  assert.match(missao.motivo, /calçada/);
  assert.equal(eventos[eventos.length - 1].tipo, 'derrota');
  // Eliminatória não espera o fim do exame nem soma com as outras.
  assert.equal(missao.faltas[0].gravidade, 'eliminatoria');
});

test('raspar o meio-fio por um instante não é subir na calçada', () => {
  const { partida, missao } = montarExame(9007);
  partida.exameTocado = true;
  quadro(partida);

  partida.carro.vx = 4;
  partida.piso = 'calcada';
  quadros(partida, 0.3);
  partida.piso = 'asfalto';
  quadros(partida, 0.3);
  assert.equal(missao.pontosDeFalta, 0, 'reprovou por um toque no meio-fio');
  assert.ok(!missao.falhou);
});

test('o motor morto e o freio de mão puxado são faltas menores', () => {
  const { partida, missao } = montarExame(28801);
  partida.exameTocado = true;
  quadro(partida);

  partida.carro.afogando = 0.95;
  quadro(partida);
  assert.equal(missao.pontosDeFalta, GRAVIDADES.media.pontos, 'motor morto não foi média');

  partida.carro.afogando = 0;
  partida.carro.vx = 6;
  partida.comandosDoQuadro.mao = true;
  quadros(partida, 1.4);
  assert.equal(missao.pontosDeFalta, GRAVIDADES.media.pontos + GRAVIDADES.leve.pontos,
    'freio de mão puxado não foi leve');
  assert.ok(!missao.falhou, 'reprovou por falta leve');
});

test('o aviso da última falta aparece e some sozinho', () => {
  const { partida, missao } = montarExame(4211);
  partida.exameTocado = true;
  quadro(partida);

  anotar(missao, 'leve', 'teste');
  assert.ok(missao.ultimaFalta, 'não guardou a última falta');
  assert.equal(missao.ultimaFalta.cor, GRAVIDADES.leve.cor);
  quadros(partida, 1);
  assert.ok(missao.ultimaFalta.restante < 2, 'o aviso não está descontando');
  quadros(partida, 2);
  assert.equal(missao.ultimaFalta, null, 'o aviso ficou na tela para sempre');
});

// ---------------------------------------------------------------------------
// O RESULTADO
// ---------------------------------------------------------------------------

test('exame limpo aprova com três estrelas e prêmio', () => {
  const { partida, missao } = montarExame(4211);
  fazerOExame(partida);
  const resultado = avaliarModo(partida);

  assert.ok(resultado.sucesso, `reprovou um exame limpo: ${resultado.motivo}`);
  assert.equal(resultado.estrelas, 3, 'exame sem falta não deu três estrelas');
  assert.ok(resultado.premio > 0, 'aprovou sem pagar nada');
  assert.equal(missao.pontosDeFalta, 0, `faltas num exame limpo: ${JSON.stringify(missao.faltas)}`);
  // O painel de resultado lista as faltas por gravidade: é o que a pessoa
  // precisa ler para saber no que errou.
  const rotulos = resultado.linhas.map((l) => l.rotulo);
  assert.deepEqual(rotulos.slice(0, 5),
    ['etapas', 'pontos em faltas', 'graves', 'médias', 'leves']);
});

test('uma falta grave ainda passa; duas reprovam', () => {
  for (const [graves, deveriaPassar] of [[1, true], [2, false]]) {
    const { partida, missao } = montarExame(9007);
    partida.exameTocado = true;
    quadro(partida);
    for (let i = 0; i < graves; i++) anotar(missao, 'grave', `grave ${i + 1}`);
    assert.equal(missao.pontosDeFalta, GRAVIDADES.grave.pontos * graves);

    // Volta ao começo do exame e faz tudo: a nota é do exame terminado.
    missao.etapa = 1;
    fazerOExame(partida);
    const resultado = avaliarModo(partida);
    assert.equal(resultado.sucesso, deveriaPassar,
      `${graves} grave(s) deu ${resultado.sucesso ? 'aprovado' : 'reprovado'}`);
    assert.equal(missao.pontosDeFalta <= LIMITE_DE_PONTOS, deveriaPassar);
    if (!deveriaPassar) assert.equal(resultado.estrelas, 0, 'reprovado levou estrela');
  }
});

test('o relógio do exame acaba em reprovação, não em silêncio', () => {
  const { partida, missao } = montarExame(28801);
  partida.exameTocado = true;
  quadro(partida);

  partida.tempo = missao.tempoLimite + 1;
  const evento = quadro(partida, PASSO);
  assert.equal(evento.tipo, 'derrota');
  assert.match(missao.motivo, /tempo/);
  assert.ok(missao.falhou);
});

test('o exame não depende de sorteio para caber: toda semente monta igual', () => {
  const sortear = criarSorteio(777);
  for (let i = 0; i < 12; i++) {
    const semente = Math.floor(sortear() * 1e9);
    const { missao } = montarExame(semente);
    assert.equal(missao.etapas.length, 6, `semente ${semente}: etapas`);
    assert.ok(missao.percurso.length >= 1, `semente ${semente}: percurso vazio`);
    assert.equal(missao.limiteKmh, 40, `semente ${semente}: limite do exame`);
    assert.equal(missao.limiteDePontos, LIMITE_DE_PONTOS, `semente ${semente}: limite de pontos`);
  }
});
