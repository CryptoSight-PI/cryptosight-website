var express = require("express");
var router = express.Router();

var financeiroController = require("../controllers/financeiroController.js");

router.post("/getRendimentoMaquina", function (req, res) {
    financeiroController.getRendimentoMaquina(req, res);
});

router.post("/getRendimentoSessao", function (req, res) {
    financeiroController.getRendimentoSessao(req, res);
});

router.post("/getRendimentoFarm", function (req, res) {
    financeiroController.getRendimentoFarm(req, res);
});

router.post("/getPagamentos", function (req, res) {
    financeiroController.getPagamentos(req, res);
});

router.post("/getAlugueis", function (req, res) {
    financeiroController.getAlugueis(req, res);
});

router.post("/getGastosEnergia", function (req, res) {
    financeiroController.getGastosEnergia(req, res);
});

module.exports = router;
