let currentStep = 1;
const totalSteps = 9;
const ETAPAS_VISIVEIS = [1, 2, 3, 4, 6, 7, 8, 9]; // a etapa 5 (revisão repetida) é pulada

let dataIndefinida = false;

// Lead: uma sessão = um ID
const leadId = (() => {
  try {
    const salvo = JSON.parse(localStorage.getItem('orcamentoRascunho') || 'null');
    if (salvo && salvo.leadId && Date.now() - salvo.salvoEm < 6 * 60 * 60 * 1000) {
      return salvo.leadId;
    }
  } catch (erro) {
    // sem armazenamento: segue com um ID novo
  }
  return `L${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
})();
let etapaMaximaEnviada = 2;

function enviarLead(etapa) {
  const nome = document.getElementById('nome').value.trim();
  const telefone = document.getElementById('telefone').value.trim();

  if (!nome || !telefone) {
    return;
  }

  fetch(URL_APPS_SCRIPT, {
    method: 'POST',
    keepalive: true,
    body: JSON.stringify({
      tipo: 'lead',
      leadId,
      cliente: nome,
      telefone,
      etapa,
      ...marcaTeste(), // NOVO 02/12
    }),
  }).catch((erro) => {
    console.error('Erro ao registrar lead:', erro);
  });
}

const ENDERECO_BASE =
  'Praça da Paz Celestial, Bairro da Paz, Salvador, BA, Brasil';

// Substitua pela sua chave real. Não publique este arquivo com a chave preenchida.
const GOOGLE_MAPS_API_KEY = 'AIzaSyCVOtyZSUV_1bme-3nJd7fepUKCrLDPnkg';

// Visita: origem do clique (Google Ads) e ações da primeira tela
const parametrosUrl = new URLSearchParams(window.location.search);

// NOVO 02/12 (s1-04): aparelho de teste.
// Abrir o site UMA vez com ?teste=1 marca este celular/computador como "de teste"
// (fica guardado no navegador). Daí em diante, neste aparelho: visitas não vão
// para a planilha, conversão do Google Ads não dispara e orçamentos vão marcados
// como teste. Para desmarcar: abrir com ?teste=0.
const MODO_TESTE = (() => {
  const pedido = parametrosUrl.get('teste');
  try {
    if (pedido === '1') localStorage.setItem('aparelhoTeste', '1');
    if (pedido === '0') localStorage.removeItem('aparelhoTeste');
    return localStorage.getItem('aparelhoTeste') === '1';
  } catch (erro) {
    return pedido === '1'; // navegador sem armazenamento: vale só para esta página
  }
})();

// campo extra que vai junto nos envios para a planilha quando é teste
function marcaTeste() {
  return MODO_TESTE ? { teste: true } : {};
}

// aviso pequeno no canto da tela para você saber que está em modo teste
if (MODO_TESTE) {
  const mostrarAvisoTeste = () => {
    const aviso = document.createElement('div');
    aviso.textContent = '🧪 modo teste';
    aviso.style.cssText =
      'position:fixed;left:8px;bottom:8px;z-index:9999;background:#e65100;color:#fff;' +
      'font:12px sans-serif;padding:4px 8px;border-radius:8px;opacity:.85;pointer-events:none;';
    document.body.appendChild(aviso);
  };
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', mostrarAvisoTeste);
  } else {
    mostrarAvisoTeste();
  }
}
let veiculoEscolhido = '';

const ROTULOS_VEICULO = {
  mudanca: 'Móveis, eletros ou mudança',
  obra: 'Material de obra ou entulho',
  bau: 'Preciso de carro fechado (baú)',
  outro: 'Outro ou não sei',
};

// Google Ads: conversão "orçamento aceito" (a ação criada no Ads como "Contato Whatsapp").
// Dispara só quando o cliente aceita o valor, com ou sem desconto.
const CONVERSAO_ORCAMENTO_ACEITO = 'AW-18011704232/ojZUCO3PiZYdEKiX04xD';

function registrarConversaoOrcamentoAceito() {
  if (MODO_TESTE) {
    return; // NOVO 02/12: teste não conta conversão no Google Ads
  }
  try {
    if (typeof gtag !== 'function') {
      return;
    }
    gtag('event', 'conversion', { send_to: CONVERSAO_ORCAMENTO_ACEITO });
  } catch (erro) {
    console.error('Erro ao registrar conversão:', erro);
  }
}

// NOVO s2-01: Google Analytics 4 (GA4).
// Cada passo do cliente vira um "evento" no GA4. Assim dá para ver em que etapa
// as pessoas desistem. O ID do GA4 fica no index.html (window.GA4_ID).
// send_to manda só para o GA4 (o Google Ads continua recebendo só a conversão).
// Nomes usam o número que o cliente VÊ na tela ("Etapa X de 8").
const EVENTOS_ETAPA_GA4 = {
  2: 'etapa2_contato',
  3: 'etapa3_data',
  4: 'etapa4_endereco',
  6: 'etapa5_itens',
  7: 'etapa6_acesso',
  8: 'etapa7_revisao',
  9: 'etapa8_estimativa',
};
const etapasAvisadasGA4 = new Set(); // cada etapa conta 1 vez por visita

function eventoGA4(nome, parametros = {}) {
  try {
    if (typeof gtag !== 'function' || !window.GA4_ID) {
      return;
    }
    // MUDOU s2-01b: aparelho de teste vai marcado em cada evento (interno + debug)
    const marcaTesteGA4 = MODO_TESTE ? { traffic_type: 'internal', debug_mode: true } : {};
    gtag('event', nome, { ...parametros, ...marcaTesteGA4, send_to: window.GA4_ID });
  } catch (erro) {
    console.error('Erro ao avisar o GA4:', erro);
  }
}

function dadosBaseVisita() {
  const ehCelular = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

  return {
    campanha: parametrosUrl.get('campanha') || '',
    anuncio: parametrosUrl.get('anuncio') || '',
    palavra: parametrosUrl.get('palavra') || '',
    gclid: parametrosUrl.get('gclid') || '',
    dispositivo: ehCelular ? 'celular' : 'computador',
  };
}

function enviarVisita(extra = {}) {
  if (MODO_TESTE) {
    return; // acessos de teste não entram na planilha (MUDOU 02/12: vale para o aparelho de teste)
  }

  fetch(URL_APPS_SCRIPT, {
    method: 'POST',
    keepalive: true,
    body: JSON.stringify({
      tipo: 'visita',
      sessaoId: leadId,
      ...dadosBaseVisita(),
      ...extra,
    }),
  }).catch((erro) => {
    console.error('Erro ao registrar visita:', erro);
  });
}

window.addEventListener('load', () => {
  const ehCelular = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

  enviarVisita({
    campanha: parametrosUrl.get('campanha') || '',
    anuncio: parametrosUrl.get('anuncio') || '',
    palavra: parametrosUrl.get('palavra') || '',
    gclid: parametrosUrl.get('gclid') || '',
    dispositivo: ehCelular ? 'celular' : 'computador',
  });
});

function escolherVeiculo(codigo, botao) {
  veiculoEscolhido = codigo;

  document
    .querySelectorAll('#opcoes-veiculo .option-button')
    .forEach((b) => b.classList.remove('selected'));

  botao.classList.add('selected');
  enviarVisita({ veiculo: ROTULOS_VEICULO[codigo] });
  eventoGA4('escolheu_tipo', { tipo_frete: codigo }); // NOVO s2-01
}

function iniciarCalculadora() {
  enviarVisita({ campo: 'calculadora' });
  eventoGA4('calc_iniciar'); // NOVO s2-01
  nextStep();
}

function falarNoWhatsAppAgora() {
  enviarVisita({ campo: 'whatsapp' });
  eventoGA4('whats_direto'); // NOVO s2-01

  const tipo = veiculoEscolhido
    ? ` Preciso de: ${ROTULOS_VEICULO[veiculoEscolhido]}.`
    : '';

  abrirWhatsApp(`Olá! Vim pelo site e preciso de um frete.${tipo}`);
}

function showStep(step) {
  document.querySelectorAll('.step').forEach((elemento) => {
    elemento.classList.remove('active');
  });

  const etapaAtual = document.getElementById(`step-${step}`);

  if (etapaAtual) {
    etapaAtual.classList.add('active');
  }

  const posicao = ETAPAS_VISIVEIS.indexOf(step) + 1;
  const progresso = (posicao / ETAPAS_VISIVEIS.length) * 100;

  document.getElementById('progress-fill').style.width = `${progresso}%`;

  document.getElementById('step-indicator').innerText =
    `Etapa ${posicao} de ${ETAPAS_VISIVEIS.length}`;

  currentStep = step;

  // NOVO ex-03: sinais de saída só na etapa 2 normal
  if (step === 2 && !modoContatoFinal) {
    iniciarTimerParadoEtapa2();
    armarVoltarCelular();
  } else {
    pararTimerParadoEtapa2();
  }

  // NOVO s2-01: avisa o GA4 a primeira vez que o cliente chega em cada etapa
  if (EVENTOS_ETAPA_GA4[step] && !etapasAvisadasGA4.has(step)) {
    etapasAvisadasGA4.add(step);
    eventoGA4(EVENTOS_ETAPA_GA4[step]);
  }

  if (step !== 9) {
    pararTimerInatividade();
  }

  if (step >= 3 && step > etapaMaximaEnviada) {
    etapaMaximaEnviada = step;
    enviarLead(step);
  }

  window.scrollTo({
    top: 0,
    behavior: 'smooth',
  });
}

function nextStep() {
  const i = ETAPAS_VISIVEIS.indexOf(currentStep);

  if (i >= 0 && i < ETAPAS_VISIVEIS.length - 1) {
    showStep(ETAPAS_VISIVEIS[i + 1]);
  }
}

function prevStep() {
  // NOVO ex-03: no "último passo" (contato no final), Voltar volta para a revisão
  if (modoContatoFinal && currentStep === 2) {
    sairModoContatoFinal();
    showStep(8);
    return;
  }

  // NOVO ex-03: tocou em Voltar na etapa 2 sem informar o WhatsApp
  if (ofertaSaidaPodeAparecer()) {
    mostrarOfertaSaida('voltar_site', voltarUmaEtapa);
    return;
  }

  voltarUmaEtapa();
}

function voltarUmaEtapa() {
  const i = ETAPAS_VISIVEIS.indexOf(currentStep);

  if (i > 0) {
    showStep(ETAPAS_VISIVEIS[i - 1]);
  }
}

function irParaEtapa(numeroDaEtapa) {
  showStep(numeroDaEtapa);
}

function validarEtapa2() {
  const nome = document.getElementById('nome').value.trim();
  const telefone = document.getElementById('telefone').value.trim();

  if (nome === '') {
    alert('Digite seu nome antes de continuar.');
    document.getElementById('nome').focus();
    return;
  }

  if (telefone === '') {
    alert('Digite seu número de WhatsApp antes de continuar.');
    document.getElementById('telefone').focus();
    return;
  }

  // NOVO ex-03: quem deixou o contato para o final vai direto para o preço
  if (modoContatoFinal) {
    sairModoContatoFinal();
    eventoGA4('contato_final_ok');
    continuarDaRevisao();
    return;
  }

  nextStep();
}

// NOVO ex-03: contato no final, só para quem está saindo.
// Quem dá sinal de que vai embora na etapa 2 sem informar o WhatsApp recebe
// a oferta de montar o frete primeiro e informar o contato só no último
// passo, antes de ver o preço. Quem preenche e segue nunca vê a oferta.
let modoContatoFinal = false;

const TEXTOS_CONTATO = {
  normal: {
    titulo: 'Para onde mando seu orçamento?',
    sub:
      'Uso seu nome e WhatsApp só para te mandar o orçamento e tirar ' +
      'dúvidas. Não faço ligações: o orçamento vem só pelo WhatsApp.',
    botao: 'Continuar',
  },
  final: {
    titulo: 'Último passo: para onde mando seu orçamento?',
    sub:
      'Falta só isso para ver o seu preço e receber o orçamento no ' +
      'WhatsApp. Não faço ligações.',
    botao: 'Ver meu preço',
  },
};

function aplicarTextosContato(modo) {
  const t = TEXTOS_CONTATO[modo];
  document.getElementById('contato-titulo').textContent = t.titulo;
  document.getElementById('contato-sub').textContent = t.sub;
  document.getElementById('btn-contato').textContent = t.botao;
}

function contatoPreenchido() {
  return (
    document.getElementById('nome').value.trim() !== '' &&
    document.getElementById('telefone').value.trim() !== ''
  );
}

function pularContato() {
  eventoGA4('contato_pulou');
  nextStep();
}

function mostrarContatoFinal() {
  modoContatoFinal = true;
  aplicarTextosContato('final');
  showStep(2);

  // a etapa 2 aqui é o último passo, não a "Etapa 2 de 8"
  document.getElementById('step-indicator').innerText = 'Último passo';
  document.getElementById('progress-fill').style.width = '95%';

  eventoGA4('contato_final_visto');
  document.getElementById(
    document.getElementById('nome').value.trim() ? 'telefone' : 'nome',
  ).focus();
}

function sairModoContatoFinal() {
  modoContatoFinal = false;
  aplicarTextosContato('normal');
}

// NOVO ex-03: sinais de saída na etapa 2 (a oferta aparece 1 vez por visita)
// 1) tocou em Voltar no site; 2) apertou o voltar do celular;
// 3) ficou 20 segundos sem digitar nada.
const SEGUNDOS_PARADO_ETAPA2 = 20;
let ofertaSaidaMostrada = false;
let acaoDepoisDaRecusa = null;
let timerParadoEtapa2 = null;
let voltarCelularArmado = false;

function ofertaSaidaPodeAparecer() {
  return (
    currentStep === 2 &&
    !modoContatoFinal &&
    !ofertaSaidaMostrada &&
    document.getElementById('telefone').value.trim() === ''
  );
}

function mostrarOfertaSaida(gatilho, depoisDaRecusa) {
  ofertaSaidaMostrada = true;
  acaoDepoisDaRecusa = depoisDaRecusa || null;
  pararTimerParadoEtapa2();
  document.getElementById('saida-oferta').hidden = false;
  eventoGA4('saida_oferta_vista', { gatilho });
}

function fecharOfertaSaida() {
  document.getElementById('saida-oferta').hidden = true;
}

function aceitarOfertaSaida() {
  fecharOfertaSaida();
  acaoDepoisDaRecusa = null;
  eventoGA4('saida_oferta_aceita');
  pularContato();
}

function recusarOfertaSaida() {
  fecharOfertaSaida();
  eventoGA4('saida_oferta_recusada');
  const acao = acaoDepoisDaRecusa;
  acaoDepoisDaRecusa = null;
  if (acao) acao(); // segue o que a pessoa ia fazer (voltar ou sair)
}

function iniciarTimerParadoEtapa2() {
  pararTimerParadoEtapa2();
  if (ofertaSaidaMostrada) return;
  timerParadoEtapa2 = setTimeout(() => {
    if (ofertaSaidaPodeAparecer()) mostrarOfertaSaida('parado');
  }, SEGUNDOS_PARADO_ETAPA2 * 1000);
}

function pararTimerParadoEtapa2() {
  clearTimeout(timerParadoEtapa2);
  timerParadoEtapa2 = null;
}

// Digitou algo na etapa 2: o relógio de "parado" recomeça
['nome', 'telefone'].forEach((id) => {
  const campo = document.getElementById(id);
  if (campo) {
    campo.addEventListener('input', () => {
      if (currentStep === 2 && !modoContatoFinal) iniciarTimerParadoEtapa2();
    });
  }
});

// Voltar do celular: guarda 1 toque extra no histórico ao entrar na etapa 2
function armarVoltarCelular() {
  if (voltarCelularArmado || ofertaSaidaMostrada) return;
  try {
    history.pushState({ ex03: true }, '');
    voltarCelularArmado = true;
  } catch (erro) {
    // navegador sem histórico: segue sem esse sinal
  }
}

window.addEventListener('popstate', () => {
  if (!voltarCelularArmado) return;
  voltarCelularArmado = false;

  if (ofertaSaidaPodeAparecer()) {
    mostrarOfertaSaida('voltar_celular', () => history.back());
  } else {
    history.back(); // em outra etapa: o voltar funciona como antes
  }
});

function selecionarDataIndefinida() {
  const campoData = document.getElementById('dataFrete');
  const botao = document.getElementById('btn-data-indefinida');
  const mensagem = document.getElementById('data-selecionada');

  dataIndefinida = !dataIndefinida;

  if (dataIndefinida) {
    campoData.value = '';
    campoData.disabled = true;

    botao.classList.add('selected');
    mensagem.innerText = 'Você informou que ainda não definiu a data.';
  } else {
    campoData.disabled = false;

    botao.classList.remove('selected');
    mensagem.innerText = '';
  }
}

function validarEtapa3() {
  const data = document.getElementById('dataFrete').value;

  if (data === '' && !dataIndefinida) {
    selecionarDataIndefinida(); // sem data escolhida = "ainda não defini"
  }

  nextStep();
}

let contadorParadas = 0;

function configurarBuscaCep(prefixo) {
  const campoCep = document.getElementById(`${prefixo}-cep`);
  const status = document.getElementById(`${prefixo}-status-cep`);

  if (!campoCep) return;

  campoCep.addEventListener('blur', () => buscarCep(prefixo));
  campoCep.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      buscarCep(prefixo);
    }
  });

  async function buscarCep() {
    const cep = campoCep.value.replace(/\D/g, '');

    if (!cep) {
      if (status) status.textContent = '';
      return;
    }

    if (cep.length !== 8) {
      if (status) status.textContent = 'Digite um CEP válido com 8 números.';
      return;
    }

    if (status) status.textContent = 'Consultando CEP...';

    try {
      const resposta = await fetch(`https://viacep.com.br/ws/${cep}/json/`);

      if (!resposta.ok) throw new Error('Falha na consulta');

      const dados = await resposta.json();

      if (dados.erro) {
        if (status)
          status.textContent =
            'CEP não encontrado. Confira ou preencha o bairro manualmente.';
        return;
      }

      const bairro = document.getElementById(`${prefixo}-bairro`);
      const cidade = document.getElementById(`${prefixo}-cidade`);
      const estado = document.getElementById(`${prefixo}-estado`);

      if (bairro && dados.bairro) bairro.value = dados.bairro;
      if (cidade && dados.localidade) cidade.value = dados.localidade;
      if (estado && dados.uf) estado.value = dados.uf;

      if (status) {
        status.textContent =
          'Bairro preenchido pelo CEP. Confira antes de continuar.';
      }
    } catch (erro) {
      console.error('Erro ao consultar ViaCEP:', erro);
      if (status)
        status.textContent =
          'Não foi possível consultar o CEP. Preencha o bairro manualmente.';
    }
  }
}

function configurarBuscaCepParada(numero) {
  configurarBuscaCep(`parada-${numero}`);
}

function adicionarParada() {
  contadorParadas += 1;

  const numero = contadorParadas;
  const parada = document.createElement('div');

  parada.className = 'parada-item';
  parada.dataset.parada = numero;

  parada.innerHTML = `
    <hr />
    <h3 class="section-subtitle">Parada ${numero}</h3>

    <label for="parada-${numero}-bairro">Bairro</label>
    <input
      type="text"
      id="parada-${numero}-bairro"
      placeholder="Ex.: Centro"
    />

    <label for="parada-${numero}-cidade">Cidade</label>
<input
  type="text"
  id="parada-${numero}-cidade"
  value="Salvador"
  placeholder="Ex.: Feira de Santana"
/>

<label for="parada-${numero}-estado">Estado (UF)</label>
<input
  type="text"
  id="parada-${numero}-estado"
  value="BA"
  maxlength="2"
  placeholder="Ex.: BA"
/>

    <button
      type="button"
      class="btn-secondary"
      onclick="removerParada(${numero})"
    >
      Remover parada ${numero}
    </button>
  `;

  document.getElementById('paradas-container').appendChild(parada);

  configurarBuscaCepParada(numero);
}

configurarBuscaCep('origem');
configurarBuscaCep('destino');

function removerParada(numero) {
  const parada = document.querySelector(
    `.parada-item[data-parada="${numero}"]`,
  );

  if (parada) {
    parada.remove();
  }
}

function obterEnderecosParadas() {
  return [...document.querySelectorAll('.parada-item')].map((parada) => {
    const numero = parada.dataset.parada;

    const bairro = document
      .getElementById(`parada-${numero}-bairro`)
      .value.trim();

    const cidade = document
      .getElementById(`parada-${numero}-cidade`)
      .value.trim();
    const estado = document
      .getElementById(`parada-${numero}-estado`)
      .value.trim();

    return {
      numero,
      bairro,
      cidade,
      estado,
      endereco: [bairro, cidade, estado]
        .filter(Boolean)
        .join(' — '),
    };
  });
}

function montarEnderecoMaps(prefixo) {
  const bairro = document.getElementById(`${prefixo}-bairro`).value.trim();
  const cidade = document.getElementById(`${prefixo}-cidade`).value.trim();
  const estado = document.getElementById(`${prefixo}-estado`).value.trim();

  if (!bairro || !cidade || !estado) {
    return '';
  }

  return `${bairro}, ${cidade}, ${estado}, Brasil`;
}

function montarEnderecoParadaMaps(parada) {
  if (!parada.bairro || !parada.cidade || !parada.estado) {
    return '';
  }

  return `${parada.bairro}, ${parada.cidade}, ${parada.estado}, Brasil`;
}

async function calcularRotaAutomatica() {
  const statusEl = document.getElementById('status-rota-maps');
  const botaoCalcular = document.getElementById('btn-calcular-estimativa');

  if (botaoCalcular) {
    botaoCalcular.disabled = true;
  }

  const origemEndereco = montarEnderecoMaps('origem');
  const destinoEndereco = montarEnderecoMaps('destino');

  if (!origemEndereco || !destinoEndereco) {
    if (statusEl) {
      statusEl.textContent =
        'Endereços incompletos. Volte à Etapa 4 e confira os campos.';
    }
    return;
  }

  const paradas = obterEnderecosParadas();

  const enderecosParadas = paradas
    .map((parada) => montarEnderecoParadaMaps(parada))
    .filter(Boolean);

  const intermediates = [
    { address: origemEndereco },
    ...enderecosParadas.map((endereco) => ({ address: endereco })),
    { address: destinoEndereco },
  ];

  const corpoRequisicao = {
    origin: { address: ENDERECO_BASE },
    destination: { address: ENDERECO_BASE },
    intermediates,
    travelMode: 'DRIVE',
    routingPreference: 'TRAFFIC_AWARE',
    units: 'METRIC',
  };

  if (statusEl) {
    statusEl.textContent = 'Calculando a rota, aguarde um instante...';
  }

  try {
    const resposta = await fetch(
      'https://routes.googleapis.com/directions/v2:computeRoutes',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': GOOGLE_MAPS_API_KEY,
          'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters',
        },
        body: JSON.stringify(corpoRequisicao),
      },
    );

    if (!resposta.ok) {
      const detalhe = await resposta.text();
      console.error('Erro Routes API:', resposta.status, detalhe);
      throw new Error(`Erro Routes API ${resposta.status}: ${detalhe}`);
    }

    const dados = await resposta.json();

    if (!dados.routes || dados.routes.length === 0) {
      throw new Error('Nenhuma rota encontrada.');
    }

    const rota = dados.routes[0];
    const distanciaKm = rota.distanceMeters / 1000;
    const duracaoSegundos = parseInt(rota.duration.replace('s', ''), 10);
    const duracaoMinutos = Math.round(duracaoSegundos / 60);

    document.getElementById('distancia-total').value = distanciaKm.toFixed(1);
    document.getElementById('tempo-percurso').value = duracaoMinutos;

    if (statusEl) {
      statusEl.textContent = 'Rota calculada. Você já pode continuar.';
    }

    if (botaoCalcular) {
      botaoCalcular.disabled = false;
    }
  } catch (erro) {
    console.error('Falha ao calcular a rota:', erro);

    if (statusEl) {
      statusEl.textContent =
        'Não foi possível calcular a rota. Abra o console do navegador para ver o erro detalhado.';
    }
  } finally {
    if (botaoCalcular) {
      botaoCalcular.disabled = false;
    }
  }
}

function validarEtapa4() {
  const camposObrigatorios = [
    ['origem-bairro', 'Informe o bairro de saída.'],
    ['origem-cidade', 'Informe a cidade de saída.'],
    ['destino-bairro', 'Informe o bairro de destino.'],
    ['destino-cidade', 'Informe a cidade de destino.'],
  ];

  for (const [id, mensagem] of camposObrigatorios) {
    const campo = document.getElementById(id);

    if (campo.value.trim() === '') {
      alert(mensagem);
      campo.focus();
      return;
    }
  }

  const paradas = obterEnderecosParadas();

  for (const parada of paradas) {
    if (!parada.bairro || !parada.cidade) {
      alert(
        `Preencha o bairro e a cidade da parada ${parada.numero}, ou remova essa parada.`,
      );

      document
        .getElementById(
          `parada-${parada.numero}-${parada.bairro ? 'cidade' : 'bairro'}`,
        )
        .focus();

      return;
    }
  }

  preencherResumo();
  nextStep();
}

function formatarData(data) {
  const partes = data.split('-');

  if (partes.length !== 3) {
    return data;
  }

  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function preencherResumo() {
  const nome = document.getElementById('nome').value;
  const telefone = document.getElementById('telefone').value;
  const data = document.getElementById('dataFrete').value;

  document.getElementById('resumo-cliente').innerText = contatoPreenchido()
    ? `${nome} — WhatsApp: ${telefone}`
    : 'Você informa no último passo'; // NOVO ex-03

  if (dataIndefinida) {
    document.getElementById('resumo-data').innerText =
      'Ainda não defini a data';
  } else {
    document.getElementById('resumo-data').innerText = formatarData(data);
  }

  const origemCompleta = montarEndereco('origem');
  const destinoCompleto = montarEndereco('destino');

  const textoParadas = obterEnderecosParadas()
    .map((parada, indice) => `Parada ${indice + 1}: ${parada.endereco}`)
    .join('\n');

  document.getElementById('resumo-locais').innerText =
    `Saída: ${origemCompleta}\n` +
    (textoParadas ? `${textoParadas}\n` : '') +
    `Destino: ${destinoCompleto}`;
}

const itensCatalogo = {
  sala: [
    'Sofá',
    'Rack',
    'TV',
    'Mesa',
    'Cadeira',
    'Estante',
    'Tapete',
    'Poltrona',
    'Painel',
    'Sapateira',
    'Caixas/sacolas',
  ],

  quarto: [
    'Cama',
    'Colchão',
    'Guarda-roupa montado',
    'Guarda-roupa desmontado',
    'Cômoda',
    'Criado-mudo',
    'Espelho',
    'Baú',
    'Cadeira de computador',
    'Escrivaninha',
    'Computador',
    'Caixas/sacolas',
    'Ventilador',
    'Ar Condicionado',
  ],

  cozinha: [
    'Geladeira',
    'Fogão',
    'Micro-ondas',
    'Mesa',
    'Cadeira',
    'Armário',
    'Botijão',
    'Air fryer',
    'Forno elétrico',
    'Freezer vertical',
    'Freezer horizontal',
    'Caixas/sacolas',
  ],

  'area-servico': [
    'Máquina de lavar',
    'Centrífuga',
    'Tanquinho',
    'Freezer',
    'Varal',
    'Cesto',
    'Caixas/sacolas',
  ],

  banheiro: ['Armário', 'Espelho', 'Box', 'Acessórios', 'Caixas/sacolas'],

  garagem: [
    'Bicicleta',
    'Ferramentas',
    'Pneus',
    'Motor',
    'Escada',
    'Caixas/sacolas',
  ],

  escritorio: [
    'Mesa de escritório',
    'Cadeira de escritório',
    'Computador',
    'Impressora',
    'Arquivo',
    'Estante',
    'Armário',
    'Gaveteiro',
    'Caixas/sacolas',
  ],

  loja: [
    'Expositor',
    'Balcão',
    'Prateleira',
    'Manequim',
    'Vitrine',
    'Arara',
    'Caixa registradora',
    'Mercadorias em caixas',
    'Palete',
    'Mesas',
    'Cadeiras',
    'Caixas/sacolas',
  ],

  construcao: [
    'Caixa de piso de 30 kg',
    'Caixa de piso de 45 kg',
    'Saco de argamassa',
    'Saco de cimento',
    'Saco de areia',
    'Tijolos',
    'Palete (ex.: 500 tijolos ou blocos)',
    'Telha de barro',
    'Telha de concreto',
    'Telha Eternit',
    'Telha de zinco',
    'Telha plástica',
    'Calha de zinco',
    'Calha plástica',
    'Vergalhão',
    'Cano PVC',
    'Tinta',
    'Rejunte',
    'Massa corrida',
    'Gesso',
    'Blocos',
    'Madeira',
    'Porta',
    'Janela',
    'Ferramentas',
  ],

  descarte: [
    'Saco de entulho pequeno',
    'Saco de entulho médio',
    'Saco de entulho grande',
    'Restos de obra — volume pequeno',
    'Restos de obra — volume médio',
    'Restos de obra — volume alto',
    'Móvel para descarte',
    'Eletrodoméstico para descarte',
    'Madeira',
    'Papelão',
    'Metal',
    'Materiais misturados',
  ],

  especiais: [
    'Animal pequeno',
    'Animal médio',
    'Animal grande',
    'Planta pequena',
    'Planta média',
    'Planta grande',
    'Vidro',
    'Espelho grande',
    'Instrumento musical',
    'Objeto frágil',
    'Objeto com óleo',
    'Objeto com tinta',
  ],
};

const itensSelecionados = {};

const categoriaPesoItens = {
  // Leves — 1 minuto
  Cadeira: 'leve',
  Tapete: 'leve',
  Ventilador: 'leve',
  'Forno elétrico': 'leve',
  'Caixas/sacolas': 'leve',
  'Criado-mudo': 'leve',
  Espelho: 'leve',
  Computador: 'leve',
  'Micro-ondas': 'leve',
  Sapateira: 'leve',
  Acessórios: 'leve',
  Cesto: 'leve',
  'Produtos de limpeza': 'leve',
  Varal: 'leve',
  Ferramentas: 'leve',
  Gaveteiro: 'leve',
  'Caixa registradora': 'leve',
  Arara: 'leve',
  Manequim: 'leve',
  'Saco de argamassa': 'leve',
  Rejunte: 'leve',
  Tinta: 'leve',
  'Massa corrida': 'leve',
  Gesso: 'leve',
  'Cano PVC': 'leve',
  Vergalhão: 'leve',
  'Calha plástica': 'leve',
  'Calha de zinco': 'leve',
  'Telha plástica': 'leve',
  'Telha de zinco': 'leve',
  'Telha Eternit': 'leve',
  'Saco de entulho pequeno': 'leve',
  'Saco de entulho médio': 'leve',
  'Saco de entulho grande': 'leve',
  Papelão: 'leve',
  Metal: 'leve',
  'Materiais misturados': 'leve',
  'Animal pequeno': 'leve',
  'Planta pequena': 'leve',
  Vidro: 'leve',
  'Objeto frágil': 'leve',
  'Objeto com óleo': 'leve',
  'Objeto com tinta': 'leve',
  'Instrumento musical': 'leve',
  'Air fryer': 'leve',

  // Médios — 4 minutos
  TV: 'medio',
  Poltrona: 'medio',
  Botijão: 'medio',
  Tanquinho: 'medio',
  'Saco de cimento': 'medio',
  'Saco de areia': 'medio',
  Mesa: 'medio',
  Fogão: 'medio',
  Rack: 'medio',
  Painel: 'medio',
  Colchão: 'medio',
  Cama: 'medio',
  Baú: 'medio',
  Escrivaninha: 'medio',
  'Máquina de lavar': 'medio',
  Box: 'medio',
  Armário: 'medio',
  'Cadeira de computador': 'medio',
  'Cadeira de escritório': 'medio',
  'Mesa de escritório': 'medio',
  Impressora: 'medio',
  Arquivo: 'medio',
  Estante: 'medio',
  'Caixa de piso de 30 kg': 'medio',
  'Freezer vertical': 'medio',
  'Freezer horizontal': 'medio',
  Bicicleta: 'medio',
  Pneus: 'medio',
  Motor: 'medio',
  Escada: 'medio',
  Expositor: 'medio',
  Balcão: 'medio',
  Prateleira: 'medio',
  Vitrine: 'medio',
  Palete: 'medio',
  Porta: 'medio',
  Janela: 'medio',
  Madeira: 'medio',
  Blocos: 'medio',
  'Telha de barro': 'medio',
  'Telha de concreto': 'medio',
  'Restos de obra — volume pequeno': 'medio',
  'Restos de obra — volume médio': 'medio',
  'Móvel para descarte': 'medio',
  'Eletrodoméstico para descarte': 'medio',
  'Animal médio': 'medio',
  'Planta média': 'medio',
  'Espelho grande': 'medio',
  'Mercadorias em caixas': 'medio',
  Mesas: 'medio',
  Cadeiras: 'medio',

  // Pesados — 8 minutos
  Sofá: 'pesado',
  Geladeira: 'pesado',
  'Guarda-roupa montado': 'pesado',
  'Guarda-roupa desmontado': 'pesado',
  Cômoda: 'pesado',
  Freezer: 'pesado',
  'Caixa de piso de 45 kg': 'pesado',
  Tijolos: 'medio',
  'Palete (ex.: 500 tijolos ou blocos)': 'pesado',
  'Restos de obra — volume alto': 'pesado',
  'Animal grande': 'pesado',
  'Planta grande': 'pesado',
  'Ar Condicionado': 'pesado',
  Centrífuga: 'pesado',

  // Extra pesados — 16 minutos (cadastrar conforme necessidade)
};

// MUDOU s2-09: os botões − e + funcionam na lista da categoria E no resultado
// da busca, e atualizam o número do item nas duas listas ao mesmo tempo.
['catalogo-itens', 'resultado-busca'].forEach((idLista) => {
  document.getElementById(idLista).addEventListener('click', (evento) => {
    const botao = evento.target.closest('.quantity-button');

    if (!botao) {
      return;
    }

    const nomeItem = botao.getAttribute('data-item');
    const variacao = parseInt(botao.getAttribute('data-variacao'), 10);

    alterarQuantidade(nomeItem, variacao);

    const idSpan = `qtd-${criarIdSeguro(nomeItem)}`;
    document.querySelectorAll(`[id="${idSpan}"]`).forEach((spanQuantidade) => {
      spanQuantidade.innerText = itensSelecionados[nomeItem] || 0;
    });

    atualizarListaSelecionados();
  });
});

function continuarParaItens() {
  showStep(6);
}

function mostrarCategoria(categoria) {
  const catalogo = document.getElementById('catalogo-itens');
  const itens = itensCatalogo[categoria];

  if (!itens) {
    catalogo.innerHTML = `
      <p class="error-message">
        Não foi possível carregar essa categoria.
      </p>
    `;
    return;
  }

  catalogo.innerHTML = '';

  const botaoMudarCategoria = document.createElement('button');
  botaoMudarCategoria.type = 'button';
  botaoMudarCategoria.className = 'floating-category-button';
  botaoMudarCategoria.textContent = 'Mudar categoria';

  botaoMudarCategoria.addEventListener('click', () => {
    document.querySelector('.category-grid').scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  });

  catalogo.appendChild(botaoMudarCategoria);

  itens.forEach((nomeItem) => {
    catalogo.appendChild(montarCardItem(nomeItem)); // MUDOU s2-09: card em função própria
  });

  catalogo.scrollIntoView({
    behavior: 'smooth',
    block: 'start',
  });
}

// NOVO s2-09: monta o cartão de um item (nome + botões − e +).
// Usado na lista da categoria e no resultado da busca.
function montarCardItem(nomeItem) {
  const quantidadeAtual = itensSelecionados[nomeItem] || 0;

  const itemElement = document.createElement('div');
  itemElement.className = 'item-card';

  const idSpan = `qtd-${criarIdSeguro(nomeItem)}`;

  itemElement.innerHTML = `
    <span class="item-name">${nomeItem}</span>

    <div class="quantity-controls">
      <button
        type="button"
        class="quantity-button"
        data-item="${nomeItem}"
        data-variacao="-1"
        aria-label="Diminuir ${nomeItem}"
      >
        −
      </button>

      <span id="${idSpan}">${quantidadeAtual}</span>

      <button
        type="button"
        class="quantity-button"
        data-item="${nomeItem}"
        data-variacao="1"
        aria-label="Aumentar ${nomeItem}"
      >
        +
      </button>
    </div>
  `;

  return itemElement;
}

// NOVO s2-09: busca de itens pelo nome, em todas as categorias.
// Ignora acentos e maiúsculas ("sofa" acha "Sofá"). A partir de 2 letras.
function textoSemAcento(texto) {
  return String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

// lista única com todos os itens (o mesmo item pode estar em 2 categorias)
const TODOS_OS_ITENS = [...new Set(Object.values(itensCatalogo).flat())].sort(
  (a, b) => a.localeCompare(b, 'pt-BR'),
);

let timerBuscaGA4 = null;
let ultimaBuscaAvisada = '';

function buscarItem(textoDigitado) {
  const catalogo = document.getElementById('resultado-busca');
  const termo = textoSemAcento(textoDigitado);

  if (termo.length < 2) {
    catalogo.innerHTML = '';
    return;
  }

  const achados = TODOS_OS_ITENS.filter((nomeItem) =>
    textoSemAcento(nomeItem).includes(termo),
  );

  catalogo.innerHTML = '';

  if (achados.length === 0) {
    const aviso = document.createElement('div');
    aviso.className = 'busca-sem-resultado';
    // MUDOU s2-10: botão que já escreve o nome do item nas observações
    aviso.innerHTML = `
      <p>Não achamos <strong></strong> na lista.</p>
      <p>Escolha um item <strong>parecido em tamanho e peso</strong> e deixe o
      nome real nas observações.</p>
      <button type="button" class="btn-primary busca-anotar"></button>
      <button type="button" class="btn-secondary" onclick="abrirModalItem()">
        Como escolher um item parecido
      </button>
    `;
    const nomeDigitado = String(textoDigitado).trim();
    aviso.querySelector('p strong').textContent = nomeDigitado;
    const botaoAnotar = aviso.querySelector('.busca-anotar');
    botaoAnotar.textContent = `Adicionar "${nomeDigitado}" nas observações`;
    botaoAnotar.addEventListener('click', () => anotarItemNasObservacoes(nomeDigitado, botaoAnotar));
    catalogo.appendChild(aviso);
  } else {
    achados.forEach((nomeItem) => catalogo.appendChild(montarCardItem(nomeItem)));
  }

  // GA4: avisa o que foi buscado quando a pessoa para de digitar (1,5 s).
  // Serve para saber quais itens faltam na lista.
  clearTimeout(timerBuscaGA4);
  timerBuscaGA4 = setTimeout(() => {
    if (termo === ultimaBuscaAvisada) return;
    ultimaBuscaAvisada = termo;
    eventoGA4('busca_item', {
      termo: termo.slice(0, 40),
      achou: achados.length > 0 ? 'sim' : 'nao',
    });
    if (achados.length === 0) enviarItemSugerido(textoDigitado); // NOVO s2-10
  }, 1500);
}

// NOVO s2-10: busca sem resultado vai para a aba "Itens sugeridos" da planilha.
// Só a partir de 3 letras e 1 vez por item em cada visita.
const itensSugeridosEnviados = new Set();

function enviarItemSugerido(textoDigitado) {
  const item = String(textoDigitado).trim().slice(0, 60);
  const chave = textoSemAcento(item);
  if (chave.length < 3 || itensSugeridosEnviados.has(chave)) return;
  itensSugeridosEnviados.add(chave);

  fetch(URL_APPS_SCRIPT, {
    method: 'POST',
    keepalive: true,
    body: JSON.stringify({
      tipo: 'item_sugerido',
      sessaoId: leadId,
      item,
      ...marcaTeste(),
    }),
  }).catch((erro) => {
    console.error('Erro ao registrar item sugerido:', erro);
  });
}

// NOVO s2-10: escreve o nome do item nas observações (sem repetir)
function anotarItemNasObservacoes(nomeItem, botao) {
  const campo = document.getElementById('observacoes-itens');
  const atual = campo.value.trim();
  const jaTem = textoSemAcento(atual).includes(textoSemAcento(nomeItem));

  if (!jaTem) {
    campo.value = atual ? `${atual}; ${nomeItem}` : nomeItem;
    campo.dispatchEvent(new Event('input', { bubbles: true })); // guarda no rascunho
  }

  enviarItemSugerido(nomeItem);
  eventoGA4('item_anotado', { termo: textoSemAcento(nomeItem).slice(0, 40) });

  botao.textContent = '✓ Anotado nas observações';
  botao.disabled = true;
}

function criarIdSeguro(texto) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '-')
    .toLowerCase();
}

function alterarQuantidade(nomeItem, variacao) {
  const quantidadeAtual = itensSelecionados[nomeItem] || 0;
  const novaQuantidade = quantidadeAtual + variacao;

  if (novaQuantidade <= 0) {
    delete itensSelecionados[nomeItem];
  } else {
    itensSelecionados[nomeItem] = novaQuantidade;
  }

  const idQuantidade = `quantidade-${criarIdSeguro(nomeItem)}`;
  const elementoQuantidade = document.getElementById(idQuantidade);

  if (elementoQuantidade) {
    elementoQuantidade.innerText = itensSelecionados[nomeItem] || 0;
  }

  atualizarListaSelecionados();
}

function atualizarListaSelecionados() {
  const lista = document.getElementById('lista-itens-selecionados');
  const nomesItens = Object.keys(itensSelecionados);

  if (nomesItens.length === 0) {
    lista.innerHTML = `
      <p class="empty-message">
        Nenhum item selecionado ainda.
      </p>
    `;
    return;
  }

  lista.innerHTML = '';

  nomesItens.forEach((nomeItem) => {
    const quantidade = itensSelecionados[nomeItem];

    const item = document.createElement('div');
    item.className = 'selected-item-row';

    item.innerHTML = `
      <span>${nomeItem}</span>
      <strong>${quantidade}x</strong>
    `;

    lista.appendChild(item);
  });
}

function validarEtapa6() {
  const quantidadeItens = Object.keys(itensSelecionados).length;

  if (quantidadeItens === 0) {
    alert('Selecione pelo menos um item para continuar.');
    return;
  }

  showStep(7);
}

function validarEtapa7() {
  const camposObrigatorios = [
    ['acesso-origem', 'Selecione o acesso no local de saída.'],
    ['escada-origem', 'Informe a escada ou elevador na saída.'],
    ['acesso-destino', 'Selecione o acesso no local de destino.'],
    ['escada-destino', 'Informe a escada ou elevador no destino.'],
    ['ajudantes', 'Selecione se o serviço será com ou sem ajudantes.'],
  ];

  for (const [id, mensagem] of camposObrigatorios) {
    const campo = document.getElementById(id);

    if (!campo.value) {
      alert(mensagem);
      campo.focus();
      return;
    }
  }

  const andaresSaida = Number(document.getElementById('andares-origem').value || 0);
  const andaresDestino = Number(document.getElementById('andares-destino').value || 0);

  if (andaresSaida > 0 && document.getElementById('escada-origem').value === 'nao-se-aplica') {
    alert('Você informou andares na saída. Escolha o tipo de escada ou elevador.');
    document.getElementById('escada-origem').focus();
    return;
  }

  if (andaresDestino > 0 && document.getElementById('escada-destino').value === 'nao-se-aplica') {
    alert('Você informou andares no destino. Escolha o tipo de escada ou elevador.');
    document.getElementById('escada-destino').focus();
    return;
  }

  preencherRevisaoCompleta();
  showStep(8);
}

const seletorAjudantes = document.getElementById('ajudantes');
const textoUmAjudante = document.getElementById('texto-um-ajudante');
const textoSemAjudantes = document.getElementById('texto-sem-ajudantes');

if (seletorAjudantes) {
  seletorAjudantes.addEventListener('change', () => {
    const valor = seletorAjudantes.value;

    if (textoUmAjudante) {
      textoUmAjudante.hidden = valor !== '1';
    }

    if (textoSemAjudantes) {
      textoSemAjudantes.hidden = valor !== 'sem';
    }
  });
}

function obterTextoSelecionado(id) {
  const campo = document.getElementById(id);

  if (!campo || campo.selectedIndex < 0) {
    return 'Não informado';
  }

  return campo.options[campo.selectedIndex].text;
}

function montarEndereco(prefixo) {
  const bairro = document.getElementById(`${prefixo}-bairro`).value.trim();
  const cidade = document.getElementById(`${prefixo}-cidade`).value.trim();
  const estado = document.getElementById(`${prefixo}-estado`).value.trim();

  return [bairro, cidade, estado].filter(Boolean).join(' — ');
}

function preencherRevisaoCompleta() {
  const nome = document.getElementById('nome').value.trim();
  const telefone = document.getElementById('telefone').value.trim();
  const data = document.getElementById('dataFrete').value;

  document.getElementById('revisao-cliente').textContent = contatoPreenchido()
    ? `${nome} — WhatsApp: ${telefone}`
    : 'Você informa no último passo, antes de ver o preço'; // NOVO ex-03

  document.getElementById('revisao-data').textContent = dataIndefinida
    ? 'Ainda não defini a data'
    : formatarData(data);

  const textoParadas = obterEnderecosParadas()
    .map((parada, indice) => `Parada ${indice + 1}: ${parada.endereco}`)
    .join('\n');

  document.getElementById('revisao-enderecos').textContent =
    `Saída: ${montarEndereco('origem')}\n` +
    (textoParadas ? `${textoParadas}\n` : '') +
    `Destino: ${montarEndereco('destino')}`;

  const nomesItens = Object.keys(itensSelecionados);

  const textoItens = nomesItens.length
    ? nomesItens
        .map((nomeItem) => `${nomeItem}: ${itensSelecionados[nomeItem]}`)
        .join('\n')
    : 'Nenhum item selecionado';

  const observacoes = document.getElementById('observacoes-itens').value.trim();

  document.getElementById('revisao-itens').textContent = observacoes
    ? `${textoItens}\n\nObservações: ${observacoes}`
    : textoItens;

  const andaresOrigem = document.getElementById('andares-origem').value || '0';

  const andaresDestino =
    document.getElementById('andares-destino').value || '0';

  const valorAjudantes = document.getElementById('ajudantes').value;

  let textoAjudantes;

  if (valorAjudantes === 'com') {
    textoAjudantes = 'Com ajudantes';
  } else if (valorAjudantes === '1') {
    textoAjudantes =
      '1 ajudante apenas — se precisar de mais pessoas, ' +
      'deverá haver gente no local';
  } else {
    textoAjudantes = 'Sem ajudantes — apenas transporte do material';
  }

  document.getElementById('revisao-acesso').textContent =
    `Saída: ${obterTextoSelecionado('acesso-origem')}\n` +
    `Andares na saída: ${andaresOrigem}\n` +
    `Escada/elevador na saída: ${obterTextoSelecionado('escada-origem')}\n\n` +
    `Destino: ${obterTextoSelecionado('acesso-destino')}\n` +
    `Andares no destino: ${andaresDestino}\n` +
    `Escada/elevador no destino: ${obterTextoSelecionado('escada-destino')}\n\n` +
    textoAjudantes;
}

function continuarDaRevisao() {
  // NOVO ex-03: quem pulou o contato informa agora, antes de ver o preço
  if (!contatoPreenchido()) {
    mostrarContatoFinal();
    return;
  }

  showStep(9);
  calcularRotaAutomatica();
}

const TEMPO_POR_CATEGORIA = {
  leve: 0.7,
  medio: 4,
  pesado: 8,
  extraPesado: 16,
};

const ITENS_LEVES_POR_VIAGEM = 2; // uma pessoa leva 2 itens leves por viagem

// Itens com capacidade própria por viagem (quantas unidades uma pessoa leva de uma vez).
// Estes números são estimativas iniciais: ajuste conforme os fretes reais.
const ITENS_POR_VIAGEM = {
  Blocos: 4,
  Tijolos: 10,
  'Telha de barro': 6,
  'Telha de concreto': 4,
};
const VALOR_POR_KM = 1.77;
const VALOR_HORA_MOTORISTA = 35;
const VALOR_HORA_PROPRIETARIO = 40;
const VALOR_HORA_AJUDANTE = 20;
const MARGEM_NEGOCIACAO = 0.25;

function calcularEstimativa() {
  const distanciaKm = Number(document.getElementById('distancia-total').value);

  const tempoPercursoMinutos = Number(
    document.getElementById('tempo-percurso').value,
  );

  if (
    document.getElementById('distancia-total').value === '' ||
    !Number.isFinite(distanciaKm) ||
    distanciaKm < 0
  ) {
    alert('Informe uma distância válida em quilômetros.');
    document.getElementById('distancia-total').focus();
    return;
  }

  if (
    document.getElementById('tempo-percurso').value === '' ||
    !Number.isFinite(tempoPercursoMinutos) ||
    tempoPercursoMinutos < 0
  ) {
    alert('Informe um tempo de percurso válido em minutos.');
    document.getElementById('tempo-percurso').focus();
    return;
  }

  const nomesItens = Object.keys(itensSelecionados);

  if (nomesItens.length === 0) {
    alert('Nenhum item foi selecionado.');
    return;
  }

  const itensSemCategoria = nomesItens.filter(
    (nomeItem) => !categoriaPesoItens[nomeItem],
  );

  if (itensSemCategoria.length > 0) {
    alert(
      'Estes itens ainda não têm uma categoria de peso cadastrada:\n\n' +
        itensSemCategoria.join('\n'),
    );
    return;
  }

  const totalUnidades = nomesItens.reduce(
    (total, nomeItem) => total + Number(itensSelecionados[nomeItem] || 0),
    0,
  );

  const andaresOrigem = Number(
    document.getElementById('andares-origem').value || 0,
  );

  const andaresDestino = Number(
    document.getElementById('andares-destino').value || 0,
  );

  const totalAndares = andaresOrigem + andaresDestino;
  const valorEscolhaAjudantes = document.getElementById('ajudantes').value;

  let quantidadeAjudantes = 0;

  if (valorEscolhaAjudantes === 'sem') {
    quantidadeAjudantes = 0;
  } else if (valorEscolhaAjudantes === '1') {
    quantidadeAjudantes = 1;
  } else if (valorEscolhaAjudantes === 'com') {
    quantidadeAjudantes = totalUnidades >= 20 && totalAndares > 4 ? 3 : 2;
  } else {
    alert('Selecione a opção de ajudantes na Etapa 7.');
    return;
  }

  const tempoPorAcesso = {
    porta: 0,
    perto: 0.5,
    distante: 2,
    corredor: 1.5,
    fundo: 2,
  };

  const acessoOrigem = document.getElementById('acesso-origem').value;

  const acessoDestino = document.getElementById('acesso-destino').value;

  if (
    tempoPorAcesso[acessoOrigem] === undefined ||
    tempoPorAcesso[acessoDestino] === undefined
  ) {
    alert('Confira as opções de acesso na Etapa 7.');
    return;
  }

  const tipoEscadaOrigem = document.getElementById('escada-origem').value;

  const tipoEscadaDestino = document.getElementById('escada-destino').value;

  const minutosPorLance = {
    larga: 1.7,
    normal: 2,
    estreita: 2.5,
  };

  function calcularAcréscimoVertical(tipo, andares) {
    if (tipo === 'elevador') {
      return 1.5;
    }

    if (tipo === 'nao-se-aplica') {
      return 0;
    }

    if (minutosPorLance[tipo] !== undefined) {
      return minutosPorLance[tipo] * andares;
    }

    return null;
  }

  const acrescimoVerticalOrigem = calcularAcréscimoVertical(
    tipoEscadaOrigem,
    andaresOrigem,
  );

  const acrescimoVerticalDestino = calcularAcréscimoVertical(
    tipoEscadaDestino,
    andaresDestino,
  );

  if (acrescimoVerticalOrigem === null || acrescimoVerticalDestino === null) {
    alert('Confira as opções de escada ou elevador na Etapa 7.');
    return;
  }

  let tempoManuseioMinutos = 0;
  let unidadesLeves = 0;
  let tempoPorViagemLeve = 0;

  for (const nomeItem of nomesItens) {
    const quantidade = Number(itensSelecionados[nomeItem] || 0);
    const categoria = categoriaPesoItens[nomeItem];
    const tempoBase = TEMPO_POR_CATEGORIA[categoria];

    if (tempoBase === undefined) {
      alert(`A categoria de peso de "${nomeItem}" não é reconhecida.`);
      return;
    }

    const acrescimoPorItem =
      tempoBase +
      tempoPorAcesso[acessoOrigem] +
      tempoPorAcesso[acessoDestino] +
      acrescimoVerticalOrigem +
      acrescimoVerticalDestino;

    const porViagem = ITENS_POR_VIAGEM[nomeItem];

    if (porViagem) {
      // item com capacidade própria: o tempo de acesso e escada vale por viagem, não por unidade
      tempoManuseioMinutos += acrescimoPorItem * Math.ceil(quantidade / porViagem);
      continue;
    }

    if (categoria === 'leve') {
      // itens leves são somados e levados em pares (2 por viagem)
      unidadesLeves += quantidade;
      tempoPorViagemLeve = acrescimoPorItem;
      continue;
    }

    tempoManuseioMinutos += acrescimoPorItem * quantidade;
  }

  if (unidadesLeves > 0) {
    tempoManuseioMinutos +=
      Math.ceil(unidadesLeves / ITENS_LEVES_POR_VIAGEM) * tempoPorViagemLeve;
  }

  const tempoTotalMinutos = tempoManuseioMinutos + tempoPercursoMinutos;

  const custoCarro = distanciaKm * VALOR_POR_KM;

  const comissaoMotorista = (tempoTotalMinutos / 60) * VALOR_HORA_MOTORISTA;

  const comissaoProprietario =
    (tempoTotalMinutos / 60) * VALOR_HORA_PROPRIETARIO;

  const comissaoTotalProprietario = custoCarro + comissaoProprietario;

  const custoPorAjudanteCalculado =
    (tempoTotalMinutos / 60) * VALOR_HORA_AJUDANTE;

  const custoAjudantes = dadosCustoAjudantes(
    quantidadeAjudantes,
    custoPorAjudanteCalculado,
  );

  const custoEquipe = comissaoMotorista + comissaoProprietario + custoAjudantes;
  const subtotal = custoCarro + custoEquipe;
  const valorMargem = subtotal * MARGEM_NEGOCIACAO;
  const valorEstimado = subtotal + valorMargem;

  exibirEstimativa({
    distanciaKm,
    tempoPercursoMinutos,
    tempoManuseioMinutos,
    tempoTotalMinutos,
    totalUnidades,
    quantidadeAjudantes,
    custoCarro,
    comissaoMotorista,
    comissaoProprietario,
    comissaoTotalProprietario,
    custoAjudantes,
    custoEquipe,
    subtotal,
    valorMargem,
    valorEstimado,
  });
}

function dadosCustoAjudantes(quantidadeAjudantes, custoCalculadoPorAjudante) {
  if (quantidadeAjudantes === 0) {
    return 0;
  }

  const custoMinimoPorAjudante = 35;

  return (
    quantidadeAjudantes *
    Math.max(custoCalculadoPorAjudante, custoMinimoPorAjudante)
  );
}

function exibirEstimativa(dados) {
  const formatarTempo = (minutos) => {
    const horas = Math.floor(minutos / 60);
    const minutosRestantes = Math.round(minutos % 60);

    if (horas === 0) {
      return `${minutosRestantes} min`;
    }

    if (minutosRestantes === 0) {
      return `${horas} h`;
    }

    return `${horas} h ${minutosRestantes} min`;
  };

  const distanciaParaCodigo = Math.round(dados.distanciaKm);
  const horasParaCodigo = Math.round(dados.tempoTotalMinutos / 60);
  const codigoRota = `${distanciaParaCodigo}-${horasParaCodigo}`;
  const codigoValidacao = gerarCodigoValidacao(dados.valorEstimado);
  const codigoCompleto = `${codigoRota}/${codigoValidacao}`;

  const quantidadeEquipeTotal = 2 + dados.quantidadeAjudantes;
  const nomesEquipe =
    dados.quantidadeAjudantes === 0
      ? 'motorista e responsável pela carga'
      : `${dados.quantidadeAjudantes} ajudante(s), motorista e responsável pela carga`;

  const custoCalculadoPorAjudante =
    (dados.tempoTotalMinutos / 60) * VALOR_HORA_AJUDANTE;

  const custoAjudantes = dadosCustoAjudantes(
    dados.quantidadeAjudantes,
    custoCalculadoPorAjudante,
  );

  // Informações exibidas ao cliente
  document.getElementById('codigo-orcamento').textContent =
    `Código do orçamento: ${codigoCompleto}`;

  document.getElementById('est-tempo-total').textContent = formatarTempo(
    dados.tempoTotalMinutos,
  );

  document.getElementById('est-valor-final').textContent = formatarMoeda(
    dados.valorEstimado,
  );

  document.getElementById('est-custo-ajudantes').textContent =
    dados.quantidadeAjudantes > 0
      ? `Custo dos ajudantes: ${formatarMoeda(custoAjudantes)}`
      : 'Estimativa sem ajudantes.';

  // Detalhamento calculado, mantido para o painel administrativo futuro
  document.getElementById('est-total-itens').textContent = dados.totalUnidades;

  document.getElementById('est-tempo-manuseio').textContent = formatarTempo(
    dados.tempoManuseioMinutos,
  );

  document.getElementById('est-tempo-percurso').textContent = formatarTempo(
    dados.tempoPercursoMinutos,
  );

  document.getElementById('est-equipe').textContent =
    `${quantidadeEquipeTotal} pessoas: ${nomesEquipe}`;

  document.getElementById('est-custo-carro').textContent = formatarMoeda(
    dados.custoCarro,
  );

  document.getElementById('est-custo-equipe').textContent = formatarMoeda(
    dados.custoEquipe,
  );

  ultimaEstimativa = dados;

  // NOVO s2-01: cliente viu o valor
  eventoGA4('estimativa_vista', {
    value: Math.round(dados.valorEstimado),
    currency: 'BRL',
  });

  document.getElementById('resultado-estimativa').hidden = false;
  document.getElementById('decisao-estimativa').hidden = false;
  document.getElementById('bloco-desconto').hidden = true;

  document.getElementById('resultado-estimativa').scrollIntoView({
    behavior: 'smooth',
    block: 'start',
  });

  document.getElementById('resultado-estimativa').scrollIntoView({
    behavior: 'smooth',
    block: 'start',
  });
  // Inicia timer de inatividade APÓS exibir a estimativa
  iniciarTimerInatividade();
}

const DESCONTO_NEGOCIACAO = 0.1;
const NUMERO_WHATSAPP_EMPRESA = '5571992259196'; // substitua pelo número real, com DDI e DDD
const URL_APPS_SCRIPT =
  'https://script.google.com/macros/s/AKfycbwrESYmjJmgWtnxG1y73X2Bah-oMSmjSkidjrPlRrw_Hg1_O8J-cbaP-9XU8FfB86gy/exec';

let ultimaEstimativa = null;

function formatarMoeda(valor) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(valor);
}

// MUDOU 02/12: codigoAceito (opcional) = código do valor aceito (com desconto muda),
// para a mensagem do WhatsApp ter o MESMO código que vai para a planilha.
function montarResumoParaWhatsApp(status, valorTexto, codigoAceito) {
  const valorCampo = (id) => document.getElementById(id)?.value.trim() || '';

  const nome = valorCampo('nome') || 'Não informado';
  const telefone = valorCampo('telefone') || 'Não informado';
  const codigo =
    codigoAceito ||
    (document.getElementById('codigo-orcamento')?.textContent || '')
      .replace('Código do orçamento:', '')
      .trim();

  const data = valorCampo('dataFrete');
  const textoData = dataIndefinida || !data ? 'a definir' : formatarData(data);

  // Endereço compacto: "Bairro, Cidade-UF"
  const enderecoCompacto = (prefixo) => {
    const bairro = valorCampo(`${prefixo}-bairro`);
    const cidade = valorCampo(`${prefixo}-cidade`);
    const uf = valorCampo(`${prefixo}-estado`);

    return [
      bairro,
      [cidade, uf].filter(Boolean).join('-'),
    ]
      .filter(Boolean)
      .join(', ');
  };

  const textoAcesso = {
    porta: 'veículo na porta',
    perto: 'veículo perto, caminhada curta',
    distante: 'veículo distante',
    corredor: 'beco/corredor até o imóvel',
    fundo: 'itens no fundo do terreno',
  };

  const textoEscada = {
    larga: 'escada larga',
    normal: 'escada normal',
    estreita: 'escada estreita',
    elevador: 'elevador',
  };

  const linhaAcesso = (sufixo) => {
    const andares = Number(valorCampo(`andares-${sufixo}`) || 0);

    return [
      textoAcesso[valorCampo(`acesso-${sufixo}`)],
      andares > 0 ? `${andares} ${andares === 1 ? 'andar' : 'andares'}` : 'térreo',
      textoEscada[valorCampo(`escada-${sufixo}`)],
    ]
      .filter(Boolean)
      .join(' · ');
  };

  const linhasParadas = obterEnderecosParadas().map(
    (parada, indice) =>
      `🔁 Parada ${indice + 1}: ${[
        parada.bairro,
        [parada.cidade, parada.estado].filter(Boolean).join('-'),
      ]
        .filter(Boolean)
        .join(', ')}`,
  );

  const nomesItens = Object.keys(itensSelecionados || {});
  const totalUnidades = nomesItens.reduce(
    (total, nomeItem) => total + Number(itensSelecionados[nomeItem] || 0),
    0,
  );
  const textoItens = nomesItens.length
    ? nomesItens
        .map((nomeItem) => {
          const quantidade = Number(itensSelecionados[nomeItem] || 0);
          return quantidade > 1 ? `${nomeItem} ×${quantidade}` : nomeItem;
        })
        .join(', ') +
      ` (${totalUnidades} ${totalUnidades === 1 ? 'item' : 'itens'})`
    : 'Nenhum item informado';

  const escolhaAjudantes = valorCampo('ajudantes');
  const quantidadeAjudantes = ultimaEstimativa?.quantidadeAjudantes || 0;
  let textoAjudantes = 'não informado';

  if (escolhaAjudantes === 'com') {
    textoAjudantes = quantidadeAjudantes
      ? `Com ${quantidadeAjudantes} ajudantes`
      : 'Com ajudantes';
  } else if (escolhaAjudantes === '1') {
    textoAjudantes = '1 ajudante (cliente ajuda, se precisar)';
  } else if (escolhaAjudantes === 'sem') {
    textoAjudantes = 'Sem ajudantes (só transporte)';
  }

  const podeTerPedagio = valorCampo('pode-ter-pedagio');
  let textoPedagio = 'a confirmar';

  if (podeTerPedagio === 'sim') {
    textoPedagio = 'possível (não incluso)';
  } else if (podeTerPedagio === 'nao') {
    textoPedagio = 'cliente acha que não (confirmar)';
  }

  const observacoes = valorCampo('observacoes-itens');
  const emojiStatus = status.startsWith('Não') ? '❌' : '✅';

  return [
    'Olá! Fiz um orçamento pelo site.',
    '',
    `${emojiStatus} *${status.toLocaleUpperCase('pt-BR')}*`,
    `💰 *${valorTexto}*${codigo ? ` · Cód. ${codigo}` : ''}`,
    '',
    `👤 ${nome}`,
    `📱 ${telefone}`,
    `📅 Data: ${textoData}`,
    '',
    `📍 Saída: ${enderecoCompacto('origem')}`,
    `   ↳ ${linhaAcesso('origem')}`,
    ...linhasParadas,
    `🏁 Destino: ${enderecoCompacto('destino')}`,
    `   ↳ ${linhaAcesso('destino')}`,
    '',
    `📦 ${textoItens}`,
    `👷 ${textoAjudantes}`,
    `🛣️ Pedágio: ${textoPedagio}`,
    ...(status.startsWith('Não')
      ? []
      : [
          'ℹ️ Estimativa para 1 viagem. Mais viagens, domingo, feriado e horário noturno podem alterar o valor, confirmado por você (prestador).',
        ]),
    ...(observacoes ? [`📝 Obs: ${observacoes}`] : []),
  ].join('\n');
}

function abrirWhatsApp(mensagem) {
  const url = `https://wa.me/${NUMERO_WHATSAPP_EMPRESA}?text=${encodeURIComponent(mensagem)}`;

  window.open(url, '_blank');
}

function mostrarOpcaoDesconto() {
  if (!ultimaEstimativa) {
    return;
  }

  const valorComDesconto =
    ultimaEstimativa.valorEstimado * (1 - DESCONTO_NEGOCIACAO);

  ultimaEstimativa.valorComDesconto = valorComDesconto;
  eventoGA4('nao_gostei_valor'); // NOVO s2-01
  enviarVisita({ campo: 'desconto' }); // NOVO s3-09: planilha Visitas coluna N = pediu desconto

  document.getElementById('est-valor-desconto').textContent =
    formatarMoeda(valorComDesconto);

  document.getElementById('decisao-estimativa').hidden = true;
  document.getElementById('bloco-desconto').hidden = false;

  document.getElementById('bloco-desconto').scrollIntoView({
    behavior: 'smooth',
    block: 'center',
  });
}

function gerarCodigoValidacao(valor) {
  const valorInteiro = Math.floor(valor);
  const valorMais1 = valorInteiro + 1;
  return `91${valorMais1}0096`;
}

function enviarParaSheets(dados) {
  fetch(URL_APPS_SCRIPT, {
    method: 'POST',
    body: JSON.stringify({ ...dados, ...marcaTeste() }), // MUDOU 02/12: leva a marca de teste
  })
    .then((resposta) => resposta.json())
    .then((resultado) => {
      console.log('Frete registrado na Sheets:', resultado);
    })
    .catch((erro) => {
      console.error('Erro ao registrar na Sheets:', erro);
    });
}

function aceitarEstimativa(comDesconto) {
  limparRascunho();
  registrarConversaoOrcamentoAceito();
  decisaoTomada = true;
  pararTimerInatividade();

  if (!ultimaEstimativa) {
    return;
  }

  const valor = comDesconto
    ? ultimaEstimativa.valorComDesconto
    : ultimaEstimativa.valorEstimado;

  // NOVO s2-01: aceite (evento principal do GA4)
  eventoGA4('orcamento_aceito', {
    com_desconto: comDesconto ? 'sim' : 'nao',
    value: Math.round(valor),
    currency: 'BRL',
  });

  const distanciaParaCodigo = Math.round(ultimaEstimativa.distanciaKm);
  const horasParaCodigo = Math.round(ultimaEstimativa.tempoTotalMinutos / 60);
  const codigoRota = `${distanciaParaCodigo}-${horasParaCodigo}`;
  const codigoValidacao = gerarCodigoValidacao(valor);
  const codigoCompleto = `${codigoRota}/${codigoValidacao}`;

  const mensagem = montarResumoParaWhatsApp(
    comDesconto ? 'Aceitou com desconto' : 'Aceitou o valor estimado',
    formatarMoeda(valor),
    codigoCompleto, // MUDOU 02/12: mesmo código do aceite gravado na planilha
  );

  const nomesItens = Object.keys(itensSelecionados);
  const quantidadeTotal = nomesItens.reduce(
    (total, nomeItem) => total + Number(itensSelecionados[nomeItem] || 0),
    0,
  );

  enviarParaSheets({
    tipo: 'agendado',
    sessaoId: leadId, // NOVO 02/12 (s1-05): liga o aceite à visita (campanha, palavra, GCLID)
    cliente: document.getElementById('nome').value.trim(),
    telefone: document.getElementById('telefone').value.trim(),
    itens: nomesItens.join(', '),
    quantidadeItens: quantidadeTotal,
    distanciaKm: ultimaEstimativa.distanciaKm,
    tempoPercursoMinutos: ultimaEstimativa.tempoPercursoMinutos,
    tempoManuseioMinutos: ultimaEstimativa.tempoManuseioMinutos,
    tempoTotalMinutos: ultimaEstimativa.tempoTotalMinutos,
    custoCarro: ultimaEstimativa.custoCarro,
    custoAjudantes: ultimaEstimativa.custoAjudantes || 0,
    comissaoProprietario: ultimaEstimativa.comissaoProprietario || 0,
    comissaoTotalProprietario: ultimaEstimativa.comissaoTotalProprietario || 0,
    comissaoMotorista: ultimaEstimativa.comissaoMotorista || 0,
    valorTotal: valor,
    codigoOrcamento: codigoCompleto,
  });

  abrirWhatsApp(mensagem);
}

function encerrarAtendimento() {
  limparRascunho();
  decisaoTomada = true;
  pararTimerInatividade();

  if (!ultimaEstimativa) {
    return;
  }

  eventoGA4('orcamento_recusado'); // NOVO s2-01

  const mensagem = montarResumoParaWhatsApp(
    'Não aceitou',
    `${formatarMoeda(ultimaEstimativa.valorEstimado)} ` +
      `(com desconto: ${formatarMoeda(ultimaEstimativa.valorComDesconto)})`,
  );

  // Registra na aba Rejeitados
  enviarRejeicao();

  // Abre WhatsApp
  abrirWhatsApp(mensagem);
}

function enviarRejeicao() {
  if (!ultimaEstimativa) {
    return;
  }

  const distanciaParaCodigo = Math.round(ultimaEstimativa.distanciaKm);
  const horasParaCodigo = Math.round(ultimaEstimativa.tempoTotalMinutos / 60);
  const codigoRota = `${distanciaParaCodigo}-${horasParaCodigo}`;
  const codigoValidacao = gerarCodigoValidacao(ultimaEstimativa.valorEstimado);
  const codigoCompleto = `${codigoRota}/${codigoValidacao}`;

  const nomesItens = Object.keys(itensSelecionados);
  const quantidadeTotal = nomesItens.reduce(
    (total, nomeItem) => total + Number(itensSelecionados[nomeItem] || 0),
    0,
  );

  fetch(URL_APPS_SCRIPT, {
    method: 'POST',
    body: JSON.stringify({
      tipo: 'rejeicao',
      sessaoId: leadId, // NOVO 02/12 (s1-05)
      comissaoProprietario: ultimaEstimativa.comissaoProprietario || 0,
      comissaoTotalProprietario:
        ultimaEstimativa.comissaoTotalProprietario || 0,
      comissaoMotorista: ultimaEstimativa.comissaoMotorista || 0,
      cliente: document.getElementById('nome').value.trim(),
      telefone: document.getElementById('telefone').value.trim(),
      itens: nomesItens.join(', '),
      quantidadeItens: quantidadeTotal,
      distanciaKm: ultimaEstimativa.distanciaKm,
      tempoPercursoMinutos: ultimaEstimativa.tempoPercursoMinutos,
      tempoManuseioMinutos: ultimaEstimativa.tempoManuseioMinutos,
      tempoTotalMinutos: ultimaEstimativa.tempoTotalMinutos,
      custoCarro: ultimaEstimativa.custoCarro,
      custoAjudantes: ultimaEstimativa.custoAjudantes || 0,
      valorOrcado: ultimaEstimativa.valorEstimado,
      codigoOrcamento: codigoCompleto,
      ...marcaTeste(), // NOVO 02/12
    }),
  })
    .then((resposta) => resposta.json())
    .then((resultado) => {
      console.log('Rejeição registrada na Sheets:', resultado);
    })
    .catch((erro) => {
      console.error('Erro ao registrar rejeição:', erro);
    });
}

let timerInatividade = null;
let segundosInatividade = 0;
let inativoRegistrado = false;
let decisaoTomada = false;

const SEGUNDOS_AVISO = 60;
const SEGUNDOS_INATIVO = 90;

function iniciarTimerInatividade() {
  pararTimerInatividade();

  segundosInatividade = 0;
  inativoRegistrado = false;
  decisaoTomada = false;

  timerInatividade = setInterval(() => {
    segundosInatividade++;

    if (segundosInatividade === SEGUNDOS_AVISO) {
      mostrarModalInatividade();
    }

    if (segundosInatividade >= SEGUNDOS_INATIVO) {
      registrarComoInativo();
    }
  }, 1000);
}

function pararTimerInatividade() {
  if (timerInatividade) {
    clearInterval(timerInatividade);
    timerInatividade = null;
  }
}

function mostrarModalInatividade() {
  const modal = document.createElement('div');
  modal.id = 'modal-inatividade';
  modal.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.8);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 10000;
  `;

  modal.innerHTML = `
    <div style="
      background: white;
      padding: 40px;
      border-radius: 8px;
      text-align: center;
      max-width: 400px;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
    ">
      <h2 style="margin: 0 0 20px 0; font-size: 24px;">Ainda está aí?</h2>
      <p style="margin: 0 0 30px 0; color: #666; font-size: 16px;">
        Para salvar seu orçamento, você precisa clicar em "Aceitar". Senão, o orçamento não será salvo.
      </p>
      <button onclick="responderInatividade()" style="
        background: #007bff;
        color: white;
        border: none;
        padding: 12px 30px;
        font-size: 16px;
        border-radius: 4px;
        cursor: pointer;
        width: 100%;
      ">
        Ok, entendi
      </button>
    </div>
  `;

  document.body.appendChild(modal);
}

function responderInatividade() {
  const modal = document.getElementById('modal-inatividade');
  if (modal) {
    modal.remove();
  }
}

function registrarComoInativo() {
  if (!ultimaEstimativa || inativoRegistrado || decisaoTomada) {
    return;
  }

  inativoRegistrado = true;
  pararTimerInatividade();
  eventoGA4('saiu_sem_decidir'); // NOVO s2-01

  const modal = document.getElementById('modal-inatividade');
  if (modal) {
    modal.remove();
  }

  const distanciaParaCodigo = Math.round(ultimaEstimativa.distanciaKm);
  const horasParaCodigo = Math.round(ultimaEstimativa.tempoTotalMinutos / 60);
  const codigoRota = `${distanciaParaCodigo}-${horasParaCodigo}`;
  const codigoValidacao = gerarCodigoValidacao(ultimaEstimativa.valorEstimado);
  const codigoCompleto = `${codigoRota}/${codigoValidacao}`;

  const nomesItens = Object.keys(itensSelecionados);
  const quantidadeTotal = nomesItens.reduce(
    (total, nomeItem) => total + Number(itensSelecionados[nomeItem] || 0),
    0,
  );

  console.log('Registrando cliente como inativo...');

  fetch(URL_APPS_SCRIPT, {
    method: 'POST',
    keepalive: true,
    body: JSON.stringify({
      tipo: 'inativo',
      sessaoId: leadId, // NOVO 02/12 (s1-05)
      cliente: document.getElementById('nome').value.trim(),
      telefone: document.getElementById('telefone').value.trim(),
      itens: nomesItens.join(', '),
      quantidadeItens: quantidadeTotal,
      distanciaKm: ultimaEstimativa.distanciaKm,
      tempoPercursoMinutos: ultimaEstimativa.tempoPercursoMinutos,
      tempoManuseioMinutos: ultimaEstimativa.tempoManuseioMinutos,
      tempoTotalMinutos: ultimaEstimativa.tempoTotalMinutos,
      custoCarro: ultimaEstimativa.custoCarro,
      custoAjudantes: ultimaEstimativa.custoAjudantes || 0,
      comissaoProprietario: ultimaEstimativa.comissaoProprietario || 0,
      comissaoTotalProprietario:
        ultimaEstimativa.comissaoTotalProprietario || 0,
      comissaoMotorista: ultimaEstimativa.comissaoMotorista || 0,
      valorOrcado: ultimaEstimativa.valorEstimado,
      codigoOrcamento: codigoCompleto,
      ...marcaTeste(), // NOVO 02/12
    }),
  })
    .then((resposta) => resposta.json())
    .then((resultado) => {
      console.log('Cliente registrado como inativo:', resultado);
    })
    .catch((erro) => {
      console.error('Erro ao registrar inativo:', erro);
    });
}

// Registro quando o cliente sai da página sem decidir
function registrarSaidaDaPagina() {
  // timerInatividade só existe enquanto há uma estimativa ativa e sem decisão
  if (timerInatividade !== null) {
    registrarComoInativo();
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    registrarSaidaDaPagina();
  }
});

window.addEventListener('pagehide', registrarSaidaDaPagina);

// Etapa de acesso: já vem com o caso mais comum, o cliente só muda se for diferente
[
  ['acesso-origem', 'porta'],
  ['escada-origem', 'nao-se-aplica'],
  ['acesso-destino', 'porta'],
  ['escada-destino', 'nao-se-aplica'],
].forEach(([id, valor]) => {
  const campo = document.getElementById(id);
  if (campo && !campo.value) {
    campo.value = valor;
  }
});

// ===== Manter o orçamento se o cliente sair da página e voltar =====
const CHAVE_RASCUNHO = 'orcamentoRascunho';
const VALIDADE_RASCUNHO_MS = 6 * 60 * 60 * 1000; // 6 horas
let rascunhoEncerrado = false;

function limparRascunho() {
  rascunhoEncerrado = true;
  try {
    localStorage.removeItem(CHAVE_RASCUNHO);
  } catch (erro) {
    // ignora
  }
}

function salvarRascunho() {
  if (rascunhoEncerrado || currentStep < 3) {
    return;
  }

  try {
    const campos = {};

    document
      .querySelectorAll('.step input, .step select, .step textarea')
      .forEach((campo) => {
        if (campo.id && campo.type !== 'hidden') {
          campos[campo.id] = campo.value;
        }
      });

    const paradas = [...document.querySelectorAll('.parada-item')].map((p) =>
      Number(p.dataset.parada),
    );

    localStorage.setItem(
      CHAVE_RASCUNHO,
      JSON.stringify({
        salvoEm: Date.now(),
        leadId,
        etapa: currentStep,
        campos,
        paradas,
        itens: itensSelecionados,
        dataIndefinida,
      }),
    );
  } catch (erro) {
    console.error('Erro ao guardar rascunho:', erro);
  }
}

function recomecarOrcamento() {
  limparRascunho();
  location.reload();
}

function mostrarAvisoRascunho() {
  const aviso = document.createElement('div');
  aviso.className = 'info-box';
  aviso.innerHTML =
    'Continuamos de onde você parou. ' +
    '<button type="button" class="edit-button" onclick="recomecarOrcamento()">Começar de novo</button>';

  const indicador = document.getElementById('step-indicator');
  indicador.parentNode.insertBefore(aviso, indicador);
}

function restaurarRascunho() {
  try {
    const bruto = localStorage.getItem(CHAVE_RASCUNHO);
    if (!bruto) return;

    const r = JSON.parse(bruto);

    if (!r || Date.now() - r.salvoEm > VALIDADE_RASCUNHO_MS || r.etapa < 3) {
      localStorage.removeItem(CHAVE_RASCUNHO);
      return;
    }

    (r.paradas || []).forEach((numero) => {
      contadorParadas = numero - 1;
      adicionarParada();
    });

    Object.entries(r.campos || {}).forEach(([id, valor]) => {
      const campo = document.getElementById(id);
      if (campo) campo.value = valor;
    });

    Object.keys(itensSelecionados).forEach((k) => delete itensSelecionados[k]);
    Object.assign(itensSelecionados, r.itens || {});
    atualizarListaSelecionados();

    if (r.dataIndefinida) {
      dataIndefinida = false;
      selecionarDataIndefinida();
    }

    const ajudantes = document.getElementById('ajudantes');
    if (ajudantes) ajudantes.dispatchEvent(new Event('change'));

    const etapa = r.etapa >= 9 ? 8 : r.etapa; // a estimativa é recalculada, então volta à revisão

    if (etapa === 8) {
      preencherRevisaoCompleta();
    }

    eventoGA4('rascunho_retomado'); // NOVO s2-01: voltou e continuou de onde parou
    showStep(etapa);
    mostrarAvisoRascunho();
  } catch (erro) {
    console.error('Erro ao restaurar rascunho:', erro);
  }
}

['input', 'change'].forEach((tipo) => document.addEventListener(tipo, salvarRascunho));
document.addEventListener('click', () => setTimeout(salvarRascunho, 0));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') salvarRascunho();
});
window.addEventListener('pagehide', salvarRascunho);

restaurarRascunho();

// ===== Modal "Não encontrei meu item" =====
function abrirModalItem() {
  document.getElementById('modal-item').hidden = false;
}

function fecharModalItem(irParaObservacoes) {
  document.getElementById('modal-item').hidden = true;

  if (irParaObservacoes) {
    const campo = document.getElementById('observacoes-itens');
    campo.scrollIntoView({ behavior: 'smooth', block: 'center' });
    campo.focus();
  }
}
