const { S3Client, GetObjectCommand } = require("@aws-sdk/client-s3");

const bucketGold = process.env.AWS_BUCKET_GOLD;

const s3 = new S3Client({
    region: process.env.AWS_DEFAULT_REGION
});

function buscarJson(caminho) {
    return s3.send(new GetObjectCommand({
        Bucket: bucketGold,
        Key: caminho
    }))
        .then(function (resposta) {
            return resposta.Body.transformToString();
        })
        .then(function (conteudo) {
            return JSON.parse(conteudo);
        })
        .catch(function (erro) {
            throw new Error("Erro ao buscar arquivo: " + caminho + " (" + erro.name + ")");
        });
}

function montarPastas(idEmpresa, nomeEmpresa, idFarm, idSessao, idRig) {
    // Key do S3 é o nome literal, sem encodeURIComponent
    const pastaEmpresa = idEmpresa + "/" + nomeEmpresa + "/operacional";

    const pastaRig = pastaEmpresa
        + "/especifico/farm=" + idFarm
        + "/sessao=" + idSessao
        + "/maquina=" + idRig;

    return { pastaEmpresa, pastaRig };
}

function buscarOperacional(idEmpresa, nomeEmpresa, idFarm, idSessao, idRig) {
    const { pastaEmpresa, pastaRig } = montarPastas(idEmpresa, nomeEmpresa, idFarm, idSessao, idRig);

    return Promise.all([
        buscarJson(pastaRig + "/tempo_real/atual.json"),
        buscarJson(pastaEmpresa + "/catalogo/limites.json"),
        buscarJson(pastaRig + "/tempo_real/status.json"),
        buscarJson(pastaRig + "/previsoes/previsoes.json")
    ]).then((respostas) => {
        return {
            atual: respostas[0],
            limites: respostas[1],
            status: respostas[2],
            previsoes: respostas[3]
        };
    });
}

function buscarHistorico(idEmpresa, nomeEmpresa, idFarm, idSessao, idRig) {
    const { pastaRig } = montarPastas(idEmpresa, nomeEmpresa, idFarm, idSessao, idRig);

    return Promise.all([
        buscarJson(pastaRig + "/janelas/24h/metricas.json"),
        buscarJson(pastaRig + "/janelas/7d/metricas.json"),
        buscarJson(pastaRig + "/janelas/30d/metricas.json"),

        buscarJson(pastaRig + "/janelas/24h/picos.json"),
        buscarJson(pastaRig + "/janelas/7d/picos.json"),
        buscarJson(pastaRig + "/janelas/30d/picos.json")
    ]).then((respostas) => {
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