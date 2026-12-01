// Controller NOC: endpoints para KPIs, eficiência e medições
var nocModel = require("../models/nocModel");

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
    kpis,
    eficiencia,
    eficienciaAgg,
    medicaoRede
    ,medicaoRedeAgg
};
