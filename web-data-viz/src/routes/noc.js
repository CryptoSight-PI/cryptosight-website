var express = require("express");
var router = express.Router();

var nocController = require("../controllers/nocController");

// NOC routes: KPIs, eficiência e medições
router.get("/kpis/:id_farm", function (req, res) { nocController.kpis(req, res); });
router.get("/eficiencia/:id_farm", function (req, res) { nocController.eficiencia(req, res); });
router.get("/eficiencia_agg/:id_farm", function (req, res) { nocController.eficienciaAgg(req, res); });
router.get("/medicao_rede/:id_farm", function (req, res) { nocController.medicaoRede(req, res); });
router.get("/medicao_rede_agg/:id_farm", function (req, res) { nocController.medicaoRedeAgg(req, res); });

module.exports = router;
