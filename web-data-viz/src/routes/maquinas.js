var express = require("express");
var router = express.Router();

var maquinasController = require("../controllers/maquinasController");

router.get("/operacional/:idEmpresa/:nomeEmpresa/:idFarm/:idSessao/:idRig", maquinasController.buscarOperacional);

router.get("/historico/:idEmpresa/:nomeEmpresa/:idFarm/:idSessao/:idRig", maquinasController.buscarHistorico);

module.exports = router;