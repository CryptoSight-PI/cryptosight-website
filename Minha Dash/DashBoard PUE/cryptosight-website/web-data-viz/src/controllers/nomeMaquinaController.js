
var nomeMaquinaModel = require("../models/nomeMaquinaModel");

function buscarNomes(req, res) {

    var idEmpresa = Number(req.query.idEmpresa);

    if (!Number.isInteger(idEmpresa) || idEmpresa <= 0) {
        return res.status(400).json({
            erro: "ID da empresa inválido."
        });
    }

    nomeMaquinaModel.buscarNomes(idEmpresa)
        .then(function (resultado) {
            res.status(200).json(resultado);
        })
        .catch(function (erro) {
            console.log(erro);
            res.status(500).json(erro.sqlMessage || erro);
        });
}

module.exports = {
    buscarNomes
};
