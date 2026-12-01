var maquinasModel = require("../models/maquinasModel");

function buscarOperacional(req, res) {
    var idEmpresa = req.params.idEmpresa;
    var nomeEmpresa = req.params.nomeEmpresa;
    var idFarm = req.params.idFarm;
    var idSessao = req.params.idSessao;
    var idRig = req.params.idRig;

    maquinasModel.buscarOperacional(
        idEmpresa,
        nomeEmpresa,
        idFarm,
        idSessao,
        idRig
    ).then(function (dados) {
            res.json(dados);
        })
        .catch(function (erro) {
            console.log("Erro ao buscar dados operacionais:", erro);
            res.status(500).json({
                erro: "Erro ao buscar dados operacionais."
            });
        });
}

function buscarHistorico(req, res) {
    var idEmpresa = req.params.idEmpresa;
    var nomeEmpresa = req.params.nomeEmpresa;
    var idFarm = req.params.idFarm;
    var idSessao = req.params.idSessao;
    var idRig = req.params.idRig;

    maquinasModel.buscarHistorico(
        idEmpresa,
        nomeEmpresa,
        idFarm,
        idSessao,
        idRig
    ).then(function (dados) {
            res.json(dados);
        })
        .catch(function (erro) {
            console.log("Erro ao buscar histórico:", erro);
            res.status(500).json({
                erro: "Erro ao buscar histórico."
            });
        });
}

module.exports = {
    buscarOperacional,
    buscarHistorico
};