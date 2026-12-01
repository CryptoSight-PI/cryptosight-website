var URL_GOLD = process.env.URL_GOLD_env;

function buscarJson(url) {
    return fetch(url)
        .then(function (resposta) {
            if (!resposta.ok) {
                throw new Error("Erro ao buscar arquivo: " + url);
            }

            return resposta.json();
        });
}

function buscarOperacional(idEmpresa, nomeEmpresa, idFarm, idSessao, idRig) {
    var pastaEmpresa = URL_GOLD + "/" + idEmpresa + "/" + encodeURIComponent(nomeEmpresa) + "/operacional";

    var pastaRig = pastaEmpresa
        + "/especifico/farm=" + idFarm
        + "/sessao=" + idSessao
        + "/maquina=" + idRig;

    return Promise.all([
        buscarJson(pastaRig + "/tempo_real/atual.json"),
        buscarJson(pastaEmpresa + "/catalogo/limites.json"),
        buscarJson(pastaRig + "/tempo_real/status.json"),
        buscarJson(pastaRig + "/previsoes/previsoes.json")
    ])
        .then(function (respostas) {
            return {
                atual: respostas[0],
                limites: respostas[1],
                status: respostas[2],
                previsoes: respostas[3]
            };
        });
}

function buscarHistorico(idEmpresa, nomeEmpresa, idFarm, idSessao, idRig) {
    var pastaEmpresa = URL_GOLD + "/" + idEmpresa + "/" + encodeURIComponent(nomeEmpresa) + "/operacional";

    var pastaRig = pastaEmpresa
        + "/especifico/farm=" + idFarm
        + "/sessao=" + idSessao
        + "/maquina=" + idRig;

    return Promise.all([
        buscarJson(pastaRig + "/janelas/24h/metricas.json"),
        buscarJson(pastaRig + "/janelas/7d/metricas.json"),
        buscarJson(pastaRig + "/janelas/30d/metricas.json"),

        buscarJson(pastaRig + "/janelas/24h/picos.json"),
        buscarJson(pastaRig + "/janelas/7d/picos.json"),
        buscarJson(pastaRig + "/janelas/30d/picos.json")
    ]).then( (respostas) => {
            return {
                metricas: {
                    "24h": respostas[0],
                    "7d": respostas[1],
                    "30d": respostas[2]
                },

                picos: {
                    "24h": respostas[3],
                    "7d": respostas[4],
                    "30d": respostas[5]
                }
            };
        });
}

module.exports = {
    buscarOperacional,
    buscarHistorico
};