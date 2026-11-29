var nocModel = require("../models/nocModel");

function lerId(valor) {
    var numero = Number(valor);

    if (Number.isInteger(numero) && numero > 0) {
        return numero;
    }
    return null;
}

function resumo(req, res) {
    var idEmpresa = lerId(req.params.id_empresa);

    if (idEmpresa === null) {
        return res.status(400).json({ erro: "id_empresa inválido" });
    }

    nocModel.resumoDasFarms(idEmpresa)
        .then(function (farms) {
            res.status(200).json(farms);
        })
        .catch(function (erro) {
            console.log("Erro ao montar o resumo das farms:", erro);
            res.status(500).json({ erro: "Erro ao buscar os dados das farms" });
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

module.exports = {
    resumo,
    painel,
    trafego
};