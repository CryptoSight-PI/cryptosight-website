
var URL_LISTA_FARMS = "/farms/list/"; 
var URL_PAINEL_FARM = "/noc/painel/";  
var URL_TRAFEGO = "/noc/trafego/";     
var URL_LOGIN = "login.html";

var STATUS = {
    offline: { texto: "Offline", classe: "badge bg-offline/15 text-offline" },
    critico: { texto: "Crítico", classe: "badge bg-offline/15 text-offline" },
    atencao: { texto: "Atenção", classe: "badge bg-alerta/15 text-alerta" },
    normal: { texto: "Normal", classe: "badge bg-online/15 text-online" }
};

var ORDEM_ALERTA = { offline: 0, critico: 1, atencao: 2 };

var maquinasPorId = {};

var maquinaAbertaId = null;

function escaparHtml(texto) {
    return String(texto)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function formatarMs(valor) {
    if (valor === null || valor === undefined) {
        return "—";
    }
    return valor + " ms";
}

function formatarPerda(valor) {
    if (valor === null || valor === undefined) {
        return "—";
    }
    return valor.toFixed(1) + "%";
}

function formatarMbps(valor) {
    if (valor === null || valor === undefined) {
        return "—";
    }
    return valor.toFixed(1) + " Mbps";
}

function formatarTempoRelativo(dataIso) {
    if (!dataIso) {
        return "—";
    }

    var segundos = Math.max(0, Math.round((Date.now() - new Date(dataIso).getTime()) / 1000));

    if (segundos < 60) {
        return "há " + segundos + (segundos === 1 ? " segundo" : " segundos");
    }

    var minutos = Math.floor(segundos / 60);
    if (minutos < 60) {
        return "há " + minutos + (minutos === 1 ? " minuto" : " minutos");
    }

    var horas = Math.floor(minutos / 60);
    if (horas < 24) {
        return "há " + horas + (horas === 1 ? " hora" : " horas");
    }

    var dias = Math.floor(horas / 24);
    return "há " + dias + (dias === 1 ? " dia" : " dias");
}

function formatarDataCompleta(dataIso) {
    if (!dataIso) {
        return "";
    }
    return new Date(dataIso).toLocaleString("pt-BR");
}

function montarLinha(maquina) {
    var status = STATUS[maquina.status];
    var ip = "—";

    if (maquina.ip) {
        ip = "<span>" + escaparHtml(maquina.ip) + "</span>";
        if (maquina.ipUltimoRecebido) {
            ip += "<span class='block text-[10px] text-suave'>Last received IP</span>";
        }
    }

    return "<button type='button' data-maquina='" + maquina.id + "' class='grid w-full cursor-pointer grid-cols-[1.1fr_1.5fr_1fr_1fr_1fr_1.1fr_24px] items-center gap-4 border-b border-borda/60 px-1 py-4 text-left text-sm transition-colors hover:bg-white/[0.03]'>"
        + "<span class='font-semibold'>" + escaparHtml(maquina.nome) + "</span>"
        + "<span class='text-suave'>" + ip + "</span>"
        + "<span>" + formatarMs(maquina.latenciaMs) + "</span>"
        + "<span>" + formatarPerda(maquina.perdaPct) + "</span>"
        + "<span>" + formatarMs(maquina.jitterMs) + "</span>"
        + "<span><span class='" + status.classe + "'>" + status.texto + "</span></span>"
        + "<span class='text-online'>›</span>"
        + "</button>";
}

function montarVazio(mensagem) {
    return "<p class='px-1 py-8 text-center text-sm text-suave'>" + mensagem + "</p>";
}

function montarCardMetrica(rotulo, valor, descricao, classeValor) {
    return "<div class='rounded-lg border border-borda bg-fundo/40 p-4'>"
        + "<p class='rotulo'>" + rotulo + "</p>"
        + "<p class='mt-1.5 text-2xl font-bold " + classeValor + "'>" + valor + "</p>"
        + "<p class='mt-0.5 text-[11px] text-suave'>" + descricao + "</p>"
        + "</div>";
}

function montarCampo(rotulo, valor, extra) {
    return "<div>"
        + "<p class='rotulo'>" + rotulo + "</p>"
        + "<p class='mt-0.5 text-sm'>" + valor + "</p>"
        + (extra ? "<p class='text-[11px] text-suave'>" + extra + "</p>" : "")
        + "</div>";
}

function montarDiagnostico(maquina) {
    var classeMotivo = maquina.status === "atencao" ? "badge bg-alerta/15 text-alerta" : "badge bg-offline/15 text-offline";
    var motivos = maquina.motivos || [];

    if (maquina.status === "offline") {
        return "<span class='badge bg-offline/15 text-offline'>Sem heartbeat válido</span>";
    }

    if (motivos.length > 0) {
        return "<div class='flex flex-col items-start gap-2'>"
            + motivos.map(function (motivo) {
                return "<span class='" + classeMotivo + "'>" + escaparHtml(motivo) + "</span>";
            }).join("")
            + "</div>";
    }

    if (maquina.status === "normal") {
        return "<span class='badge bg-online/15 text-online'>Dentro dos limites</span>";
    }

    return "<p class='text-xs text-suave'>A API ainda não enviou os motivos desta classificação.</p>";
}

function montarModal(maquina) {
    var status = STATUS[maquina.status];
    var online = maquina.status !== "offline";
    var trafego = maquina.trafego || {};

    var statusRede = online
        ? montarCardMetrica("Network status", "Online", "Heartbeat recebido", "text-online")
        : montarCardMetrica("Network status", "Offline", "Sem heartbeat válido", "text-offline");

    var rotuloIp = maquina.ipUltimoRecebido ? "Last received IP" : "IP";
    var ultimaAtualizacao = formatarTempoRelativo(maquina.ultimoContato);
    var dataCompleta = formatarDataCompleta(maquina.ultimoContato);

    return "<div class='flex items-start justify-between gap-4'>"
        + "<div>"
        + "<p class='rotulo'>Detalhes da máquina</p>"
        + "<h2 id='modalNome' class='mt-1 text-2xl font-bold'>" + escaparHtml(maquina.nome) + "</h2>"
        + "<span class='mt-2 " + status.classe + "'>" + status.texto + "</span>"
        + "</div>"
        + "<button type='button' data-fechar class='cursor-pointer rounded-lg border border-borda px-3 py-1.5 text-sm text-suave transition-colors hover:text-texto' aria-label='Fechar'>✕</button>"
        + "</div>"

        + "<div class='mt-5 grid grid-cols-4 gap-3'>"
        + montarCardMetrica("Latência", formatarMs(maquina.latenciaMs), "Tempo de resposta", "")
        + montarCardMetrica("Jitter", formatarMs(maquina.jitterMs), "Variação entre sondagens", "")
        + montarCardMetrica("Packet loss", formatarPerda(maquina.perdaPct), "Perda de sondagens", "")
        + statusRede
        + "</div>"

        + "<div class='mt-4 grid grid-cols-2 gap-3'>"
        + "<div class='rounded-lg border border-borda bg-fundo/40 p-4'>"
        + "<h3 class='text-sm font-semibold'>Device identification</h3>"
        + "<p class='mb-3 mt-0.5 text-xs text-suave'>Informações cadastradas e heartbeat</p>"
        + "<div class='flex flex-col gap-3'>"
        + montarCampo(rotuloIp, maquina.ip ? escaparHtml(maquina.ip) : "—", "")
        + montarCampo("MAC", maquina.mac ? escaparHtml(maquina.mac) : "—", "")
        + montarCampo("Modelo", maquina.modelo ? escaparHtml(maquina.modelo) : "—", "")
        + montarCampo("Última atualização", ultimaAtualizacao, dataCompleta)
        + "</div>"
        + "</div>"

        + "<div class='rounded-lg border border-borda bg-fundo/40 p-4'>"
        + "<h3 class='text-sm font-semibold'>Alert diagnosis</h3>"
        + "<p class='mb-3 mt-0.5 text-xs text-suave'>Motivos da classificação atual</p>"
        + montarDiagnostico(maquina)
        + "</div>"
        + "</div>"

        + "<div class='mt-4 rounded-lg border border-borda bg-fundo/40 p-4'>"
        + "<h3 class='text-sm font-semibold'>Network traffic</h3>"
        + "<p class='mb-3 mt-0.5 text-xs text-suave'>Métricas provenientes do coletor Python / psutil — integração a confirmar</p>"
        + "<div class='grid grid-cols-2 gap-3'>"
        + "<div><p class='rotulo flex items-center gap-2'><span class='inline-block h-0.5 w-4 rounded-full' style='background:" + COR_DOWNLOAD + "'></span>Download</p><p class='mt-1 text-2xl font-bold'>" + formatarMbps(trafego.downloadMbps) + "</p></div>"
        + "<div><p class='rotulo flex items-center gap-2'><span class='inline-block h-0.5 w-4 rounded-full' style='background:" + COR_UPLOAD + "'></span>Upload</p><p class='mt-1 text-2xl font-bold'>" + formatarMbps(trafego.uploadMbps) + "</p></div>"
        + "</div>"
        + "<div id='graficoTrafego' class='mt-4'></div>"
        + "</div>";
}

// ------------------------------------------------------------
// Gráfico de upload e download (Chart.js)
// Dados: historico = [{ hora (ISO), downloadMbps, uploadMbps }] (vem de GET /noc/trafego/...)
// Cores validadas para fundo escuro (diferença entre elas segura para daltonismo)
// ------------------------------------------------------------
var COR_DOWNLOAD = "#12a87f";
var COR_UPLOAD = "#9a6bef";
var COR_SUPERFICIE = "#0a211a";
var COR_CARTAO = "#0c261e";
var COR_BORDA = "#1b4a3b";
var COR_GRADE = "rgba(27, 74, 59, 0.7)";
var COR_TEXTO = "#e8f5f0";
var COR_TEXTO_SUAVE = "#7b9a8f";

// Gráfico que está na tela (guardado para poder destruir ao fechar ou reabrir o modal)
var graficoAtual = null;

function destruirGrafico() {
    if (graficoAtual !== null) {
        graficoAtual.destroy();
        graficoAtual = null;
    }
}

// Usa textContent (nunca innerHTML) para que nenhum texto vindo da API vire HTML
function criarElemento(tag, classe, texto) {
    var elemento = document.createElement(tag);
    if (classe) {
        elemento.className = classe;
    }
    if (texto !== undefined) {
        elemento.textContent = texto;
    }
    return elemento;
}

function formatarHora(dataIso, comSegundos) {
    var opcoes = { hour: "2-digit", minute: "2-digit" };
    if (comSegundos) {
        opcoes.second = "2-digit";
    }
    return new Date(dataIso).toLocaleTimeString("pt-BR", opcoes);
}

function criarItemLegenda(cor, nome) {
    var item = criarElemento("span", "flex items-center gap-2 text-xs text-suave");
    var tracinho = criarElemento("span", "inline-block h-0.5 w-4 rounded-full");
    tracinho.style.background = cor;
    item.appendChild(tracinho);
    item.appendChild(document.createTextNode(nome));
    return item;
}

function criarTabelaTrafego(historico) {
    var caixa = criarElemento("div", "hidden max-h-52 overflow-y-auto");
    var tabela = criarElemento("table", "w-full text-left text-xs");
    var cabecalho = criarElemento("tr");

    ["Hora", "Download", "Upload"].forEach(function (titulo) {
        cabecalho.appendChild(criarElemento("th", "py-1.5 text-[11px] font-normal uppercase text-suave", titulo));
    });
    tabela.appendChild(cabecalho);

    historico.forEach(function (ponto) {
        var linha = criarElemento("tr");
        linha.appendChild(criarElemento("td", "border-t border-borda/60 py-1.5 text-suave", formatarHora(ponto.hora, true)));
        linha.appendChild(criarElemento("td", "border-t border-borda/60 py-1.5", formatarMbps(ponto.downloadMbps)));
        linha.appendChild(criarElemento("td", "border-t border-borda/60 py-1.5", formatarMbps(ponto.uploadMbps)));
        tabela.appendChild(linha);
    });

    caixa.appendChild(tabela);
    return caixa;
}

// Plugin: linha vertical que acompanha o ponto selecionado (mouse ou teclado)
var pluginGuiaVertical = {
    id: "guiaVertical",
    beforeDatasetsDraw: function (grafico) {
        var ativos = grafico.tooltip ? grafico.tooltip.getActiveElements() : [];

        if (ativos.length === 0) {
            return;
        }

        var contexto = grafico.ctx;
        var x = ativos[0].element.x;

        contexto.save();
        contexto.beginPath();
        contexto.moveTo(x, grafico.chartArea.top);
        contexto.lineTo(x, grafico.chartArea.bottom);
        contexto.lineWidth = 1;
        contexto.strokeStyle = COR_TEXTO_SUAVE;
        contexto.globalAlpha = 0.6;
        contexto.stroke();
        contexto.restore();
    }
};

// Plugin: nome de cada série ao lado do último ponto (some se as duas linhas terminam coladas)
var pluginNomesFinais = {
    id: "nomesFinais",
    afterDatasetsDraw: function (grafico) {
        var pontos = grafico.data.datasets.map(function (_, i) {
            var dados = grafico.getDatasetMeta(i).data;
            return dados[dados.length - 1];
        });

        if (pontos.length < 2 || Math.abs(pontos[0].y - pontos[1].y) < 14) {
            return;
        }

        var contexto = grafico.ctx;
        contexto.save();
        contexto.font = "11px Inter, sans-serif";
        contexto.fillStyle = COR_TEXTO;
        contexto.textBaseline = "middle";
        pontos.forEach(function (ponto, i) {
            contexto.fillText(grafico.data.datasets[i].label, ponto.x + 12, ponto.y);
        });
        contexto.restore();
    }
};

function desenharGraficoTrafego(historico) {
    var area = document.getElementById("graficoTrafego");

    destruirGrafico();
    area.textContent = "";

    if (historico.length < 2) {
        area.appendChild(criarElemento("div", "flex h-40 items-center justify-center rounded-lg border border-dashed border-borda text-xs text-suave", "Sem histórico de tráfego para esta máquina."));
        return;
    }

    if (typeof Chart === "undefined") {
        area.appendChild(criarElemento("div", "flex h-40 items-center justify-center rounded-lg border border-dashed border-borda text-xs text-suave", "A biblioteca Chart.js não foi carregada."));
        return;
    }

    var n = historico.length;
    var ultimoIndice = n - 1;

    // --- Cabeçalho: legenda e alternância gráfico/tabela
    var cabecalho = criarElemento("div", "mb-2 flex items-center justify-between");
    var legenda = criarElemento("div", "flex items-center gap-4");
    legenda.appendChild(criarItemLegenda(COR_DOWNLOAD, "Download"));
    legenda.appendChild(criarItemLegenda(COR_UPLOAD, "Upload"));
    legenda.appendChild(criarElemento("span", "text-[11px] text-suave", "Mbps"));

    var alternar = criarElemento("div", "flex gap-1");
    var botaoGrafico = criarElemento("button", "", "Gráfico");
    var botaoTabela = criarElemento("button", "", "Tabela");
    botaoGrafico.type = "button";
    botaoTabela.type = "button";
    alternar.appendChild(botaoGrafico);
    alternar.appendChild(botaoTabela);
    cabecalho.appendChild(legenda);
    cabecalho.appendChild(alternar);

    // --- Caixa do gráfico (o Chart.js se ajusta ao tamanho dela) e visão em tabela
    var caixaGrafico = criarElemento("div", "relative h-[220px]");
    var canvas = document.createElement("canvas");
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Gráfico de download e upload em Mbps ao longo do tempo. Use as setas para percorrer os pontos.");
    caixaGrafico.appendChild(canvas);

    var caixaTabela = criarTabelaTrafego(historico);

    var CLASSE_BOTAO = "cursor-pointer rounded-md border border-borda px-2.5 py-1 text-[11px] ";
    function mostrarVisao(visao) {
        var grafico = visao === "grafico";
        caixaGrafico.classList.toggle("hidden", !grafico);
        caixaTabela.classList.toggle("hidden", grafico);
        botaoGrafico.className = CLASSE_BOTAO + (grafico ? "bg-borda/60 text-texto" : "text-suave");
        botaoTabela.className = CLASSE_BOTAO + (grafico ? "text-suave" : "bg-borda/60 text-texto");
        botaoGrafico.setAttribute("aria-pressed", String(grafico));
        botaoTabela.setAttribute("aria-pressed", String(!grafico));
    }
    botaoGrafico.addEventListener("click", function () { mostrarVisao("grafico"); });
    botaoTabela.addEventListener("click", function () { mostrarVisao("tabela"); });

    area.appendChild(cabecalho);
    area.appendChild(caixaGrafico);
    area.appendChild(caixaTabela);
    mostrarVisao("grafico");

    // --- Chart.js 
    function montarSerie(nome, campo, cor) {
        return {
            label: nome,
            data: historico.map(function (p) { return p[campo]; }),
            borderColor: cor,
            backgroundColor: cor,
            borderWidth: 2,
            tension: 0,
            spanGaps: false,
            pointRadius: function (contexto) { return contexto.dataIndex === ultimoIndice ? 4 : 0; },
            pointHoverRadius: 4,
            pointBackgroundColor: cor,
            pointBorderColor: COR_SUPERFICIE,
            pointBorderWidth: 2
        };
    }

    Chart.defaults.font.family = "Inter, sans-serif";
    Chart.defaults.font.size = 10;

    graficoAtual = new Chart(canvas, {
        type: "line",
        data: {
            labels: historico.map(function (p) { return formatarHora(p.hora, false); }),
            datasets: [
                montarSerie("Download", "downloadMbps", COR_DOWNLOAD),
                montarSerie("Upload", "uploadMbps", COR_UPLOAD)
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            layout: { padding: { top: 8, right: 76 } },
            interaction: { mode: "index", intersect: false },
            scales: {
                x: {
                    grid: { display: false },
                    border: { color: COR_BORDA },
                    ticks: { color: COR_TEXTO_SUAVE, maxRotation: 0, autoSkip: true, maxTicksLimit: 4 }
                },
                y: {
                    beginAtZero: true,
                    grace: "5%",
                    grid: { color: COR_GRADE, lineWidth: 1 },
                    border: { display: false },
                    ticks: { color: COR_TEXTO_SUAVE, maxTicksLimit: 5 }
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: COR_CARTAO,
                    borderColor: COR_BORDA,
                    borderWidth: 1,
                    cornerRadius: 8,
                    padding: 10,
                    titleColor: COR_TEXTO_SUAVE,
                    bodyColor: COR_TEXTO,
                    titleFont: { size: 11, weight: "normal" },
                    bodyFont: { size: 12, weight: "bold" },
                    boxWidth: 12,
                    boxHeight: 2,
                    boxPadding: 4,
                    callbacks: {
                        title: function (itens) { return formatarHora(historico[itens[0].dataIndex].hora, true); },
                        label: function (item) { return formatarMbps(item.parsed.y) + "  " + item.dataset.label; },
                        labelColor: function (item) {
                            return { borderColor: item.dataset.borderColor, backgroundColor: item.dataset.borderColor, borderWidth: 0, borderRadius: 1 };
                        }
                    }
                }
            }
        },
        plugins: [pluginGuiaVertical, pluginNomesFinais]
    });

    // Teclado: as setas percorrem os pontos (mesma informação do mouse)
    var indiceTeclado = ultimoIndice;

    function mostrarPonto(i) {
        var elementos = [{ datasetIndex: 0, index: i }, { datasetIndex: 1, index: i }];
        var ponto = graficoAtual.getDatasetMeta(0).data[i];
        graficoAtual.setActiveElements(elementos);
        graficoAtual.tooltip.setActiveElements(elementos, { x: ponto.x, y: ponto.y });
        graficoAtual.update();
    }

    function esconderPonto() {
        if (graficoAtual === null) {
            return;
        }
        graficoAtual.setActiveElements([]);
        graficoAtual.tooltip.setActiveElements([], { x: 0, y: 0 });
        graficoAtual.update();
    }

    canvas.addEventListener("focus", function () { mostrarPonto(indiceTeclado); });
    canvas.addEventListener("blur", esconderPonto);
    canvas.addEventListener("keydown", function (evento) {
        if (evento.key === "ArrowLeft") {
            indiceTeclado = Math.max(0, indiceTeclado - 1);
        } else if (evento.key === "ArrowRight") {
            indiceTeclado = Math.min(ultimoIndice, indiceTeclado + 1);
        } else {
            return;
        }
        evento.preventDefault();
        mostrarPonto(indiceTeclado);
    });
}

function carregarHistoricoTrafego(maquina) {
    return buscarJson(URL_TRAFEGO + pegarIdEmpresa() + "/" + maquina.id);
}

function abrirModal(idMaquina) {
    var maquina = maquinasPorId[idMaquina];

    if (!maquina) {
        return;
    }

    var modal = document.getElementById("modalMaquina");
    document.getElementById("modalCorpo").innerHTML = montarModal(maquina);
    modal.classList.remove("hidden");
    modal.classList.add("flex");
    document.body.classList.add("overflow-hidden");
    maquinaAbertaId = idMaquina;
    var areaGrafico = document.getElementById("graficoTrafego");
    areaGrafico.appendChild(criarElemento("div", "flex h-40 items-center justify-center text-xs text-suave", "Carregando histórico..."));

    carregarHistoricoTrafego(maquina)
        .then(function (historico) {
            if (maquinaAbertaId === idMaquina) {
                desenharGraficoTrafego(historico);
            }
        })
        .catch(function (erro) {
            console.error(erro);
            if (maquinaAbertaId === idMaquina) {
                areaGrafico.textContent = "";
                areaGrafico.appendChild(criarElemento("div", "flex h-40 items-center justify-center rounded-lg border border-dashed border-borda text-xs text-suave", "Não foi possível carregar o histórico de tráfego."));
            }
        });
}

function fecharModal() {
    maquinaAbertaId = null;
    destruirGrafico();
    var modal = document.getElementById("modalMaquina");
    modal.classList.add("hidden");
    modal.classList.remove("flex");
    document.body.classList.remove("overflow-hidden");
}

function configurarEventosModal() {
    ["listaAlerta", "listaNormais"].forEach(function (idLista) {
        document.getElementById(idLista).addEventListener("click", function (evento) {
            var linha = evento.target.closest("[data-maquina]");
            if (linha) {
                abrirModal(Number(linha.getAttribute("data-maquina")));
            }
        });
    });

    // Fecha no X ou clicando fora da caixa
    document.getElementById("modalMaquina").addEventListener("click", function (evento) {
        if (evento.target.id === "modalMaquina" || evento.target.closest("[data-fechar]")) {
            fecharModal();
        }
    });

    // Fecha com Esc
    document.addEventListener("keydown", function (evento) {
        if (evento.key === "Escape") {
            fecharModal();
        }
    });
}

function renderizarPainel(painel) {
    var maquinas = painel.maquinas;

    maquinasPorId = {};
    maquinas.forEach(function (m) { maquinasPorId[m.id] = m; });

    // Alerta = tudo que não está normal; piores primeiro, depois ordem alfabética
    var emAlerta = maquinas.filter(function (m) { return m.status !== "normal"; });
    emAlerta.sort(function (a, b) {
        if (ORDEM_ALERTA[a.status] !== ORDEM_ALERTA[b.status]) {
            return ORDEM_ALERTA[a.status] - ORDEM_ALERTA[b.status];
        }
        return a.nome.localeCompare(b.nome, "pt-BR", { numeric: true });
    });

    var normais = maquinas.filter(function (m) { return m.status === "normal"; });
    normais.sort(function (a, b) {
        return a.nome.localeCompare(b.nome, "pt-BR", { numeric: true });
    });

    var offline = maquinas.filter(function (m) { return m.status === "offline"; }).length;

    document.title = "Cryptosight | " + painel.farm.nome;
    document.getElementById("breadcrumbFarm").textContent = painel.farm.nome;
    document.getElementById("tituloFarm").textContent = painel.farm.nome;

    document.getElementById("cardOffline").textContent = offline;
    document.getElementById("cardAlerta").textContent = emAlerta.length;
    document.getElementById("cardOnline").textContent = maquinas.length - offline;
    document.getElementById("cardTotal").textContent = maquinas.length;

    document.getElementById("listaAlerta").innerHTML = emAlerta.length > 0
        ? emAlerta.map(montarLinha).join("")
        : montarVazio("Nenhuma máquina em alerta nesta farm.");

    document.getElementById("listaNormais").innerHTML = normais.length > 0
        ? normais.map(montarLinha).join("")
        : montarVazio("Nenhuma máquina normal nesta farm.");
}

function renderizarSelect(farms, idAtual) {
    var select = document.getElementById("selectFarm");
    select.innerHTML = farms.map(function (farm) {
        var selecionada = farm.id === idAtual ? " selected" : "";
        return "<option value='" + farm.id + "'" + selecionada + ">" + escaparHtml(farm.nome) + "</option>";
    }).join("");

    select.addEventListener("change", function () {
        window.location.href = "farm-noc.html?id=" + select.value;
    });
}

function pegarIdFarm() {
    var id = new URLSearchParams(window.location.search).get("id");
    return id ? Number(id) : 1;
}

function pegarIdEmpresa() {
    return sessionStorage.ID_EMPRESA;
}

<<<<<<< HEAD
//function estaLogado() {
 //   var id = sessionStorage.ID_EMPRESA;
 //   return id !== undefined && id !== null && id !== "" && id !== "undefined" && id !== "null";
//}
=======
// function estaLogado() {
//     var id = sessionStorage.ID_EMPRESA;
//     return id !== undefined && id !== null && id !== "" && id !== "undefined" && id !== "null";
// }
>>>>>>> 0978b626bfaad87699eba40a10df68d9a1293300

function buscarJson(url) {
    return fetch(url).then(function (resposta) {
        if (!resposta.ok) {
            throw new Error("Erro " + resposta.status + " em " + url);
        }
        return resposta.json();
    });
}

function carregarPagina() {
    if (!estaLogado()) {
        window.location = URL_LOGIN;
        return;
    }

    var idFarm = pegarIdFarm();

    configurarEventosModal();

    buscarJson(URL_LISTA_FARMS + pegarIdEmpresa())
        .then(function (farms) { renderizarSelect(farms, idFarm); })
        .catch(function (erro) { console.error(erro); });

    buscarJson(URL_PAINEL_FARM + pegarIdEmpresa() + "/" + idFarm)
        .then(renderizarPainel)
        .catch(function (erro) {
            console.error(erro);
            document.getElementById("listaAlerta").innerHTML = montarVazio("Não foi possível carregar os dados desta farm.");
            document.getElementById("listaNormais").innerHTML = "";
        });
}

carregarPagina();