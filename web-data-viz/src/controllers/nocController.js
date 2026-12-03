// Controller NOC: endpoints para KPIs, eficiência e medições
var nocModel = require("../models/nocModel");

// ===== feat/dash-vin =====

function lerId(valor) {
    var numero = Number(valor);

    if (Number.isInteger(numero) && numero > 0) {
        return numero;
    }
    return null;
}

function resumo(req, res) {
    var idEmpresa = lerId(req.params.id_empresa);

    console.log("================================");
    console.log("REQUISIÇÃO: RESUMO DAS FARMS");
    console.log("ID EMPRESA:", idEmpresa);
    console.log("================================");

    if (idEmpresa === null) {
        return res.status(400).json({
            erro: "id_empresa inválido"
        });
    }

    nocModel.resumoDasFarms(idEmpresa)
        .then(function (farms) {
            console.log("Farms encontradas:", farms);
            res.status(200).json(farms);
        })
        .catch(function (erro) {
            console.error("ERRO NO RESUMO DAS FARMS:");
            console.error(erro);

            res.status(500).json({
                erro: erro.message,
                sqlMessage: erro.sqlMessage,
                code: erro.code
            });
        });
}

function painel(req, res) {
    var idEmpresa = lerId(req.params.id_empresa);
    var idFarm = lerId(req.params.id_farm);

    if (idEmpresa === null || idFarm === null) {
        return res.status(400).json({ erro: "id_empresa ou id_farm inválido" });
    }

    nocModel.painelDaFarm(idEmpresa, idFarm)
        .then(function (resultado) {
            if (resultado === null) {
                return res.status(404).json({ erro: "Farm não encontrada" });
            }
            res.status(200).json(resultado);
        })
        .catch(function (erro) {
            console.log("Erro ao montar o painel da farm:", erro);
            res.status(500).json({ erro: "Erro ao buscar os dados da farm" });
        });
}

function trafego(req, res) {
    var idEmpresa = lerId(req.params.id_empresa);
    var idMaquina = lerId(req.params.id_maquina);

    if (idEmpresa === null || idMaquina === null) {
        return res.status(400).json({ erro: "id_empresa ou id_maquina inválido" });
    }

    nocModel.historicoDeTrafego(idEmpresa, idMaquina)
        .then(function (historico) {
            res.status(200).json(historico);
        })
        .catch(function (erro) {
            console.log("Erro ao buscar o histórico de tráfego:", erro);
            res.status(500).json({ erro: "Erro ao buscar o histórico de tráfego" });
        });
}

// ===== main =====

function kpis(req, res) {
    var id_farm = req.params.id_farm;
    var period = req.query.period || '30d';

    if (id_farm == undefined) {
        res.status(400).send("O id_farm está undefined!");
        return;
    }

    if (!['24h','7d','30d'].includes(period)) {
        res.status(400).send("Período inválido. Use 24h, 7d ou 30d");
        return;
    }

    nocModel.getKPIs(id_farm, period)
        .then(function (result) {
            if (result.length == 0) {
                res.json({});
            } else {
                res.json(result[0]);
            }
        }).catch(function (error) {
            res.status(500).json(error.sqlMessage);
        });
}

function eficiencia(req, res) {
    var id_farm = req.params.id_farm;
    var period = req.query.period || '30d';

    if (id_farm == undefined) {
        res.status(400).send("O id_farm está undefined!");
        return;
    }

    if (!['24h','7d','30d'].includes(period)) {
        res.status(400).send("Período inválido. Use 24h, 7d ou 30d");
        return;
    }

    nocModel.getEficiencia(id_farm, period)
        .then(function (result) {
            res.json(result);
        }).catch(function (error) {
            res.status(500).json(error.sqlMessage);
        });
}

function eficienciaAgg(req, res) {
    var id_farm = req.params.id_farm;
    var period = req.query.period || '30d';

    if (id_farm == undefined) {
        res.status(400).send("O id_farm está undefined!");
        return;
    }

    if (!['24h','7d','30d'].includes(period)) {
        res.status(400).send("Período inválido. Use 24h, 7d ou 30d");
        return;
    }

    // escolhe bucket (segundos) para limitar pontos ~200
    const periodSeconds = (period === '24h') ? 24*3600 : (period === '7d') ? 7*24*3600 : 30*24*3600;
    const candidates = [1, 60, 300, 900, 1800, 3600, 86400];
    let bucket = 1;
    for (let c of candidates) {
        const pts = Math.ceil(periodSeconds / c);
        if (pts <= 200) { bucket = c; break; }
    }
    if (!bucket) bucket = 3600;

    nocModel.getEficienciaAggregated(id_farm, period, bucket)
        .then(function (result) {
            res.json(result);
        }).catch(function (error) {
            res.status(500).json(error.sqlMessage);
        });
}

function medicaoRede(req, res) {
    var id_farm = req.params.id_farm;
    var period = req.query.period || '30d';

    if (id_farm == undefined) {
        res.status(400).send("O id_farm está undefined!");
        return;
    }

    if (!['24h','7d','30d'].includes(period)) {
        res.status(400).send("Período inválido. Use 24h, 7d ou 30d");
        return;
    }

    nocModel.getMedicaoRede(id_farm, period)
        .then(function (result) {
            res.json(result);
        }).catch(function (error) {
            res.status(500).json(error.sqlMessage);
        });
}

function medicaoRedeAgg(req, res) {
    var id_farm = req.params.id_farm;
    var period = req.query.period || '30d';

    if (id_farm == undefined) {
        res.status(400).send("O id_farm está undefined!");
        return;
    }

    if (!['24h','7d','30d'].includes(period)) {
        res.status(400).send("Período inválido. Use 24h, 7d ou 30d");
        return;
    }

    const periodSeconds = (period === '24h') ? 24*3600 : (period === '7d') ? 7*24*3600 : 30*24*3600;
    const candidates = [1, 60, 300, 900, 1800, 3600, 86400];
    let bucket = 1;
    for (let c of candidates) {
        const pts = Math.ceil(periodSeconds / c);
        if (pts <= 200) { bucket = c; break; }
    }
    if (!bucket) bucket = 3600;

    nocModel.getMedicaoRedeAggregated(id_farm, period, bucket)
        .then(function (result) {
            res.json(result);
        }).catch(function (error) {
            res.status(500).json(error.sqlMessage);
        });
}

module.exports = {
    resumo,
    painel,
    trafego,
    kpis,
    eficiencia,
    eficienciaAgg,
    medicaoRede,
    medicaoRedeAgg
};
