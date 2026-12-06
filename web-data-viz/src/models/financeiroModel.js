var database = require("../database/config");

const TARIFA_KWH = 0.5;
const ESCALA_HASHRATE = 6;

async function buscarDadosBlockchain() {
    try {
        var resposta = await fetch("https://pro.startmining.io/api/market-summary");
        var dados = await resposta.json();

        if (!Number.isFinite(Number(dados.difficulty)) || !Number.isFinite(Number(dados.blockReward))) {
            throw new Error("Dados de blockchain invalidos");
        }

        return dados;
    } catch (erro) {
        console.log("Falha ao buscar dados de blockchain. Usando fallback.", erro.message);
        return {
            difficulty: 145000000000000,
            blockReward: 3.125
        };
    }
}

async function buscarCotacaoBitcoin() {
    try {
        var resposta = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=brl");
        if (!resposta.ok) {
            throw new Error("CoinGecko HTTP " + resposta.status);
        }

        var dadosPreco = await resposta.json();
        var cotacao = Number(dadosPreco?.bitcoin?.brl);

        if (!Number.isFinite(cotacao)) {
            throw new Error("Cotacao invalida na CoinGecko");
        }

        return cotacao;
    } catch (erro) {
        console.log("Falha ao buscar cotacao na CoinGecko.", erro.message);

        try {
            var respostaCoinbase = await fetch("https://api.coinbase.com/v2/exchange-rates?currency=BTC");

            if (!respostaCoinbase.ok) {
                throw new Error("Coinbase HTTP " + respostaCoinbase.status);
            }

            var dadosCoinbase = await respostaCoinbase.json();
            var cotacaoCoinbase = Number(dadosCoinbase?.data?.rates?.BRL);

            if (!Number.isFinite(cotacaoCoinbase)) {
                throw new Error("Cotacao invalida na Coinbase");
            }

            return cotacaoCoinbase;
        } catch (erroCoinbase) {
            console.log("Falha ao buscar cotacao na Coinbase. Usando fallback.", erroCoinbase.message);
            return 300000;
        }
    }
}

function calcularRendimentoReais(hashrate, dadosBlockchain, precoBitcoin) {
    var hashrateNumero = Number(hashrate);

    if (!Number.isFinite(hashrateNumero)) {
        return 0;
    }

    hashrateNumero = hashrateNumero * ESCALA_HASHRATE;

    if (hashrateNumero < 1000000000000) {
        hashrateNumero = hashrateNumero * (10 ** 12);
    }

    var hash = (hashrateNumero * dadosBlockchain.blockReward * 86400) / (dadosBlockchain.difficulty * (2 ** 32));
    return hash * precoBitcoin;
}

async function getRendimentoMaquina(id_empresa, tempo) {
    var instrucaoSql = `SELECT e.id_maquina as maquina, m.id_sessao as sessao, s.id_farm as farm, avg(e.hashrate) as hashrate, date(e.timestamp_medicao) as dia FROM eficiencia_maquina e JOIN maquina m on e.id_maquina = m.id JOIN sessao s on m.id_sessao = s.id JOIN farm f on s.id_farm = f.id WHERE f.id_empresa = ${id_empresa} and date(e.timestamp_medicao) >= DATE_SUB(CURDATE(), INTERVAL ${tempo} DAY) group by date(e.timestamp_medicao), e.id_maquina;`;

    console.log("Executando instrução: " + instrucaoSql);

    var hashrate = await database.executar(instrucaoSql);
    var dadosBlockchain = await buscarDadosBlockchain();
    var precoBitcoin = await buscarCotacaoBitcoin();

    return hashrate.map(function (dados) {
        return {
            tipo: "rendimento",
            maquina: dados.maquina,
            sessao: dados.sessao,
            farm: dados.farm,
            hashrate: Number(dados.hashrate),
            rendimento: calcularRendimentoReais(dados.hashrate, dadosBlockchain, precoBitcoin),
            dia: dados.dia
        };
    });
}

async function getRendimentoSessao(id_empresa, tempo) {
    var instrucaoSql = `SELECT m.id_sessao as sessao, s.id_farm as farm, avg(e.hashrate) as hashrate, date(e.timestamp_medicao) as dia FROM eficiencia_maquina e JOIN maquina m on e.id_maquina = m.id JOIN sessao s on m.id_sessao = s.id JOIN farm f on s.id_farm = f.id WHERE f.id_empresa = ${id_empresa} and date(e.timestamp_medicao) >= DATE_SUB(CURDATE(), INTERVAL ${tempo} DAY) group by date(e.timestamp_medicao), m.id_sessao;`;

    console.log("Executando instrução: " + instrucaoSql);

    var hashrate = await database.executar(instrucaoSql);
    var dadosBlockchain = await buscarDadosBlockchain();
    var precoBitcoin = await buscarCotacaoBitcoin();

    return hashrate.map(function (dados) {
        return {
            tipo: "rendimento",
            sessao: dados.sessao,
            farm: dados.farm,
            hashrate: Number(dados.hashrate),
            rendimento: calcularRendimentoReais(dados.hashrate, dadosBlockchain, precoBitcoin),
            dia: dados.dia
        };
    });
}

async function getRendimentoFarm(id_empresa, tempo) {
    var instrucaoSql = `SELECT base.farm, base.dia, SUM(base.hashrate_maquina) as hashrate FROM (SELECT s.id_farm as farm, e.id_maquina as maquina, date(e.timestamp_medicao) as dia, avg(e.hashrate) as hashrate_maquina FROM eficiencia_maquina e JOIN maquina m on e.id_maquina = m.id JOIN sessao s on m.id_sessao = s.id JOIN farm f on s.id_farm = f.id WHERE f.id_empresa = ${id_empresa} and date(e.timestamp_medicao) >= DATE_SUB(CURDATE(), INTERVAL ${tempo} DAY) GROUP BY s.id_farm, e.id_maquina, date(e.timestamp_medicao)) as base GROUP BY base.farm, base.dia ORDER BY base.dia;`;

    console.log("Executando instrução: " + instrucaoSql);

    var hashrate = await database.executar(instrucaoSql);
    var dadosBlockchain = await buscarDadosBlockchain();
    var precoBitcoin = await buscarCotacaoBitcoin();

    return hashrate.map(function (dados) {
        return {
            tipo: "rendimento",
            farm: dados.farm,
            hashrate: Number(dados.hashrate),
            rendimento: calcularRendimentoReais(dados.hashrate, dadosBlockchain, precoBitcoin),
            dia: dados.dia
        };
    });
}

function getPagamentos(id_empresa, tempo){
    instrucaoSql = `SELECT f.nome, u.nome, p.valor, p.categoria, p.data_hora_pagamento, f.id FROM pagamento p JOIN usuario u on p.id_usuario = u.id JOIN farm f on p.id_farm = f.id WHERE f.id_empresa = ${id_empresa} && p.data_hora_pagamento >= DATE_SUB(CURDATE(), INTERVAL ${tempo} DAY)`    
    
    console.log("Executando instrução: " + instrucaoSql)
    return database.executar(instrucaoSql);
}

function getAlugueis(id_empresa){
    instrucaoSql = `SELECT id, aluguel, dia_pagamento_aluguel FROM farm WHERE id_empresa = ${id_empresa}`
    
    console.log("Executando instrução: " + instrucaoSql)
    return database.executar(instrucaoSql);
}

function getGastosEnergia(id_empresa, tempo){
    instrucaoSql = `SELECT ep.id_maquina as maquina, m.id_sessao as sessao, s.id_farm as farm, date(ep.hora_registro) as dia, avg(ep.soma_energia) * 24 * ${TARIFA_KWH} as gasto_energia FROM energia_pue ep JOIN maquina m on ep.id_maquina = m.id JOIN sessao s on m.id_sessao = s.id JOIN farm f on s.id_farm = f.id WHERE f.id_empresa = ${id_empresa} and date(ep.hora_registro) >= DATE_SUB(CURDATE(), INTERVAL ${tempo} DAY) GROUP BY ep.id_maquina, m.id_sessao, s.id_farm, date(ep.hora_registro) ORDER BY dia;`
    
    console.log("Executando instrução: " + instrucaoSql)
    return database.executar(instrucaoSql);
}

module.exports = {
getRendimentoMaquina,
getRendimentoSessao,
getAlugueis,
getPagamentos,
getGastosEnergia,
getRendimentoFarm
}
