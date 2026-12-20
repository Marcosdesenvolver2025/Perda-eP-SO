// O pneu, sozinho. Estes testes não sabem que existe um carro: eles conferem a
// CURVA — que ela suba, que faça pico, que desça depois, e que longitudinal e
// lateral dividam o mesmo estoque de atrito. É de onde vem tudo o que se sente
// dirigindo, então é aqui que um erro aparece primeiro.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  forcaDoPneu, atritoDoEscorrega, picoDoPneu, coeficienteDeCarga,
  rastroPneumatico, QUEDA_APOS_PICO, PICO_PADRAO, RIGIDEZ_REFERENCIA,
} from '../src/jogo/pneu.js';

const CARGA = 4000;      // N — um pneu de um carro de 1600 kg
const PICO = PICO_PADRAO;

test('a curva de atrito sobe, faz pico e DESCE', () => {
  const pico = atritoDoEscorrega(PICO, 1, PICO);
  assert.ok(Math.abs(pico - 1) < 1e-9, 'no escorregamento de pico tem que valer o pico inteiro');

  // Subindo até o pico.
  let anterior = 0;
  for (let s = 0.005; s < PICO; s += 0.005) {
    const agora = atritoDoEscorrega(s, 1, PICO);
    assert.ok(agora > anterior, `a curva tinha que estar subindo em s=${s.toFixed(3)}`);
    anterior = agora;
  }

  // E caindo depois dele — é a parte que faz o carro escorregar de verdade em
  // vez de bater num teto. Sem a descida, perder o pico não custaria nada.
  anterior = pico;
  for (let s = PICO + 0.01; s < 1.2; s += 0.02) {
    const agora = atritoDoEscorrega(s, 1, PICO);
    assert.ok(agora < anterior, `a curva tinha que estar caindo em s=${s.toFixed(3)}`);
    anterior = agora;
  }
  assert.ok(anterior < QUEDA_APOS_PICO * 1.05,
    'deslizando de vez, o pneu tem que cair para perto do patamar de deslize');
  assert.ok(anterior > QUEDA_APOS_PICO * 0.7, 'mas não pode sumir: borracha deslizando ainda segura');
});

test('escorregamento zero não dá força nenhuma', () => {
  const r = forcaDoPneu(10, 0, 10 / 0.31, 0.31, CARGA, CARGA, 1, PICO);
  assert.ok(Math.abs(r.fl) < 1, 'rodando livre e reto, o pneu não empurra para lado nenhum');
  assert.ok(Math.abs(r.fc) < 1);
});

test('a força é sempre CONTRÁRIA ao escorregamento', () => {
  const raio = 0.31;
  // Roda girando mais rápido que o chão: tração, empurra para FRENTE.
  const tracionando = forcaDoPneu(10, 0, 12 / raio, raio, CARGA, CARGA, 1, PICO);
  assert.ok(tracionando.fl > 0, 'roda girando à frente do carro tem que empurrar para frente');

  // Roda girando mais devagar: freio, puxa para TRÁS.
  const freando = forcaDoPneu(10, 0, 8 / raio, raio, CARGA, CARGA, 1, PICO);
  assert.ok(freando.fl < 0, 'roda girando atrás do carro tem que puxar para trás');

  // Andando de lado para a esquerda: a força vem pela direita.
  const deLado = forcaDoPneu(10, 2, 10 / raio, raio, CARGA, CARGA, 1, PICO);
  assert.ok(deLado.fc < 0, 'escorregando para a esquerda, a força tem que vir para a direita');
});

/**
 * A ELIPSE DE ATRITO, que é a regra que separa física de simulação de física
 * de arcade: o pneu tem UM estoque de atrito e os dois sentidos tiram dele.
 */
test('longitudinal e lateral dividem o mesmo atrito', () => {
  const raio = 0.31;
  const soLateral = forcaDoPneu(20, 2.4, 20 / raio, raio, CARGA, CARGA, 1, PICO);
  // Mesma travessia, agora com o pneu quase travado pelo freio.
  const comFreio = forcaDoPneu(20, 2.4, 6 / raio, raio, CARGA, CARGA, 1, PICO);

  assert.ok(Math.abs(comFreio.fc) < Math.abs(soLateral.fc) * 0.75,
    'freando forte, tem que sobrar bem menos força para virar');

  const totalSo = Math.hypot(soLateral.fl, soLateral.fc);
  const totalCom = Math.hypot(comFreio.fl, comFreio.fc);
  assert.ok(totalCom < CARGA * 1.05 && totalSo < CARGA * 1.05,
    'a força total nunca pode passar do atrito vezes a carga');
});

test('o pneu agarra mais no total e menos por quilo quando carregado', () => {
  assert.ok(Math.abs(coeficienteDeCarga(CARGA, CARGA) - 1) < 1e-9,
    'na carga nominal o coeficiente é 1 por definição');
  assert.ok(coeficienteDeCarga(CARGA * 2, CARGA) < 1, 'carregado, rende menos por quilo');
  assert.ok(coeficienteDeCarga(CARGA * 0.5, CARGA) > 1, 'aliviado, rende mais por quilo');

  const dobro = forcaDoPneu(20, 3, 20 / 0.31, 0.31, CARGA * 2, CARGA, 1, PICO);
  const simples = forcaDoPneu(20, 3, 20 / 0.31, 0.31, CARGA, CARGA, 1, PICO);
  assert.ok(Math.abs(dobro.fc) > Math.abs(simples.fc), 'no total tem que segurar mais');
  assert.ok(Math.abs(dobro.fc) < Math.abs(simples.fc) * 2, 'mas nunca o dobro');
});

test('pneu sem carga nenhuma não dá força nenhuma', () => {
  // Roda no ar: é o que acontece com a de dentro numa curva forte, e ela não
  // pode continuar segurando o carro do nada.
  const r = forcaDoPneu(20, 3, 10, 0.31, 0, CARGA, 1, PICO);
  assert.equal(r.fl, 0);
  assert.equal(r.fc, 0);
});

test('pneu duro faz o pico mais cedo que pneu macio', () => {
  const duro = picoDoPneu(RIGIDEZ_REFERENCIA * 1.6);
  const macio = picoDoPneu(RIGIDEZ_REFERENCIA * 0.6);
  assert.ok(duro < macio, 'pneu duro larga mais cedo');
  assert.ok(Math.abs(picoDoPneu(RIGIDEZ_REFERENCIA) - PICO_PADRAO) < 1e-9,
    'na rigidez de referência o pico é o padrão');
  // E a faixa é apertada: fora dela o carro deixa de se comportar como carro.
  for (const rigidez of [1000, 10000, 300000, 1e9]) {
    const p = picoDoPneu(rigidez);
    assert.ok(p >= 0.08 && p <= 0.22, `pico fora da faixa sã: ${p}`);
  }
});

test('o rastro encolhe quando o pneu larga — é o aviso na mão', () => {
  const grudado = rastroPneumatico(PICO * 0.2, PICO, 0.15);
  const noPico = rastroPneumatico(PICO, PICO, 0.15);
  const deslizando = rastroPneumatico(PICO * 3, PICO, 0.15);
  assert.ok(grudado > noPico, 'com o pneu grudado o volante é pesado');
  assert.ok(noPico > deslizando, 'escorregando, o volante tem que ficar leve');
  assert.ok(deslizando > 0, 'mas o rastro nunca zera: sempre sobra o caster');
});

test('a força nunca vira NaN, nem nos casos de beira', () => {
  const casos = [
    [0, 0, 0], [0, 0, 100], [-30, 5, -90], [0.001, 0.001, 0.001],
    [50, -50, 300], [1e-12, 1e-12, 1e-12], [10, 0, -32],
  ];
  for (const [vl, vc, omega] of casos) {
    const r = forcaDoPneu(vl, vc, omega, 0.31, CARGA, CARGA, 1, PICO);
    assert.ok(Number.isFinite(r.fl) && Number.isFinite(r.fc) && Number.isFinite(r.escorrega),
      `NaN em vl=${vl} vc=${vc} omega=${omega}`);
  }
});
