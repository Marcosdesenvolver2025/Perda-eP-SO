// O painel.
//
// Tudo desenhado no mesmo canvas do jogo — sem DOM por cima, para o toque não
// brigar com o arrasto do volante e para funcionar igual em tela cheia.
//
// A peça central é o volante, embaixo à esquerda. Ele é o controle e é o
// retrato do carro: o Besouro tem um aro de marfim de dois raios, a picape tem
// couro costurado, o elétrico tem um manche que nem redondo é.

import { desenharVolante, achatamentoDoVolante } from '../jogo/volante.js';
import { tonalizar } from '../nucleo/matematica.js';
import { paraKmh } from '../jogo/fisica.js';
import {
  TAU, limitar, corTexto, formatarTempo, formatarDinheiro,
  distanciaPlana, misturar,
} from '../nucleo/matematica.js';
import { alvoAtual } from '../jogo/missoes.js';
import { NOMES_DE_MODO } from '../motor/camera.js';

const FONTE = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export class Hud {
  constructor() {
    this.recados = [];
    this.piscaAlerta = 0;
    this.brilhoDeTempo = 0;
    this.ultimoTempoGanho = 0;
  }

  recado(texto, cor = '#ffffff', duracao = 2.4) {
    this.recados.push({ texto, cor, restante: duracao, total: duracao });
    if (this.recados.length > 4) this.recados.shift();
  }

  atualizar(dt) {
    this.piscaAlerta += dt;
    this.brilhoDeTempo = Math.max(0, this.brilhoDeTempo - dt * 0.9);
    for (const r of this.recados) r.restante -= dt;
    this.recados = this.recados.filter((r) => r.restante > 0);
  }

  desenhar(ctx, partida, entrada, ajustes) {
    const L = ctx.canvas.width;
    const A = ctx.canvas.height;
    const escala = Math.min(L, A * 1.55) / 900;
    const margem = Math.round(22 * escala);

    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    const arranjo = this.arranjoDe(partida, L, A);

    this.cartaoDaMissao(ctx, partida, escala, margem);
    this.relogio(ctx, partida, escala, L, margem);
    this.placar(ctx, partida, escala, L, margem);
    this.bussola(ctx, partida, escala, L, A, margem);
    this.minimapa(ctx, partida, escala, L, margem);
    // Na cabine o painel do carro tem velocímetro e marcador de verdade,
    // desenhados junto com o painel; o mostradorzinho aqui seria o segundo.
    if (!arranjo.naCabine) this.painelDoCarro(ctx, partida, escala, arranjo);
    this.controles(ctx, partida, entrada, escala, L, A, margem, arranjo);
    this.exame(ctx, partida, entrada, escala, L, A, margem);
    this.avisos(ctx, partida, escala, L, A);
    // No exame a faixa do meio é do botão e dos avisos da etapa: os recados
    // sobem para não escrever por cima deles.
    this.desenharRecados(ctx, escala, L, A, partida.missao.etapas ? 0.40 : 0.50);

    ctx.restore();
  }

  /**
   * Onde cada peça do painel fica. O volante e o mostrador andam juntos: são
   * um conjunto de instrumentos, e o carro no meio da tela precisa ficar livre.
   */
  /**
   * O arranjo do quadro, guardado para a cabine usar o MESMO.
   *
   * A cabine desenha o volante antes do HUD (ele é parte da cena, não do
   * painel) e precisa saber exatamente onde o aro vai ficar, senão o aro
   * desenhado e o aro que o dedo pega ficam em lugares diferentes. Em vez de
   * calcular duas vezes, calcula-se uma e guarda-se.
   */
  arranjoDe(partida, L, A) {
    const modo = partida.camera.modo;
    // O carro entra na chave porque a cabine mede o aro pela ficha DELE: o
    // volante do caminhão é maior e mais deitado que o do popular, e com ele
    // mudam o quadro de instrumentos e o console inteiros.
    const chave = `${L}x${A}:${modo}:${partida.modelo.id}`;
    if (this.arranjoGuardado && this.arranjoGuardado.chave === chave) {
      return this.arranjoGuardado.valor;
    }
    const escala = Math.min(L, A * 1.55) / 900;
    const margem = Math.round(22 * escala);
    const valor = this.arranjo(partida, escala, L, A, margem);
    this.arranjoGuardado = { chave, valor };
    return valor;
  }

  arranjo(partida, escala, L, A, margem) {
    // Fora da cabine: a mão DIREITA no volante, a ESQUERDA nos pedais — que é a
    // arrumação dos jogos de dirigir de celular e a que o dedão alcança sem
    // soltar o aparelho.
    //
    // Dentro da cabine tudo TROCA DE LADO, e de propósito: ali o volante não é
    // mais um controle no canto, é o volante do carro, e num carro brasileiro
    // ele fica à esquerda. Volante do lado errado é a primeira coisa que
    // denuncia cabine falsificada. Então na cabine o polegar esquerdo gira o
    // aro, o direito trabalha nos pedais, e a alavanca fica no console entre os
    // dois — que é onde ela fica no carro.
    const naCabine = partida.camera.modo === 'cabine';
    const larguraPedal = Math.min(96 * escala, L * 0.10);
    const alturaPedal = Math.min(150 * escala, A * 0.40);

    if (naCabine) {
      // TODA a cabine desce de uma linha só: a borda de cima do painel. Capô do
      // quadro de instrumentos, relógios, aro do volante, console e alavanca
      // saem dessa linha, um encostado no outro — e é por isso que nenhum deles
      // encavala no outro em tela nenhuma. Medir cada peça da borda da tela foi
      // o erro da primeira cabine: o aro passava por cima do velocímetro e a
      // alavanca ia parar no meio do pára-brisa.
      // A cabine é montada como a de um carro de verdade visto do banco: a
      // câmera está na cabeça do motorista, então o VOLANTE fica no meio da
      // tela — não num canto — com o console à direita dele, a porta à esquerda
      // e as janelas laterais nas duas pontas. Tudo o mais desce de duas linhas
      // só: a borda de cima do painel e o aro do volante.
      const painelTopo = Math.round(A * 0.545);

      // O VOLANTE manda no arranjo, não o contrário — num carro o aro fica na
      // frente do painel, e é pela JANELA dele, entre o arco de cima e o cubo,
      // que o motorista lê o painel. Então primeiro se mede o aro; o quadro de
      // instrumentos vai depois, dentro dessa janela.
      //
      // Tamanho: um volante de 37 cm a 60 cm dos olhos ocupa uns 34° do campo
      // de visão, que nesta tela dá pouco mais de um terço da largura. Maior
      // que isso vira parede; menor vira brinquedo.
      const raioVolante = Math.min(L * 0.21, A * 0.385);
      // Achatamento: a perspectiva do aro, que vem da inclinação da coluna de
      // direção DESTE carro. O volante continua redondo; quem o deita é a
      // câmera. Em caminhão a coluna é bem mais deitada e o aro vira prato.
      const achatamento = achatamentoDoVolante(partida.modelo.volante);
      const fichaDoVolante = partida.modelo.volante;
      // O ARO de verdade não tem o raio do arranjo: tem o raio do arranjo vezes
      // o da ficha — o volante do caminhão é maior que o do popular, e é essa
      // medida, não a do arranjo, que diz onde a mão do motorista pega. Sem ela
      // as mãos do carro de volante pequeno ficam boiando fora do aro.
      // Com um teto: o volante do caminhão é grande de verdade, mas passando
      // de um quarto da largura da tela ele deixa de ser volante e vira parede.
      const raioDoAro = Math.min(raioVolante * (fichaDoVolante.raio || 1), L * 0.225);
      const volante = {
        raio: raioVolante,
        raioDoAro,
        espessuraDoAro: raioDoAro * (fichaDoVolante.espessura || 0.06) * 2,
        // Quase no meio, um fio à esquerda: é o que sobra de espaço para o
        // console e a alavanca caberem à direita sem encavalar no aro.
        x: L * 0.455,
        // O centro do aro fica abaixo do meio da tela e um terço do volante
        // some atrás da borda inferior — que é exatamente o que o motorista vê
        // do banco: ninguém enxerga a parte de baixo do próprio volante.
        y: A * 0.905,
        achatamento,
      };

      // O quadro de instrumentos, na janela do volante: entre o arco de cima do
      // aro e o alto do cubo, centrado na mesma coluna de direção. São DOIS
      // mostradores lado a lado — conta-giros e velocímetro —, que é o que tem
      // num painel de carro de passeio.
      const altoDaJanela = volante.y - raioDoAro * achatamento + raioDoAro * 0.2;
      const altoDoCubo = volante.y - raioDoAro * achatamento * 0.33;
      const raioRelogio = Math.min((altoDoCubo - altoDaJanela) * 0.46, L * 0.062);
      const instrumentos = {
        x: volante.x,
        y: (altoDaJanela + altoDoCubo) / 2,
        raio: raioRelogio,
        separacao: raioRelogio * 1.14,
      };
      const consoleCentral = {
        x0: volante.x + raioVolante * 0.98,
        x1: Math.min(L * 0.80, volante.x + raioVolante * 1.62),
        topo: painelTopo + A * 0.13,
      };
      const pedais = {
        largura: larguraPedal,
        altura: alturaPedal,
        y: A - margem * 0.5 - alturaPedal,
        xFreio: L - margem * 0.7 - larguraPedal * 2 - 10 * escala,
        xAcelerador: L - margem * 0.7 - larguraPedal,
      };
      const alturaLetra = Math.min(32 * escala, (A - consoleCentral.topo) * 0.21);
      const larguraCambio = Math.min(40 * escala, L * 0.042);
      return {
        naCabine,
        painelTopo,
        instrumentos,
        consoleCentral,
        volante,
        pedais,
        // A canaleta P R N D fica NO console, ao lado da alavanca — que é onde
        // ela fica no carro, e não flutuando no pára-brisa.
        cambio: {
          largura: larguraCambio,
          alturaLetra,
          // A canaleta fica do lado de FORA da alavanca, longe do volante: o
          // braço direito do motorista passa por cima do console para chegar ao
          // aro, e do lado de dentro ele tapava justamente a letra da marcha.
          x: consoleCentral.x0 + (consoleCentral.x1 - consoleCentral.x0) * 0.72,
          y: consoleCentral.topo + (A - consoleCentral.topo) * 0.12,
        },
        alavancaDeMarcha: {
          x: consoleCentral.x0 + (consoleCentral.x1 - consoleCentral.x0) * 0.26,
          y: A - (A - consoleCentral.topo) * 0.22,
          altura: (A - consoleCentral.topo) * 0.52,
        },
        // Os três retrovisores. `x` é o MEIO de cada um.
        //
        // O central não fica no meio da tela: ele mora na linha de centro do
        // carro, e o motorista — que está em L*0,30 — vê essa linha à direita
        // dele. Ficar no meio da tela também brigaria com o relógio do HUD, que
        // mora ali. Os de porta ficam rente às colunas, na altura em que a
        // janela encontra o painel.
        retrovisores: retrovisoresDaCabine(L, A, painelTopo),
        // Na cabine o painel do carro é o painel DO CARRO, com velocímetro e
        // conta-giros de verdade: o mostradorzinho do HUD não é desenhado.
        mostrador: { raio: 0, x: 0, y: 0 },
      };
    }

    const raioVolante = Math.min(132 * escala, Math.min(L * 0.22, A * 0.34));
    // O volante fica no canto e sai um pouco da tela, como num carro de
    // verdade visto de cima — mas só um pouco: cortado demais ele deixa de
    // parecer um aro e vira um risco no canto.
    const volante = {
      raio: raioVolante,
      x: L - margem - raioVolante * 0.55,
      y: A - raioVolante * 0.40,
      achatamento: 1,
    };

    const pedais = {
      largura: larguraPedal,
      altura: alturaPedal,
      y: A - margem * 0.5 - alturaPedal,
      xFreio: margem * 0.7,
      xAcelerador: margem * 0.7 + larguraPedal + 10 * escala,
    };

    // A alavanca sobe a partir do TOPO do volante, encostada na borda direita.
    // Encavalada no aro ela roubava o toque do volante e ficava ilegível.
    const alturaLetra = Math.min(38 * escala, A * 0.10);
    const larguraCambio = Math.min(46 * escala, L * 0.05);
    const cambio = {
      largura: larguraCambio,
      alturaLetra,
      x: L - margem * 0.6 - larguraCambio,
      // Abaixo dos botões de câmera e pausa, que moram no mesmo canto: o
      // botão é desenhado depois e estava cobrindo o P da alavanca.
      y: Math.max(margem + 215 * escala,
        volante.y - raioVolante - alturaLetra * 4 - 10 * escala),
    };

    const raioMostrador = Math.min(62 * escala, A * 0.155);
    return {
      naCabine,
      volante,
      pedais,
      cambio,
      alavancaDeMarcha: null,
      mostrador: {
        raio: raioMostrador,
        x: pedais.xAcelerador + larguraPedal + raioMostrador + 16 * escala,
        y: A - margem * 0.5 - raioMostrador - 6 * escala,
      },
    };
  }

  // -------------------------------------------------------------------------

  cartaoDaMissao(ctx, partida, escala, margem) {
    const missao = partida.missao;
    // No exame a linha é uma ORDEM ("pare dentro da marca azul") e cortá-la no
    // meio com reticências inutiliza a etapa. Lá o cartão é mais largo e a
    // frase quebra em duas linhas.
    const exame = !!missao.etapas;
    const largura = (exame ? 408 : 330) * escala;
    const altura = (exame ? 112 : 92) * escala;
    caixa(ctx, margem, margem, largura, altura, 18 * escala, 'rgba(14,20,30,0.66)');

    ctx.fillStyle = '#7fd1ff';
    ctx.font = `600 ${Math.round(13 * escala)}px ${FONTE}`;
    ctx.textAlign = 'left';
    const d = missao.descritor;
    ctx.fillText(`${d.titulo.toUpperCase()} · ${partida.mundo.ficha.nome} · ${partida.ambiente.nome}`,
      margem + 16 * escala, margem + 20 * escala);

    ctx.fillStyle = '#ffffff';
    ctx.font = `500 ${Math.round((exame ? 15 : 16) * escala)}px ${FONTE}`;
    const instrucao = this.instrucao(partida);
    const util = largura - 32 * escala;
    if (exame) {
      const linhas = quebrar(ctx, instrucao, util, 2);
      linhas.forEach((linha, i) => {
        ctx.fillText(linha, margem + 16 * escala, margem + (42 + i * 20) * escala);
      });
    } else {
      ctx.fillText(recortar(ctx, instrucao, util), margem + 16 * escala, margem + 44 * escala);
    }

    // Barra de andamento.
    const barraY = margem + altura - 22 * escala;
    const barraL = largura - 32 * escala;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(margem + 16 * escala, barraY, barraL, 6 * escala);
    ctx.fillStyle = '#36c96f';
    ctx.fillRect(margem + 16 * escala, barraY, barraL * limitar(missao.progresso, 0, 1), 6 * escala);

    if (missao.medidor) {
      const valor = limitar(missao.medidor.valor, 0, 1);
      const cor = valor > 0.6 ? '#7fd1ff' : valor > 0.3 ? '#e8b93a' : '#e8563a';
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = `500 ${Math.round(11 * escala)}px ${FONTE}`;
      ctx.textAlign = 'right';
      ctx.fillText(missao.medidor.rotulo, margem + largura - 16 * escala, barraY - 10 * escala);
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(margem + 16 * escala, barraY + 10 * escala, barraL, 4 * escala);
      ctx.fillStyle = cor;
      ctx.fillRect(margem + 16 * escala, barraY + 10 * escala, barraL * valor, 4 * escala);
    }
  }

  instrucao(partida) {
    const missao = partida.missao;
    if (missao.livre) return 'Sem relógio e sem cobrança. Ande por aí.';
    // No exame a linha da etapa é a ordem do examinador e não pode sumir: o
    // aviso curto ("ponha em D") aparece embaixo do botão, no lugar dele.
    if (missao.etapas) return missao.instrucao || '';
    if (missao.aviso) return missao.aviso;
    // Os modos escrevem a própria linha: ela muda a cada quadro (ângulo,
    // multiplicador, tempo de volta) e não cabe numa frase fixa por tipo.
    if (missao.instrucao) return missao.instrucao;
    switch (missao.descritor.tipo) {
      case 'baliza': return 'Encaixe o carro na vaga marcada e pare.';
      case 'vaga': return missao.deRe ? 'Entre de ré na vaga verde.' : 'Estacione na vaga verde.';
      case 'slalom': return `Portão ${missao.indice + 1} de ${missao.objetivos.length}.`;
      case 'escolta': {
        const d = missao.distanciaEscolta || 0;
        return `Siga o carro laranja · ${Math.round(d)} m`;
      }
      case 'economia': return `Ponto ${missao.indice + 1} de ${missao.pontos.length} · pé leve`;
      case 'carga': return `Ponto ${missao.indice + 1} de ${missao.pontos.length} · sem sacolejo`;
      default: return `Ponto ${missao.indice + 1} de ${missao.pontos.length}`;
    }
  }

  relogio(ctx, partida, escala, L, margem) {
    // Na rua livre não há contagem regressiva: o relógio vira cronômetro.
    const livre = partida.missao.livre;
    const restante = livre
      ? partida.tempo
      : Math.max(0, partida.missao.tempoLimite - partida.tempo);
    const apertado = !livre && restante < 10;
    const texto = formatarTempo(restante);
    const largura = 118 * escala;
    const x = L / 2 - largura / 2;

    caixa(ctx, x, margem, largura, 50 * escala, 18 * escala,
      apertado ? 'rgba(170,32,26,0.80)' : 'rgba(14,20,30,0.66)');
    ctx.textAlign = 'center';
    ctx.fillStyle = apertado && Math.sin(this.piscaAlerta * 9) > 0 ? '#ff6b5b' : '#ffffff';
    ctx.font = `700 ${Math.round(26 * escala)}px ${FONTE}`;
    ctx.fillText(texto, L / 2, margem + 26 * escala);
  }

  /**
   * O placar dos modos avulsos: o número que a pessoa está tentando fazer
   * subir. Fica logo abaixo do relógio porque relógio e placar são a mesma
   * pergunta vista dos dois lados — quanto tempo sobra, quanto já rendeu.
   */
  placar(ctx, partida, escala, L, margem) {
    const missao = partida.missao;
    if (missao.pontuacao === undefined) return;
    // No exame não há placar: o que conta é a contagem de faltas, e ela tem o
    // lugar dela. Um "0" grande no alto só confundiria.
    if (missao.etapas) return;

    const d = missao.drift;
    const emDrift = !!(d && d.ativo);
    const largura = 186 * escala;
    const altura = 46 * escala;
    const x = L / 2 - largura / 2;
    const y = margem + 56 * escala;

    caixa(ctx, x, y, largura, altura, 15 * escala,
      emDrift ? 'rgba(126,62,10,0.80)' : 'rgba(14,20,30,0.66)');

    // No drift o número mostrado inclui o que ainda está PENDENTE: é isso que
    // faz doer perder o combo — a pessoa viu o número que ia ganhar.
    const pendente = d ? d.pendente * d.multiplicador : 0;
    const total = Math.round(missao.pontuacao + pendente);

    ctx.textAlign = 'center';
    ctx.fillStyle = emDrift ? '#ffd24a' : '#ffffff';
    ctx.font = `700 ${Math.round(22 * escala)}px ${FONTE}`;
    ctx.fillText(total.toLocaleString('pt-BR'), L / 2, y + 18 * escala);

    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `600 ${Math.round(10 * escala)}px ${FONTE}`;
    const rodape = emDrift
      ? `SEGURANDO  ×${d.multiplicador}`
      : `${missao.contador} ${missao.unidade === 'm' ? 'voltas' : missao.unidade}`;
    ctx.fillText(rodape.toUpperCase(), L / 2, y + 35 * escala);

    // Tempo que acabou de entrar no relógio, subindo e sumindo.
    if (missao.tempoGanho && missao.tempoGanho !== this.ultimoTempoGanho) {
      this.brilhoDeTempo = 1;
      this.ultimoTempoGanho = missao.tempoGanho;
    }
    if (this.brilhoDeTempo > 0) {
      ctx.globalAlpha = this.brilhoDeTempo;
      ctx.fillStyle = '#5ad07a';
      ctx.font = `700 ${Math.round(13 * escala)}px ${FONTE}`;
      ctx.fillText('+ TEMPO', L / 2 + largura * 0.42,
        y + 22 * escala - (1 - this.brilhoDeTempo) * 16 * escala);
      ctx.globalAlpha = 1;
    }
  }

  /**
   * A seta grande de curva, no meio de cima da tela, com a distância embaixo.
   *
   * Nos jogos de dirigir de celular ela é a peça mais importante do painel: é
   * ela que diz para onde ir. Por isso é GRANDE, laranja e fica no meio — não
   * é uma bussolinha discreta de canto. Quando o alvo está mais para o lado do
   * que para a frente, ela vira uma seta CURVA, que é o que se lê como
   * "converta aqui" sem precisar pensar.
   */
  bussola(ctx, partida, escala, L, A, margem) {
    const alvo = alvoAtual(partida.missao);
    if (!alvo) return;
    // A seta desce para não cobrir o placar — que no exame não existe.
    if (partida.missao.pontuacao !== undefined && !partida.missao.etapas) margem += 56 * escala;
    const carro = partida.carro;
    const distancia = distanciaPlana(carro.x, carro.z, alvo.x, alvo.z);

    // Ângulo do alvo em relação à frente da CÂMERA — é o que a pessoa vê.
    const dx = alvo.x - carro.x;
    const dz = alvo.z - carro.z;
    const frenteX = -Math.sin(partida.camera.guinada);
    const frenteZ = -Math.cos(partida.camera.guinada);
    const adiante = dx * frenteX + dz * frenteZ;
    const lado = -dx * frenteZ + dz * frenteX;
    const angulo = Math.atan2(lado, adiante);

    const cx = L / 2;
    const cy = margem + Math.min(96 * escala, A * 0.20);
    const tamanho = Math.min(58 * escala, A * 0.14);
    const perto = distancia < 14;
    const cor = perto ? '#4ee07a' : '#f26a1b';

    ctx.save();
    ctx.translate(cx, cy);
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 10 * escala;
    ctx.shadowOffsetY = 3 * escala;
    ctx.fillStyle = cor;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.2 * escala;
    ctx.lineJoin = 'round';

    if (Math.abs(angulo) > 0.55) {
      // Curva: cotovelo subindo e virando para o lado do alvo.
      const s = Math.sign(angulo);
      const t = tamanho;
      ctx.scale(s, 1);
      ctx.beginPath();
      ctx.moveTo(-t * 0.30, t * 0.95);
      ctx.lineTo(-t * 0.30, t * 0.10);
      ctx.quadraticCurveTo(-t * 0.30, -t * 0.52, t * 0.32, -t * 0.52);
      ctx.lineTo(t * 0.32, -t * 0.92);
      ctx.lineTo(t * 1.05, -t * 0.18);
      ctx.lineTo(t * 0.32, t * 0.56);
      ctx.lineTo(t * 0.32, t * 0.16);
      ctx.quadraticCurveTo(t * 0.20, t * 0.16, t * 0.20, t * 0.42);
      ctx.lineTo(t * 0.20, t * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Reto: segue em frente. Inclina de leve para o lado do alvo.
      ctx.rotate(angulo * 0.7);
      const t = tamanho;
      ctx.beginPath();
      ctx.moveTo(0, -t);
      ctx.lineTo(t * 0.72, -t * 0.02);
      ctx.lineTo(t * 0.30, -t * 0.02);
      ctx.lineTo(t * 0.30, t * 0.92);
      ctx.lineTo(-t * 0.30, t * 0.92);
      ctx.lineTo(-t * 0.30, -t * 0.02);
      ctx.lineTo(-t * 0.72, -t * 0.02);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // A distância, grande e com contorno preto — como no jogo de referência,
    // ela fica sobre a pista e precisa ser legível contra qualquer asfalto.
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = `800 ${Math.round(30 * escala)}px ${FONTE}`;
    ctx.lineWidth = 5 * escala;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    const texto = `${Math.round(distancia)}m`;
    const y = cy + tamanho + 26 * escala;
    ctx.strokeText(texto, cx, y);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(texto, cx, y);
    ctx.restore();
  }

  minimapa(ctx, partida, escala, L, margem) {
    const lado = 132 * escala;
    const x = L - margem - lado;
    const y = margem;
    const mapa = partida.mapa;
    const carro = partida.carro;

    ctx.save();
    ctx.beginPath();
    arredondado(ctx, x, y, lado, lado, 12 * escala);
    ctx.clip();
    ctx.fillStyle = '#10141a';
    ctx.fillRect(x, y, lado, lado);

    // Só um pedaço do mapa em volta do carro — o bairro inteiro fica ilegível.
    const alcance = 62;
    const fatia = (alcance * 2 / mapa.metros) * mapa.pixels;
    const centroU = (carro.x / mapa.metros + 0.5) * mapa.pixels;
    const centroV = (carro.z / mapa.metros + 0.5) * mapa.pixels;
    ctx.globalAlpha = 0.85;
    ctx.drawImage(mapa.tela, centroU - fatia / 2, centroV - fatia / 2, fatia, fatia, x, y, lado, lado);
    ctx.globalAlpha = 1;

    // A imagem do chão é pintada de dia; à noite o minimapa precisa escurecer
    // junto, senão vira um retângulo de sol no meio da tela escura.
    const luz = partida.ambiente.luz === undefined ? 1 : partida.ambiente.luz;
    if (luz < 0.85) {
      ctx.fillStyle = `rgba(6,10,18,${(0.85 - luz).toFixed(2)})`;
      ctx.fillRect(x, y, lado, lado);
    }

    const paraTela = (wx, wz) => ({
      x: x + lado / 2 + ((wx - carro.x) / alcance) * (lado / 2),
      y: y + lado / 2 + ((wz - carro.z) / alcance) * (lado / 2),
    });

    const alvo = alvoAtual(partida.missao);
    if (alvo) {
      const p = paraTela(alvo.x, alvo.z);
      ctx.fillStyle = '#36c96f';
      ctx.beginPath();
      ctx.arc(limitar(p.x, x + 6, x + lado - 6), limitar(p.y, y + 6, y + lado - 6), 5 * escala, 0, TAU);
      ctx.fill();
    }

    for (const outro of partida.transito) {
      const p = paraTela(outro.x, outro.z);
      if (p.x < x || p.x > x + lado || p.y < y || p.y > y + lado) continue;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(p.x - 2 * escala, p.y - 2 * escala, 4 * escala, 4 * escala);
    }

    // O carro, sempre no centro, virado para onde está indo.
    ctx.save();
    ctx.translate(x + lado / 2, y + lado / 2);
    ctx.rotate(-carro.angulo + Math.PI);
    ctx.fillStyle = '#ffd24a';
    ctx.beginPath();
    ctx.moveTo(0, -7 * escala);
    ctx.lineTo(5 * escala, 6 * escala);
    ctx.lineTo(-5 * escala, 6 * escala);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5 * escala;
    ctx.beginPath();
    arredondado(ctx, x, y, lado, lado, 12 * escala);
    ctx.stroke();
  }

  painelDoCarro(ctx, partida, escala, arranjo) {
    const carro = partida.carro;
    const raio = arranjo.mostrador.raio;
    const cx = arranjo.mostrador.x;
    const cy = arranjo.mostrador.y;

    ctx.beginPath();
    ctx.arc(cx, cy, raio, 0, TAU);
    const fundo = ctx.createLinearGradient(0, cy - raio, 0, cy + raio);
    fundo.addColorStop(0, 'rgba(46,56,72,0.92)');
    fundo.addColorStop(1, 'rgba(18,24,34,0.92)');
    ctx.fillStyle = fundo;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3 * escala;
    ctx.stroke();

    const inicio = Math.PI * 0.78;
    const fim = Math.PI * 2.22;
    const maxima = 180;
    const kmh = Math.abs(paraKmh(carro.vx));

    // Arco de rotação, por fora do mostrador, com a faixa vermelha marcada.
    const f = carro.ficha;
    const rotacao = limitar(carro.rotacao / f.rotacaoMaxima, 0, 1);
    const ondeTroca = limitar(f.rotacaoTroca / f.rotacaoMaxima, 0, 1);
    ctx.lineWidth = 5 * escala;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(cx, cy, raio - 3 * escala, inicio, fim);
    ctx.stroke();
    // a faixa onde se deve trocar fica desenhada mesmo com o motor parado
    ctx.strokeStyle = 'rgba(224,74,60,0.42)';
    ctx.beginPath();
    ctx.arc(cx, cy, raio - 3 * escala, inicio + (fim - inicio) * ondeTroca, fim);
    ctx.stroke();
    ctx.strokeStyle = rotacao > ondeTroca ? '#ff5b4a' : '#7fd1ff';
    ctx.beginPath();
    ctx.arc(cx, cy, raio - 3 * escala, inicio, inicio + (fim - inicio) * rotacao);
    ctx.stroke();

    // Riscos de velocidade.
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.8 * escala;
    for (let v = 0; v <= maxima; v += 20) {
      const a = inicio + (fim - inicio) * (v / maxima);
      const r1 = raio - 10 * escala;
      const r2 = raio - (v % 40 === 0 ? 18 : 14) * escala;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.stroke();
    }

    // Ponteiro.
    const a = inicio + (fim - inicio) * limitar(kmh / maxima, 0, 1);
    ctx.strokeStyle = '#ffd24a';
    ctx.lineWidth = 2.8 * escala;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(a) * 7 * escala, cy - Math.sin(a) * 7 * escala);
    ctx.lineTo(cx + Math.cos(a) * (raio - 20 * escala), cy + Math.sin(a) * (raio - 20 * escala));
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(25 * escala)}px ${FONTE}`;
    ctx.fillText(String(Math.round(kmh)), cx, cy - 6 * escala);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = `600 ${Math.round(9 * escala)}px ${FONTE}`;
    ctx.fillText('km/h', cx, cy + 12 * escala);

    // Combustível e lataria: duas tirinhas DENTRO do mostrador, para não
    // brigarem com o carro no meio da tela.
    const missao = partida.missao;
    const tanque = missao.combustivel !== undefined
      ? carro.combustivel / missao.combustivel
      : carro.combustivel / carro.ficha.tanque;
    // As duas tirinhas ficam rente à borda de baixo do mostrador, SEM rótulo:
    // escrito, "COMB" e "LATA" caíam em cima do "km/h" e o miolo do relógio
    // virava uma sopa de letra. A cor já diz qual é qual — verde é tanque,
    // cinza é lataria — e as duas ficam vermelhas quando é hora de olhar.
    const largura = raio * 0.54;
    const altura = 5 * escala;
    const y = cy + raio * 0.60;
    this.tirinha(ctx, cx - raio * 0.60, y, largura, altura,
      limitar(tanque, 0, 1), tanque < 0.2 ? '#e8563a' : '#5ad07a');
    this.tirinha(ctx, cx + raio * 0.06, y, largura, altura,
      1 - carro.dano, carro.dano > 0.66 ? '#e8563a' : '#c9ced6');
  }

  tirinha(ctx, x, y, largura, altura, valor, cor) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x, y, largura, altura);
    ctx.fillStyle = cor;
    ctx.fillRect(x, y, largura * limitar(valor, 0, 1), altura);
  }

  /** Volante, pedais, alavanca e os botõezinhos. Tudo registrado na entrada. */
  controles(ctx, partida, entrada, escala, L, A, margem, arranjo) {
    const carro = partida.carro;
    const { volante: v, pedais, cambio } = arranjo;

    // --- pedais, à esquerda -------------------------------------------------
    entrada.areaFreio = {
      x: pedais.xFreio, y: pedais.y, largura: pedais.largura, altura: pedais.altura,
    };
    entrada.areaAcelerador = {
      x: pedais.xAcelerador, y: pedais.y, largura: pedais.largura, altura: pedais.altura,
    };
    pedal(ctx, entrada.areaFreio, 'freio', entrada.tocando('freio'), escala);
    pedal(ctx, entrada.areaAcelerador, 'acelerador', entrada.tocando('acelerador'), escala);

    // Freio de mão: um puxador curto acima do pedal do freio.
    const alturaMao = Math.min(42 * escala, A * 0.11);
    entrada.areaMao = {
      x: pedais.xFreio, y: pedais.y - alturaMao - 10 * escala,
      largura: pedais.largura * 2 + 10 * escala, altura: alturaMao,
    };
    botao(ctx, entrada.areaMao, 'FREIO DE MÃO',
      entrada.tocando('mao') || entrada.cambioPosicao === 'P', escala,
      entrada.tocando('mao') ? 0xd0a32e : 0x55606e, 10);

    // --- alavanca P R N D, à direita ---------------------------------------
    this.alavanca(ctx, entrada, carro, escala, cambio);

    // --- volante -------------------------------------------------------------
    // A área de toque é a mesma em qualquer câmera; o que muda é quem desenha.
    // Na cabine o aro já foi pintado junto com o painel, no lugar de volante e
    // com as mãos em cima dele — desenhá-lo de novo aqui poria dois volantes na
    // tela, e o do HUD por cima dos braços.
    entrada.areaVolante = { x: v.x, y: v.y, raio: v.raio };
    if (!arranjo.naCabine) {
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(v.x, v.y + v.raio * 0.92, v.raio * 0.85, v.raio * 0.18, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      desenharVolante(ctx, partida.modelo.volante, {
        x: v.x, y: v.y, raio: v.raio,
        // O ARO gira mais do que o dedo. O curso do controle é curto de
        // propósito (54°), mas um aro que anda 54° no batente parece parado —
        // e volante que parece parado é volante que a pessoa acha quebrado.
        // Aqui fora o giro é o de `carro.aroVolante` reduzido, para o aro caber
        // no canto sem o desenho virar um borrão de raios girando.
        angulo: carro.aroVolante * 0.33,
        alfa: 0.96,
        destaque: entrada.arrasto ? 1 : 0,
      });
    }

    // --- câmbio manual: duas abas encostadas no volante ---------------------
    const manual = entrada.comandos.cambio === 'manual' && carro.ficha.relacoes.length > 1;
    if (manual) {
      const l = Math.min(84 * escala, L * 0.09);
      const h = Math.min(40 * escala, A * 0.105);
      // Encostadas no volante quando ele está no canto; na cabine, encostadas
      // nos pedais, que são quem mudou de lado.
      const x = arranjo.naCabine
        ? pedais.xFreio - l - 10 * escala
        : v.x - v.raio - l - 10 * escala;
      entrada.areaSobeMarcha = { x, y: A - margem * 0.5 - h * 2 - 8 * escala, largura: l, altura: h };
      entrada.areaDesceMarcha = { x, y: A - margem * 0.5 - h, largura: l, altura: h };
      const naHora = carro.rotacao > carro.ficha.rotacaoTroca && carro.sentido > 0;
      const naUltima = carro.marcha >= carro.ficha.relacoes.length;
      botao(ctx, entrada.areaSobeMarcha, '▲',
        naHora && !naUltima, escala, naHora && !naUltima ? 0x35c46a : 0x4a5a70, 17);
      botao(ctx, entrada.areaDesceMarcha, '▼',
        carro.afogando > 0.35, escala, carro.afogando > 0.35 ? 0xe0a02a : 0x4a5a70, 17);
    } else {
      entrada.areaSobeMarcha = null;
      entrada.areaDesceMarcha = null;
    }

    // --- cantinho de cima: câmera e pausa ----------------------------------
    const pequeno = 44 * escala;
    const topo = margem + 150 * escala;
    entrada.areaCamera = { x: L - margem - pequeno, y: topo, largura: pequeno, altura: pequeno };
    entrada.areaPausa = { x: L - margem - pequeno * 2 - 8 * escala, y: topo, largura: pequeno, altura: pequeno };
    botao(ctx, entrada.areaCamera, '◉', false, escala, 0x4a5a70, 16);
    botao(ctx, entrada.areaPausa, '❚❚', false, escala, 0x4a5a70, 13);

    // O nome da câmera some na cabine: ali embaixo do botão fica o retrovisor
    // da porta direita, e a palavra aparecia atrás do espelho. Dentro do carro
    // ninguém precisa de uma etiqueta para saber que está dentro do carro.
    if (!arranjo.naCabine) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.font = `600 ${Math.round(9 * escala)}px ${FONTE}`;
      ctx.fillText(NOMES_DE_MODO[partida.camera.modo] || '',
        L - margem - pequeno / 2, topo + pequeno + 10 * escala);
    }
  }

  /**
   * A coluna P R N D.
   *
   * Uma letra acesa e três apagadas, com o puxador ao lado marcando em qual
   * delas a alavanca está. É informação que se lê de canto de olho, sem tirar
   * o polegar do volante — que é o ponto inteiro de ser uma coluna e não um
   * botão que alterna.
   */
  alavanca(ctx, entrada, carro, escala, cambio) {
    const letras = ['P', 'R', 'N', 'D'];
    const { x, largura, alturaLetra: h } = cambio;
    const alturaTotal = h * letras.length;

    caixa(ctx, x - 4 * escala, cambio.y - 6 * escala,
      largura + 8 * escala, alturaTotal + 12 * escala, 12 * escala, 'rgba(10,14,20,0.72)');

    letras.forEach((letra, i) => {
      const y = cambio.y + i * h;
      entrada.areasCambio[letra] = { x, y, largura, altura: h };
      const ativa = entrada.cambioPosicao === letra;
      if (ativa) {
        ctx.fillStyle = letra === 'R' ? 'rgba(232,90,58,0.30)' : 'rgba(64,208,122,0.26)';
        ctx.beginPath();
        arredondado(ctx, x + 2 * escala, y + 2 * escala, largura - 4 * escala, h - 4 * escala, 8 * escala);
        ctx.fill();
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.round(20 * escala)}px ${FONTE}`;
      ctx.fillStyle = ativa
        ? (letra === 'R' ? '#ff8b6b' : '#6ef0a0')
        : 'rgba(255,255,255,0.32)';
      ctx.fillText(letra, x + largura / 2, y + h / 2);
    });

    // O puxador, na altura da letra em que a alavanca está.
    const indice = Math.max(0, letras.indexOf(entrada.cambioPosicao));
    const yPuxador = cambio.y + indice * h + h / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.80)';
    ctx.beginPath();
    ctx.moveTo(x - 5 * escala, yPuxador);
    ctx.lineTo(x - 13 * escala, yPuxador - 7 * escala);
    ctx.lineTo(x - 13 * escala, yPuxador + 7 * escala);
    ctx.closePath();
    ctx.fill();

    // Com câmbio manual a marcha engatada aparece embaixo da coluna.
    if (entrada.comandos.cambio === 'manual' && carro.ficha.relacoes.length > 1
      && entrada.cambioPosicao === 'D') {
      ctx.fillStyle = carro.cortando ? '#ff5b4a' : carro.afogando > 0.35 ? '#e0a02a' : '#7fd1ff';
      ctx.font = `800 ${Math.round(17 * escala)}px ${FONTE}`;
      ctx.fillText(String(carro.marcha), x + largura / 2, cambio.y + alturaTotal + 14 * escala);
    }
  }

  /**
   * A parte do painel que só existe no exame da autoescola.
   *
   * São quatro peças, e cada uma existe por um motivo:
   *
   *   a placa de limite   o exame cobra 40 km/h; limite que não está à vista
   *                       vira falta que chega sem aviso nenhum
   *   a contagem          quantos pontos de falta já foram, e quantos cabem
   *   o botão da etapa    um exame não é corrida: há hora de dizer "pronto"
   *                       (afivelar o cinto é a primeira), e o dedo precisa de
   *                       um lugar para isso
   *   a tarja da falta    o que o examinador acabou de anotar, na hora em que
   *                       anotou — descobrir o erro só no resultado final não
   *                       ensina ninguém a dirigir
   *
   * Fora da autoescola o método some inteiro e ainda LIMPA a área do botão: se
   * ela ficasse registrada, um toque no meio da tela de outro modo viraria um
   * "pronto" fantasma.
   */
  exame(ctx, partida, entrada, escala, L, A, margem) {
    const missao = partida.missao;
    if (!missao.etapas) {
      if (entrada) entrada.areaExame = null;
      return;
    }

    // --- placa de limite e contagem de pontos, embaixo do cartão da missão ---
    const y = margem + 124 * escala;
    const r = Math.min(26 * escala, A * 0.055);
    if (missao.limiteKmh) {
      const cx = margem + r;
      const cy = y + r;
      const kmh = Math.abs(partida.carro.vx) * 3.6;
      const estourando = kmh > missao.limiteKmh + 4;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fillStyle = '#f2f2f0';
      ctx.fill();
      ctx.lineWidth = r * 0.26;
      ctx.strokeStyle = estourando && Math.sin(this.piscaAlerta * 9) > 0 ? '#ff5b4a' : '#c8231a';
      ctx.stroke();
      ctx.fillStyle = '#14181f';
      ctx.font = `800 ${Math.round(r * 0.92)}px ${FONTE}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(missao.limiteKmh), cx, cy + r * 0.04);
      ctx.restore();

      const teto = missao.limiteDePontos === undefined ? 3 : missao.limiteDePontos;
      const pontos = missao.pontosDeFalta || 0;
      ctx.textAlign = 'left';
      ctx.fillStyle = pontos > teto ? '#ff5b4a' : pontos > 0 ? '#e8c33a' : 'rgba(255,255,255,0.72)';
      ctx.font = `800 ${Math.round(17 * escala)}px ${FONTE}`;
      ctx.fillText(`${pontos}/${teto}`, cx + r + 12 * escala, cy - 7 * escala);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = `600 ${Math.round(10 * escala)}px ${FONTE}`;
      ctx.fillText('PONTOS EM FALTAS', cx + r + 12 * escala, cy + 10 * escala);
    }

    // --- a tarja da última falta ---------------------------------------------
    // Fica na MESMA linha da contagem, à direita dela. É o mesmo assunto (o
    // que o examinador acabou de anotar) e é a única faixa livre de tela: o
    // meio é do botão, da seta e da distância, e logo abaixo começa o
    // retrovisor da porta esquerda.
    if (missao.ultimaFalta) {
      const f = missao.ultimaFalta;
      const xFalta = margem + r * 2 + 196 * escala;
      const larguraFalta = Math.min(240 * escala, L / 2 - xFalta - 30 * escala);
      ctx.save();
      ctx.globalAlpha = limitar(f.restante / 0.5, 0, 1);
      // `f.cor` já vem escrita em CSS pela tabela de gravidades.
      caixa(ctx, xFalta, y, larguraFalta, r * 2, 12 * escala,
        'rgba(14,20,30,0.78)', f.cor);
      ctx.textAlign = 'left';
      ctx.fillStyle = f.cor;
      ctx.font = `800 ${Math.round(14 * escala)}px ${FONTE}`;
      ctx.fillText(`FALTA ${f.rotulo.toUpperCase()}`, xFalta + 12 * escala, y + r * 0.72);
      ctx.fillStyle = '#ffffff';
      ctx.font = `600 ${Math.round(13 * escala)}px ${FONTE}`;
      ctx.fillText(recortar(ctx, f.texto, larguraFalta - 24 * escala),
        xFalta + 12 * escala, y + r * 1.38);
      ctx.restore();
    }

    // --- o botão da etapa, o aviso e o medidor da baliza ----------------------
    // Tudo isto mora na mesma faixa, acima do painel e abaixo da seta. Quando
    // não há botão, o aviso sobe e ocupa o lugar dele: deixar a frase lá
    // embaixo, encostada no painel, era onde ela menos se lia.
    const alturaBotao = Math.min(56 * escala, A * 0.11);
    const meioDaFaixa = A * 0.47;
    let linha = meioDaFaixa;

    if (!missao.botao) {
      if (entrada) entrada.areaExame = null;
    } else {
      const largura = Math.min(340 * escala, L * 0.52);
      const area = {
        x: L / 2 - largura / 2,
        y: meioDaFaixa - alturaBotao / 2,
        largura,
        altura: alturaBotao,
      };
      if (entrada) entrada.areaExame = area;
      const apertado = entrada ? entrada.tocando('exame') : false;
      botao(ctx, area, missao.botao, apertado, escala, 0x2f8f4e, 15);
      linha = meioDaFaixa + alturaBotao / 2 + 24 * escala;
    }

    if (missao.aviso) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd24a';
      ctx.font = `700 ${Math.round(16 * escala)}px ${FONTE}`;
      ctx.fillText(missao.aviso, L / 2, linha);
      linha += 26 * escala;
    }

    // O quanto o carro já está dentro da baliza, enquanto ela é a etapa. É a
    // única manobra do exame em que a pessoa não consegue ver o que está
    // fazendo — a traseira do carro está atrás dela.
    const etapa = missao.etapas[missao.etapa];
    if (etapa && etapa.id === 'baliza' && missao.medidorBaliza !== undefined) {
      const largura = Math.min(240 * escala, L * 0.3);
      const altura = 9 * escala;
      const x = L / 2 - largura / 2;
      const fracao = limitar(missao.medidorBaliza, 0, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.font = `700 ${Math.round(10 * escala)}px ${FONTE}`;
      ctx.textAlign = 'center';
      ctx.fillText('ENCAIXE NA VAGA', L / 2, linha);
      ctx.fillStyle = 'rgba(10,14,20,0.6)';
      ctx.fillRect(x, linha + 10 * escala, largura, altura);
      ctx.fillStyle = fracao >= 1 ? '#36c96f' : fracao > 0.5 ? '#e8c33a' : '#e8563a';
      ctx.fillRect(x, linha + 10 * escala, largura * fracao, altura);
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 1.4 * escala;
      ctx.strokeRect(x, linha + 10 * escala, largura, altura);
    }
  }

  avisos(ctx, partida, escala, L, A) {
    const carro = partida.carro;
    const alertas = [];
    if (carro.dano > 0.7) alertas.push(['LATARIA NO LIMITE', '#e8563a']);
    if (partida.missao.combustivel !== undefined
      && carro.combustivel / partida.missao.combustivel < 0.15) alertas.push(['COMBUSTÍVEL', '#e8b93a']);
    if (partida.foraDaPista > 1.2) alertas.push(['VOLTE PARA A PISTA', '#7fd1ff']);
    if (carro.cortando) alertas.push(['SUBA A MARCHA', '#ff8b5b']);
    else if (carro.afogando > 0.5) alertas.push(['MOTOR AFOGANDO — DESÇA A MARCHA', '#e0a02a']);
    if (!alertas.length) return;

    const piscar = Math.sin(this.piscaAlerta * 7) > -0.2;
    if (!piscar) return;
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(15 * escala)}px ${FONTE}`;
    alertas.forEach(([texto, cor], i) => {
      ctx.fillStyle = cor;
      ctx.fillText(texto, L / 2, A * 0.22 + i * 22 * escala);
    });
  }

  desenharRecados(ctx, escala, L, A, altura = 0.50) {
    ctx.textAlign = 'center';
    this.recados.forEach((r, i) => {
      const t = r.restante / r.total;
      ctx.globalAlpha = limitar(t * 3, 0, 1);
      ctx.fillStyle = r.cor;
      ctx.font = `700 ${Math.round(24 * escala)}px ${FONTE}`;
      ctx.fillText(r.texto, L / 2, A * altura - i * 30 * escala + (1 - t) * 14 * escala);
    });
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------------------

export function caixa(ctx, x, y, largura, altura, raio, cor, contorno = 'rgba(255,255,255,0.16)') {
  ctx.fillStyle = cor;
  ctx.beginPath();
  arredondado(ctx, x, y, largura, altura, raio);
  ctx.fill();
  if (contorno) {
    ctx.strokeStyle = contorno;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

export function arredondado(ctx, x, y, largura, altura, raio) {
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
}

/**
 * Botão gordo de jogo de celular: cor cheia o tempo todo, brilho na metade de
 * cima, borda branca grossa e texto em caixa alta.
 *
 * Botão que só ganha cor quando é apertado obriga a pessoa a procurar onde
 * ficam os pedais no meio da corrida. Cor sempre visível resolve isso — o
 * toque muda o brilho, não a identidade do botão.
 */
/**
 * Pedal de carro: a placa de borracha preta, comprida, com relevo.
 *
 * Não é um botão colorido de propósito. O acelerador e o freio de um jogo de
 * dirigir têm que parecer o que são — a pessoa acha eles com o dedão sem
 * olhar, porque a forma já diz. O freio é largo e tem furos; o acelerador é
 * estreito e tem estrias. Quando afundado, o pedal desce e escurece.
 */
export function pedal(ctx, area, tipo, ativo, escala) {
  const freio = tipo === 'freio';
  const recuo = ativo ? 4 * escala : 0;
  const x = area.x;
  const y = area.y + recuo;
  const l = area.largura;
  const a = area.altura - recuo;
  const r = Math.min(l, a) * 0.22;

  ctx.save();
  // Sombra: é ela que dá a impressão de que o pedal afunda.
  if (!ativo) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    arredondado(ctx, x, y + 5 * escala, l, a, r);
    ctx.fill();
  }

  const g = ctx.createLinearGradient(x, y, x + l, y + a);
  g.addColorStop(0, ativo ? '#2c3037' : '#3d434c');
  g.addColorStop(0.5, ativo ? '#1d2126' : '#2a2e35');
  g.addColorStop(1, ativo ? '#14171b' : '#1b1f24');
  ctx.fillStyle = g;
  ctx.beginPath();
  arredondado(ctx, x, y, l, a, r);
  ctx.fill();
  ctx.strokeStyle = ativo ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.20)';
  ctx.lineWidth = 2.4 * escala;
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  arredondado(ctx, x, y, l, a, r);
  ctx.clip();
  if (freio) {
    // Furos em duas colunas, como a borracha de pedal de freio.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const raio = l * 0.11;
    for (let i = 0; i < 4; i++) {
      for (const lado of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(x + l / 2 + lado * l * 0.22, y + a * (0.22 + i * 0.19), raio, 0, TAU);
        ctx.fill();
      }
    }
  } else {
    // Estrias atravessadas, como a borracha do acelerador.
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    for (let i = 0; i < 7; i++) {
      ctx.fillRect(x + l * 0.16, y + a * (0.14 + i * 0.11), l * 0.68, a * 0.035);
    }
  }
  // Brilho por cima, para a borracha não ficar chapada.
  const brilho = ctx.createLinearGradient(0, y, 0, y + a * 0.45);
  brilho.addColorStop(0, `rgba(255,255,255,${ativo ? 0.06 : 0.14})`);
  brilho.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = brilho;
  ctx.fillRect(x, y, l, a * 0.45);
  ctx.restore();

  // Uma tarja de cor só na beirada de baixo: diz qual é qual sem virar botão.
  ctx.fillStyle = freio
    ? (ativo ? '#ff6a58' : '#b8402f')
    : (ativo ? '#5fe08a' : '#2f8f52');
  ctx.beginPath();
  arredondado(ctx, x + l * 0.18, y + a - 7 * escala, l * 0.64, 4.5 * escala, 2 * escala);
  ctx.fill();
  ctx.restore();
}

export function botao(ctx, area, texto, ativo, escala, cor, tamanhoFonte = 13) {
  ctx.save();
  const r = Math.min(area.largura, area.altura) * 0.32;
  const claro = tonalizar(cor, ativo ? 1.35 : 1.12);
  const escuro = tonalizar(cor, ativo ? 0.95 : 0.72);

  ctx.beginPath();
  arredondado(ctx, area.x, area.y, area.largura, area.altura, r);
  const g = ctx.createLinearGradient(0, area.y, 0, area.y + area.altura);
  g.addColorStop(0, corTexto(claro));
  g.addColorStop(1, corTexto(escuro));
  ctx.fillStyle = g;
  ctx.globalAlpha = ativo ? 1 : 0.9;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Verniz: uma lasca clara na metade de cima, cortada pela própria forma.
  ctx.save();
  ctx.clip();
  const v = ctx.createLinearGradient(0, area.y, 0, area.y + area.altura * 0.55);
  v.addColorStop(0, 'rgba(255,255,255,0.32)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = v;
  ctx.fillRect(area.x, area.y, area.largura, area.altura * 0.55);
  ctx.restore();

  ctx.strokeStyle = ativo ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3 * escala;
  ctx.beginPath();
  arredondado(ctx, area.x, area.y, area.largura, area.altura, r);
  ctx.stroke();

  ctx.font = `800 ${Math.round(tamanhoFonte * escala)}px ${FONTE}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cx = area.x + area.largura / 2;
  const cy = area.y + area.altura / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillText(texto, cx, cy + 1.6 * escala);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(texto, cx, cy);
  ctx.restore();
}

/**
 * Onde ficam os três espelhos na cabine.
 *
 * O central é deitado (uns 3,7 para 1, que é a proporção de um espelho interno
 * de carro popular) e os de porta são um pouco mais largos que altos. Os três
 * encolhem junto com a tela, mas nunca passam de uma fração da largura: espelho
 * grande demais tapa a rua, que é o que o jogador precisa ver.
 */
function retrovisoresDaCabine(L, A, painelTopo) {
  const larguraCentral = Math.min(L * 0.165, A * 0.30);
  const larguraPorta = Math.min(L * 0.105, A * 0.195);
  const alturaPorta = larguraPorta * 0.76;
  // Os espelhos de porta ficam DENTRO das janelas laterais, na metade de baixo
  // — que é onde eles aparecem de dentro de um carro: você olha pela janela e
  // vê o espelho preso na porta, não um retângulo flutuando no painel.
  const yPorta = painelTopo - alturaPorta * 1.18;
  return {
    central: {
      largura: larguraCentral,
      altura: larguraCentral * 0.26,
      // No teto, à direita do cronômetro do HUD: no meio da tela ele cairia em
      // cima do relógio da partida, e no carro o espelho fica mesmo um pouco à
      // direita da cabeça de quem dirige.
      x: L * 0.645,
      y: A * 0.022,
    },
    esquerdo: { largura: larguraPorta, altura: alturaPorta, x: L * 0.072, y: yPorta },
    direito: { largura: larguraPorta, altura: alturaPorta, x: L * 0.928, y: yPorta },
  };
}

function recortar(ctx, texto, largura) {
  if (ctx.measureText(texto).width <= largura) return texto;
  let corte = texto;
  while (corte.length > 4 && ctx.measureText(corte + '…').width > largura) {
    corte = corte.slice(0, -1);
  }
  return corte + '…';
}

/**
 * Quebra o texto em até `maxLinhas` linhas que caibam em `largura`.
 *
 * A última linha ainda é recortada com reticências se nem assim couber — é
 * melhor perder o fim de uma frase comprida do que escrever por cima do
 * mostrador. Quebra por palavra: cortar no meio de uma palavra numa ordem do
 * examinador atrapalha mais do que ajuda.
 */
function quebrar(ctx, texto, largura, maxLinhas = 2) {
  if (maxLinhas <= 1) return [recortar(ctx, texto, largura)];
  const palavras = String(texto).split(' ').filter(Boolean);
  const linhas = [];
  let atual = '';
  let i = 0;
  while (i < palavras.length) {
    const tentativa = atual ? `${atual} ${palavras[i]}` : palavras[i];
    if (atual && ctx.measureText(tentativa).width > largura) {
      linhas.push(atual);
      atual = '';
      // Fechou a penúltima: o que sobrou vai inteiro para a última linha.
      if (linhas.length === maxLinhas - 1) {
        linhas.push(recortar(ctx, palavras.slice(i).join(' '), largura));
        return linhas;
      }
      continue;
    }
    atual = tentativa;
    i++;
  }
  if (atual) linhas.push(atual);
  return linhas.length ? linhas : [''];
}

export { FONTE, corTexto, formatarDinheiro, misturar };
