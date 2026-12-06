
var URL_RESUMO_FARMS = "/noc/resumo/"; // + id_empresa

var URL_LOGIN = "login.html";

// ------------------------------------------------------------
// Formato dos dados que a API devolve em GET /noc/resumo/...
// Uma linha por farm. Os cards e o donut são calculados aqui no JS.
//   maquinas: total | online: com heartbeat válido | emAlerta: offline + crítico + atenção
//   status da farm: "critica" | "atencao" | "normal" (o pior entre as máquinas)
// ------------------------------------------------------------

var STATUS_FARM = {
    critica: { texto: "Crítica", classe: "badge bg-offline/15 text-offline" },
    atencao: { texto: "Atenção", classe: "badge bg-alerta/15 text-alerta" }
};

var STATUS_DESCONHECIDO = { texto: "Desconhecido", classe: "badge bg-borda/60 text-suave" };

var ORDEM_STATUS = { critica: 0, atencao: 1 };

var COR_ONLINE = "#1fcf9d";
var COR_OFFLINE = "#f2565f";
var COR_CARTAO = "#0c261e";
var COR_BORDA = "#1b4a3b";
var COR_TEXTO = "#e8f5f0";
var COR_TEXTO_SUAVE = "#7b9a8f";

var graficoConectividade = null;

function escaparHtml(texto) {
    return String(texto)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function numero(valor) {
    var n = Number(valor);
    return isNaN(n) ? 0 : n;
}

function definirTexto(id, texto) {
    var elemento = document.getElementById(id);
    if (elemento) {
        elemento.textContent = texto;
    }
}

function definirHtml(id, html) {
    var elemento = document.getElementById(id);
    if (elemento) {
        elemento.innerHTML = html;
    }
}

function textoMaquinas(total) {
    return total + (total === 1 ? " máquina" : " máquinas");
}

// ------------------------------------------------------------
// Montagem do HTML
// ------------------------------------------------------------
function montarLinhaAlerta(farm) {
    var status = STATUS_FARM[farm.status] || { texto: farm.status || STATUS_DESCONHECIDO.texto, classe: STATUS_DESCONHECIDO.classe };

    return "<a href='farm-noc.html?id=" + farm.id + "' class='grid grid-cols-[1.6fr_1fr_1fr_1fr_24px] items-center gap-4 border-b border-borda/60 px-1 py-4 text-sm transition-colors hover:bg-white/[0.03]'>"
        + "<span class='font-semibold'>" + escaparHtml(farm.nome) + "</span>"
        + "<span class='text-suave'>" + textoMaquinas(farm.maquinas) + "</span>"
        + "<span class='text-suave'>" + farm.emAlerta + " em alerta</span>"
        + "<span><span class='" + status.classe + "'>" + escaparHtml(status.texto) + "</span></span>"
        + "<span class='text-online'>›</span>"
        + "</a>";
}

function montarLinhaNormal(farm) {
    return "<a href='farm-noc.html?id=" + farm.id + "' class='flex items-center justify-between border-b border-borda/60 px-1 py-3.5 text-sm transition-colors hover:bg-white/[0.03]'>"
        + "<span>" + escaparHtml(farm.nome) + "</span>"
        + "<span class='text-xs text-suave'>" + textoMaquinas(farm.maquinas) + "</span>"
        + "</a>";
}

function montarVazio(mensagem) {
    return "<p class='px-1 py-8 text-center text-sm text-suave'>" + mensagem + "</p>";
}

// ------------------------------------------------------------
// Donut de conectividade (Chart.js)
// ------------------------------------------------------------
function desenharConectividade(online, offline, percentual) {
    var canvas = document.getElementById("graficoConectividade");
    var total = online + offline;

    if (!canvas) {
        return;
    }

    if (graficoConectividade !== null) {
        graficoConectividade.destroy();
        graficoConectividade = null;
    }

    canvas.setAttribute("aria-label", percentual + "% das máquinas online: " + online + " online e " + offline + " offline.");

    if (typeof Chart === "undefined") {
        console.warn("Chart.js não foi carregado; os números continuam visíveis nos chips.");
        return;
    }

    var semDados = total === 0;

    graficoConectividade = new Chart(canvas, {
        type: "doughnut",
        data: {
            labels: ["Online", "Offline"],
            datasets: [{
                data: semDados ? [1] : [online, offline],
                backgroundColor: semDados ? [COR_BORDA] : [COR_ONLINE, COR_OFFLINE],
                borderColor: COR_CARTAO,
                borderWidth: 2,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            cutout: "78%",
            plugins: {
                legend: { display: false },
                tooltip: {
                    enabled: !semDados,
                    backgroundColor: COR_CARTAO,
                    borderColor: COR_BORDA,
                    borderWidth: 1,
                    cornerRadius: 8,
                    padding: 10,
                    titleColor: COR_TEXTO_SUAVE,
                    bodyColor: COR_TEXTO,
                    titleFont: { size: 11, weight: "normal" },
                    bodyFont: { size: 12, weight: "bold" },
                    callbacks: {
                        title: function (itens) { return itens[0].label; },
                        label: function (item) {
                            var parte = total > 0 ? Math.round((item.parsed / total) * 100) : 0;
                            return item.parsed + (item.parsed === 1 ? " máquina" : " máquinas") + " (" + parte + "%)";
                        }
                    }
                }
            }
        }
    });
}

function renderizarOverview(farms) {
    var totalMaquinas = 0;
    var totalOnline = 0;

    farms.forEach(function (farm) {
        totalMaquinas += farm.maquinas;
        totalOnline += farm.online;
    });

    var totalOffline = totalMaquinas - totalOnline;
    var percentual = totalMaquinas > 0 ? Math.round((totalOnline / totalMaquinas) * 100) : 0;

    var farmsAlerta = farms.filter(function (f) { return f.status !== "normal"; });
    farmsAlerta.sort(function (a, b) {
        var ordemA = ORDEM_STATUS[a.status] !== undefined ? ORDEM_STATUS[a.status] : 99;
        var ordemB = ORDEM_STATUS[b.status] !== undefined ? ORDEM_STATUS[b.status] : 99;
        if (ordemA !== ordemB) {
            return ordemA - ordemB;
        }
        return b.emAlerta - a.emAlerta;
    });

    var farmsNormais = farms.filter(function (f) { return f.status === "normal"; });
    farmsNormais.sort(function (a, b) {
        return String(a.nome).localeCompare(String(b.nome), "pt-BR");
    });

    definirTexto("cardTotal", totalMaquinas);
    definirTexto("cardOnline", totalOnline);
    definirTexto("cardOffline", totalOffline);
    definirTexto("cardFarmsAlerta", farmsAlerta.length);
    definirTexto("cardFarmsMonitoradas", "De " + farms.length + " farms monitoradas");

    desenharConectividade(totalOnline, totalOffline, percentual);
    definirTexto("percentOnline", percentual + "%");
    definirTexto("chipOnline", totalOnline + " online");
    definirTexto("chipOffline", totalOffline + " offline");

    definirHtml("listaFarmsAlerta", farmsAlerta.length > 0
        ? farmsAlerta.map(montarLinhaAlerta).join("")
        : montarVazio("Nenhuma farm em alerta. Tudo funcionando normalmente."));

    definirHtml("listaFarmsNormais", farmsNormais.length > 0
        ? farmsNormais.map(montarLinhaNormal).join("")
        : montarVazio("Nenhuma farm sem alertas no momento."));
}

function renderizarSelect(farms) {
    var select = document.getElementById("selectFarm");
    if (!select) {
        return;
    }

    select.innerHTML = "<option value=''>Todas as farms</option>" + farms.map(function (farm) {
        return "<option value='" + farm.id + "'>" + escaparHtml(farm.nome) + "</option>";
    }).join("");

    select.addEventListener("change", function () {
        if (select.value !== "") {
            window.location.href = "farm-noc.html?id=" + select.value;
        }
    });
}

function pegarIdEmpresa() {
    return sessionStorage.ID_EMPRESA;
}

function estaLogado() {
    var id = sessionStorage.ID_EMPRESA;
    return id !== undefined && id !== null && id !== "" && id !== "undefined" && id !== "null";
}

function normalizarFarms(farms) {
    if (!Array.isArray(farms)) {
        throw new Error("A API não devolveu uma lista de farms");
    }

    return farms.map(function (farm) {
        return {
            id: farm.id,
            nome: farm.nome,
            status: farm.status,
            maquinas: numero(farm.maquinas),
            online: numero(farm.online),
            emAlerta: numero(farm.emAlerta)
        };
    });
}

function mostrarDados(dados) {
    var farms = normalizarFarms(dados);
    renderizarOverview(farms);
    renderizarSelect(farms);
}

function carregarPagina() {
    if (!estaLogado()) {
        window.location = URL_LOGIN;
        return;
    }

    fetch(URL_RESUMO_FARMS + pegarIdEmpresa())
        .then(function (resposta) {
            if (!resposta.ok) {
                throw new Error("Erro " + resposta.status);
            }
            return resposta.json();
        })
        .then(mostrarDados)
        .catch(function (erro) {
            console.error(erro);
            definirHtml("listaFarmsAlerta", montarVazio("Não foi possível carregar os dados das farms."));
        });
}

carregarPagina();