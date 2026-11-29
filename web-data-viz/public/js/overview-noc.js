// ============================================================
// overview-noc.js - visão geral de todas as farms da empresa
// Troque USAR_MOCK para false quando a rota da API existir.
// ============================================================

var USAR_MOCK = true;

// Rota que ainda precisa ser criada no Express
var URL_RESUMO_FARMS = "/noc/resumo/"; // + id_empresa

// ------------------------------------------------------------
// Dados de exemplo (mesmo formato que a API vai devolver)
// Uma linha por farm. Os cards e o donut são calculados aqui no JS.
//   maquinas: total | online: com heartbeat válido | emAlerta: offline + crítico + atenção
//   status da farm: "critica" | "atencao" | "normal" (o pior entre as máquinas)
// ------------------------------------------------------------
var MOCK_FARMS = [
    { id: 1, nome: "Farm São Paulo", maquinas: 24, online: 22, emAlerta: 2, status: "critica" },
    { id: 2, nome: "Farm Campinas", maquinas: 18, online: 18, emAlerta: 1, status: "atencao" },
    { id: 3, nome: "Farm Curitiba", maquinas: 16, online: 16, emAlerta: 1, status: "atencao" },
    { id: 4, nome: "Farm Santos", maquinas: 22, online: 22, emAlerta: 0, status: "normal" },
    { id: 5, nome: "Farm Recife", maquinas: 14, online: 14, emAlerta: 0, status: "normal" },
    { id: 6, nome: "Farm Goiânia", maquinas: 12, online: 12, emAlerta: 0, status: "normal" }
];

// ------------------------------------------------------------
// Aparência de cada status (classes completas para o Tailwind enxergar)
// ------------------------------------------------------------
var STATUS_FARM = {
    critica: { texto: "Crítica", classe: "badge bg-offline/15 text-offline" },
    atencao: { texto: "Atenção", classe: "badge bg-alerta/15 text-alerta" }
};

var ORDEM_STATUS = { critica: 0, atencao: 1 };
var CIRCUNFERENCIA = 2 * Math.PI * 50; // raio 50 do SVG do donut

// ------------------------------------------------------------
// Montagem do HTML
// ------------------------------------------------------------
function textoMaquinas(total) {
    return total + (total === 1 ? " máquina" : " máquinas");
}

function montarLinhaAlerta(farm) {
    var status = STATUS_FARM[farm.status];

    return "<a href='farm-noc.html?id=" + farm.id + "' class='grid grid-cols-[1.6fr_1fr_1fr_1fr_24px] items-center gap-4 border-b border-borda/60 px-1 py-4 text-sm transition-colors hover:bg-white/[0.03]'>"
        + "<span class='font-semibold'>" + farm.nome + "</span>"
        + "<span class='text-suave'>" + textoMaquinas(farm.maquinas) + "</span>"
        + "<span class='text-suave'>" + farm.emAlerta + " em alerta</span>"
        + "<span><span class='" + status.classe + "'>" + status.texto + "</span></span>"
        + "<span class='text-online'>›</span>"
        + "</a>";
}

function montarLinhaNormal(farm) {
    return "<a href='farm-noc.html?id=" + farm.id + "' class='flex items-center justify-between border-b border-borda/60 px-1 py-3.5 text-sm transition-colors hover:bg-white/[0.03]'>"
        + "<span>" + farm.nome + "</span>"
        + "<span class='text-xs text-suave'>" + textoMaquinas(farm.maquinas) + "</span>"
        + "</a>";
}

function montarVazio(mensagem) {
    return "<p class='px-1 py-8 text-center text-sm text-suave'>" + mensagem + "</p>";
}

// ------------------------------------------------------------
// Render da página
// ------------------------------------------------------------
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
        if (ORDEM_STATUS[a.status] !== ORDEM_STATUS[b.status]) {
            return ORDEM_STATUS[a.status] - ORDEM_STATUS[b.status];
        }
        return b.emAlerta - a.emAlerta;
    });

    var farmsNormais = farms.filter(function (f) { return f.status === "normal"; });
    farmsNormais.sort(function (a, b) {
        return a.nome.localeCompare(b.nome, "pt-BR");
    });

    // Cards
    document.getElementById("cardTotal").textContent = totalMaquinas;
    document.getElementById("cardOnline").textContent = totalOnline;
    document.getElementById("cardOffline").textContent = totalOffline;
    document.getElementById("cardFarmsAlerta").textContent = farmsAlerta.length;
    document.getElementById("cardFarmsMonitoradas").textContent = "De " + farms.length + " farms monitoradas";

    // Donut
    var tamanhoArco = (percentual / 100) * CIRCUNFERENCIA;
    document.getElementById("arcoOnline").setAttribute("stroke-dasharray", tamanhoArco + " " + CIRCUNFERENCIA);
    document.getElementById("percentOnline").textContent = percentual + "%";
    document.getElementById("chipOnline").textContent = totalOnline + " online";
    document.getElementById("chipOffline").textContent = totalOffline + " offline";

    // Listas
    document.getElementById("listaFarmsAlerta").innerHTML = farmsAlerta.length > 0
        ? farmsAlerta.map(montarLinhaAlerta).join("")
        : montarVazio("Nenhuma farm em alerta. Tudo funcionando normalmente.");

    document.getElementById("listaFarmsNormais").innerHTML = farmsNormais.length > 0
        ? farmsNormais.map(montarLinhaNormal).join("")
        : montarVazio("Nenhuma farm sem alertas no momento.");
}

function renderizarSelect(farms) {
    var select = document.getElementById("selectFarm");

    select.innerHTML = "<option value=''>Todas as farms</option>" + farms.map(function (farm) {
        return "<option value='" + farm.id + "'>" + farm.nome + "</option>";
    }).join("");

    // Escolher uma farm abre a página de detalhe dela
    select.addEventListener("change", function () {
        if (select.value !== "") {
            window.location.href = "farm-noc.html?id=" + select.value;
        }
    });
}

// ------------------------------------------------------------
// Busca de dados
// ------------------------------------------------------------
function pegarIdEmpresa() {
    // Ajuste para o nome que o seu login realmente usa no sessionStorage
    return sessionStorage.ID_EMPRESA;
}

function mostrarDados(farms) {
    renderizarSelect(farms);
    renderizarOverview(farms);
}

function carregarPagina() {
    if (USAR_MOCK) {
        mostrarDados(MOCK_FARMS);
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
            document.getElementById("listaFarmsAlerta").innerHTML = montarVazio("Não foi possível carregar os dados das farms.");
        });
}

carregarPagina();