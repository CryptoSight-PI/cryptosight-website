var financeiroModel = require("../models/financeiroModel");

function getRendimentoMaquina(req, res) {
    var id_empresa = req.body.id_empresa;
    var tempo = req.body.tempo;

    if (id_empresa == undefined) {
        res.status(400).send("id_empresa está undefined!");
    } else if (tempo == undefined) {
        res.status(400).send("tempo está undefined!");
    } else {
        financeiroModel.getRendimentoMaquina(id_empresa, tempo)
            .then(function (resultado) {
                res.status(200).json(resultado);
            })
            .catch(function (erro) {
                console.log(erro);
                res.status(500).json(erro.sqlMessage);
            });
    }
}

function getRendimentoSessao(req, res) {
    var id_empresa = req.body.id_empresa;
    var tempo = req.body.tempo;

    if (id_empresa == undefined) {
        res.status(400).send("id_empresa está undefined!");
    } else if (tempo == undefined) {
        res.status(400).send("tempo está undefined!");
    } else {
        financeiroModel.getRendimentoSessao(id_empresa, tempo)
            .then(function (resultado) {
                res.status(200).json(resultado);
            })
            .catch(function (erro) {
                console.log(erro);
                res.status(500).json(erro.sqlMessage);
            });
    }
}

function getRendimentoFarm(req, res) {
    var id_empresa = req.body.id_empresa;
    var tempo = req.body.tempo;

    if (id_empresa == undefined) {
        res.status(400).send("id_empresa está undefined!");
    } else if (tempo == undefined) {
        res.status(400).send("tempo está undefined!");
    } else {
        financeiroModel.getRendimentoFarm(id_empresa, tempo)
            .then(function (resultado) {
                res.status(200).json(resultado);
            })
            .catch(function (erro) {
                console.log(erro);
                res.status(500).json(erro.sqlMessage);
            });
    }
}

function getPagamentos(req, res) {
    var id_empresa = req.body.id_empresa;
    var tempo = req.body.tempo;

    if (id_empresa == undefined) {
        res.status(400).send("id_empresa está undefined!");
    } else if (tempo == undefined) {
        res.status(400).send("tempo está undefined!");
    } else {
        financeiroModel.getPagamentos(id_empresa, tempo)
            .then(function (resultado) {
                res.status(200).json(resultado);
            })
            .catch(function (erro) {
                console.log(erro);
                res.status(500).json(erro.sqlMessage);
            });
    }
}

function getAlugueis(req, res) {
    var id_empresa = req.body.id_empresa;

    if (id_empresa == undefined) {
        res.status(400).send("id_empresa está undefined!");
    } else {
        financeiroModel.getAlugueis(id_empresa)
            .then(function (resultado) {
                res.status(200).json(resultado);
            })
            .catch(function (erro) {
                console.log(erro);
                res.status(500).json(erro.sqlMessage);
            });
    }
}

function getGastosEnergia(req, res) {
    var id_empresa = req.body.id_empresa;
    var tempo = req.body.tempo;

    if (id_empresa == undefined) {
        res.status(400).send("id_empresa está undefined!");
    } else if (tempo == undefined) {
        res.status(400).send("tempo está undefined!");
    } else {
        financeiroModel.getGastosEnergia(id_empresa, tempo)
            .then(function (resultado) {
                res.status(200).json(resultado);
            })
            .catch(function (erro) {
                console.log(erro);
                res.status(500).json(erro.sqlMessage);
            });
    }
}

module.exports = {
    getRendimentoMaquina,
    getRendimentoSessao,
    getRendimentoFarm,
    getPagamentos,
    getAlugueis,
    getGastosEnergia
};
