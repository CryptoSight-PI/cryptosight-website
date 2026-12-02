var express = require("express");
var router = express.Router();

var javaApiController = require("../controllers/javaApiController");

router.post("/empresa", function (req, res) {
    javaApiController.enviarEmpresa(req, res);
});

router.get("/energia", function (req, res) {
    javaApiController.buscarEnergia(req, res);
});

router.get("/energia/pue-geral", function (req, res) {
    javaApiController.buscarPueGeral(req, res);
});

module.exports = router;