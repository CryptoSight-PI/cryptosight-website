var javaApiModel = require("../models/javaApiModel");

async function responder(res, promessa) {
    try {
        var r = await promessa;
        res.status(r.status).type("json").send(r.corpo);
    } catch (erro) {
        console.log("Erro ao falar com o Java:", erro);
        res.status(502).json({ erro: "Servidor Java indisponível" });
    }
}

function idValido(valor) {
    var id = Number(valor);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function enviarEmpresa(req, res) {
    var id = idValido(req.body.empresaId);
    if (!id) return res.status(400).json({ erro: "empresaId inválido" });
    responder(res, javaApiModel.enviarEmpresa(id));
}

function buscarEnergia(req, res) {
    var id = idValido(req.query.idEmpresa);
    if (!id) return res.status(400).json({ erro: "idEmpresa inválido" });
    responder(res, javaApiModel.buscarEnergia(id));
}

function buscarPueGeral(req, res) {
    var id = idValido(req.query.idEmpresa);
    if (!id) return res.status(400).json({ erro: "idEmpresa inválido" });
    responder(res, javaApiModel.buscarPueGeral(id));
}

module.exports = { enviarEmpresa, buscarEnergia, buscarPueGeral };