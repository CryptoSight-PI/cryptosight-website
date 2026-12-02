var express = require("express");
var router = express.Router();

var nocController = require("../controllers/nocController");

<<<<<<< HEAD
// NOC routes: KPIs, eficiência e medições
router.get("/kpis/:id_farm", function (req, res) { nocController.kpis(req, res); });
router.get("/eficiencia/:id_farm", function (req, res) { nocController.eficiencia(req, res); });
router.get("/eficiencia_agg/:id_farm", function (req, res) { nocController.eficienciaAgg(req, res); });
router.get("/medicao_rede/:id_farm", function (req, res) { nocController.medicaoRede(req, res); });
router.get("/medicao_rede_agg/:id_farm", function (req, res) { nocController.medicaoRedeAgg(req, res); });
=======
router.get("/resumo/:id_empresa", function (req, res) {
    nocController.resumo(req, res);
});

router.get("/painel/:id_empresa/:id_farm", function (req, res) {
    nocController.painel(req, res);
});

router.get("/trafego/:id_empresa/:id_maquina", function (req, res) {
    nocController.trafego(req, res);
});

// KPIs agregados (últimos 30 dias)
router.get("/kpis/:id_farm", function (req, res) {
    nocController.kpis(req, res);
});

// série de eficiência por máquina (últimos 30 dias)
router.get("/eficiencia/:id_farm", function (req, res) {
    nocController.eficiencia(req, res);
});

// medições de rede da farm (últimos 30 dias)
router.get("/medicao_rede/:id_farm", function (req, res) {
    nocController.medicaoRede(req, res);
});
>>>>>>> main

module.exports = router;
