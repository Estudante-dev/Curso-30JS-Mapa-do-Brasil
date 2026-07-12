const ENDPOINTS = {
  ufs: "https://brasilapi.com.br/api/ibge/uf/v1",
  uf: (codigo) => `https://brasilapi.com.br/api/ibge/uf/v1/${codigo}`,
  municipios: (sigla) =>
    `https://brasilapi.com.br/api/ibge/municipios/v1/${sigla}`,
};

const URL_MAPA = "./assets/mapa-brasil.svg";

const elementos = {
  containerMapa: document.getElementById("container-mapa"),
  mapaCarregando: document.getElementById("mapa-carregando"),
  buscaUf: document.getElementById("busca-uf"),
  sugestoesUf: document.getElementById("sugestoes-uf"),
  painelVazio: document.getElementById("painel-vazio"),
  painelConteudo: document.getElementById("painel-conteudo"),
  estadoSigla: document.getElementById("estado-sigla"),
  estadoNome: document.getElementById("estado-nome"),
  estadoCodigo: document.getElementById("estado-codigo"),
  estadoCapital: document.getElementById("estado-capital"),
  estadoRegiao: document.getElementById("estado-regiao"),
  contagemMunicipios: document.getElementById("contagem-municipios"),
  buscaMunicipios: document.getElementById("busca-municipios"),
  listaMunicipios: document.getElementById("lista-municipios"),
  dica: document.getElementById("dica"),
  dicaNome: document.getElementById("dica-nome"),
  dicaSigla: document.getElementById("dica-sigla"),
};

/** @type {Map<string, object>} */
const ufsPorSigla = new Map();

/** @type {Array<{nome: string, codigo_ibge: string}>} */
let cacheMunicipios = [];

/** @type {string | null} */
let siglaAtiva = null;

/** @type {AbortController | null} */
let requisicaoAtual = null;

async function buscarJson(url, sinal) {
  const resposta = await fetch(url, { signal: sinal });
  if (!resposta.ok) {
    throw new Error(`Falha ao consultar ${url} (${resposta.status})`);
  }
  return resposta.json();
}

async function carregarMapa() {
  const resposta = await fetch(URL_MAPA);
  if (!resposta.ok) {
    throw new Error("Não foi possível carregar o mapa SVG.");
  }

  const svgTexto = await resposta.text();
  elementos.containerMapa.innerHTML = svgTexto;
  elementos.containerMapa.setAttribute("aria-busy", "false");

  const caminhos = elementos.containerMapa.querySelectorAll("path.estado");
  caminhos.forEach((caminho) => {
    caminho.setAttribute("tabindex", "0");
    caminho.setAttribute("role", "button");
    caminho.setAttribute(
      "aria-label",
      `${caminho.dataset.nome} (${caminho.dataset.sigla})`
    );

    caminho.addEventListener("click", () => selecionarEstado(caminho.dataset.sigla));
    caminho.addEventListener("keydown", (evento) => {
      if (evento.key === "Enter" || evento.key === " ") {
        evento.preventDefault();
        selecionarEstado(caminho.dataset.sigla);
      }
    });
    caminho.addEventListener("mousemove", (evento) => exibirDica(caminho, evento));
    caminho.addEventListener("mouseenter", (evento) => exibirDica(caminho, evento));
    caminho.addEventListener("mouseleave", ocultarDica);
  });
}

async function carregarUfs() {
  const ufs = await buscarJson(ENDPOINTS.ufs);
  ufsPorSigla.clear();

  ufs
    .slice()
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .forEach((uf) => {
      ufsPorSigla.set(uf.sigla.toUpperCase(), uf);
      const opcao = document.createElement("option");
      opcao.value = `${uf.nome} (${uf.sigla})`;
      elementos.sugestoesUf.appendChild(opcao);
    });
}

function resolverSiglaDaBusca(valorBruto) {
  const valor = valorBruto.trim();
  if (!valor) return null;

  const maiusculo = valor.toUpperCase();
  if (ufsPorSigla.has(maiusculo)) return maiusculo;

  const correspondencia = valor.match(/\(([A-Za-z]{2})\)$/);
  if (correspondencia && ufsPorSigla.has(correspondencia[1].toUpperCase())) {
    return correspondencia[1].toUpperCase();
  }

  for (const [sigla, uf] of ufsPorSigla) {
    if (uf.nome.toLowerCase() === valor.toLowerCase()) return sigla;
  }

  for (const [sigla, uf] of ufsPorSigla) {
    if (uf.nome.toLowerCase().includes(valor.toLowerCase())) return sigla;
  }

  return null;
}

function definirEstadoAtivo(sigla) {
  elementos.containerMapa.querySelectorAll("path.estado.ativo").forEach((el) => {
    el.classList.remove("ativo");
  });

  const caminho = elementos.containerMapa.querySelector(`#${CSS.escape(sigla)}`);
  if (caminho) caminho.classList.add("ativo");
}

function exibirPainel() {
  elementos.painelVazio.classList.add("oculto");
  elementos.painelConteudo.classList.remove("oculto");
}

function renderizarMetadadosEstado(uf) {
  elementos.estadoSigla.textContent = uf.sigla;
  elementos.estadoNome.textContent = uf.nome;
  elementos.estadoCodigo.textContent = `IBGE ${uf.id}`;
  elementos.estadoCapital.textContent = uf.capital || "—";
  elementos.estadoRegiao.textContent = uf.regiao?.nome || "—";
}

function exibirEsqueletos(quantidade = 8) {
  elementos.buscaMunicipios.disabled = true;
  elementos.buscaMunicipios.value = "";
  elementos.contagemMunicipios.textContent = "Carregando municípios…";
  elementos.listaMunicipios.innerHTML = "";

  for (let i = 0; i < quantidade; i += 1) {
    const esqueleto = document.createElement("div");
    esqueleto.className = "esqueleto";
    esqueleto.style.animationDelay = `${i * 0.05}s`;
    elementos.listaMunicipios.appendChild(esqueleto);
  }
}

function formatarNomeMunicipio(nome) {
  return nome
    .toLocaleLowerCase("pt-BR")
    .replace(/(^|[\s'-])(\S)/g, (_, separador, caractere) =>
      separador + caractere.toLocaleUpperCase("pt-BR")
    );
}

function renderizarMunicipios(lista) {
  elementos.listaMunicipios.innerHTML = "";

  if (!lista.length) {
    const vazio = document.createElement("li");
    vazio.className = "municipio-vazio";
    vazio.textContent = "Nenhum município encontrado para este filtro.";
    elementos.listaMunicipios.appendChild(vazio);
    elementos.contagemMunicipios.textContent = "0 municípios encontrados";
    return;
  }

  const fragmento = document.createDocumentFragment();
  lista.forEach((municipio) => {
    const item = document.createElement("li");
    item.innerHTML = `<strong>${formatarNomeMunicipio(municipio.nome)}</strong><span>Código IBGE ${municipio.codigo_ibge}</span>`;
    fragmento.appendChild(item);
  });

  elementos.listaMunicipios.appendChild(fragmento);
  const rotulo =
    lista.length === 1 ? "município encontrado" : "municípios encontrados";
  elementos.contagemMunicipios.textContent = `${lista.length} ${rotulo}`;
}

function filtrarMunicipios(consulta) {
  const normalizado = consulta.trim().toLocaleLowerCase("pt-BR");
  if (!normalizado) {
    renderizarMunicipios(cacheMunicipios);
    return;
  }

  const filtrados = cacheMunicipios.filter((municipio) =>
    municipio.nome.toLocaleLowerCase("pt-BR").includes(normalizado)
  );
  renderizarMunicipios(filtrados);
}

async function selecionarEstado(siglaBruta) {
  const sigla = String(siglaBruta || "").toUpperCase();
  if (!sigla || !ufsPorSigla.has(sigla)) return;
  if (siglaAtiva === sigla && cacheMunicipios.length) return;

  if (requisicaoAtual) requisicaoAtual.abort();
  requisicaoAtual = new AbortController();
  const { signal: sinal } = requisicaoAtual;

  siglaAtiva = sigla;
  definirEstadoAtivo(sigla);
  exibirPainel();
  exibirEsqueletos();

  const emCache = ufsPorSigla.get(sigla);
  renderizarMetadadosEstado(emCache);

  try {
    const [detalhesUf, municipios] = await Promise.all([
      buscarJson(ENDPOINTS.uf(sigla), sinal),
      buscarJson(ENDPOINTS.municipios(sigla), sinal),
    ]);

    ufsPorSigla.set(sigla, { ...emCache, ...detalhesUf });
    renderizarMetadadosEstado(ufsPorSigla.get(sigla));

    cacheMunicipios = Array.isArray(municipios)
      ? municipios
          .slice()
          .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
      : [];

    elementos.buscaMunicipios.disabled = false;
    renderizarMunicipios(cacheMunicipios);
  } catch (erro) {
    if (erro.name === "AbortError") return;

    elementos.listaMunicipios.innerHTML = "";
    const itemErro = document.createElement("li");
    itemErro.className = "municipio-erro";
    itemErro.textContent =
      "Não foi possível carregar os municípios. Tente novamente.";
    elementos.listaMunicipios.appendChild(itemErro);
    elementos.contagemMunicipios.textContent = "Falha no carregamento";
    elementos.buscaMunicipios.disabled = true;
    console.error(erro);
  }
}

function exibirDica(caminho, evento) {
  elementos.dica.hidden = false;
  elementos.dicaNome.textContent = caminho.dataset.nome;
  elementos.dicaSigla.textContent = caminho.dataset.sigla;

  const deslocamento = 14;
  const maxX = window.innerWidth - elementos.dica.offsetWidth - 12;
  const maxY = window.innerHeight - elementos.dica.offsetHeight - 12;
  const x = Math.min(evento.clientX + deslocamento, maxX);
  const y = Math.min(evento.clientY + deslocamento, maxY);

  elementos.dica.style.left = `${Math.max(8, x)}px`;
  elementos.dica.style.top = `${Math.max(8, y)}px`;
}

function ocultarDica() {
  elementos.dica.hidden = true;
}

function vincularInterface() {
  elementos.buscaMunicipios.addEventListener("input", (evento) => {
    filtrarMunicipios(evento.target.value);
  });

  const tentarSelecionarPelaBusca = () => {
    const sigla = resolverSiglaDaBusca(elementos.buscaUf.value);
    if (sigla) {
      selecionarEstado(sigla);
      elementos.buscaUf.blur();
    }
  };

  elementos.buscaUf.addEventListener("change", tentarSelecionarPelaBusca);
  elementos.buscaUf.addEventListener("keydown", (evento) => {
    if (evento.key === "Enter") {
      evento.preventDefault();
      tentarSelecionarPelaBusca();
    }
  });
}

async function iniciar() {
  vincularInterface();

  try {
    await Promise.all([carregarMapa(), carregarUfs()]);
  } catch (erro) {
    console.error(erro);
    if (elementos.mapaCarregando) {
      elementos.mapaCarregando.textContent =
        "Erro ao inicializar o painel. Verifique sua conexão e recarregue a página.";
    } else {
      elementos.containerMapa.innerHTML =
        '<p class="mapa-carregando">Erro ao carregar o mapa.</p>';
    }
  }
}

iniciar();
