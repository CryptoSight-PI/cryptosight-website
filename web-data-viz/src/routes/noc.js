var express = require("express");
var router = express.Router();

var nocController = require("../controllers/nocController");

router.get("/resumo/:id_empresa", function (req, res) {
    nocController.resumo(req, res);
});

router.get("/painel/:id_empresa/:id_farm", function (req, res) {
    nocController.painel(req, res);
});

router.get("/trafego/:id_empresa/:id_maquina", function (req, res) {
    nocController.trafego(req, res);
});

module.exports = router;