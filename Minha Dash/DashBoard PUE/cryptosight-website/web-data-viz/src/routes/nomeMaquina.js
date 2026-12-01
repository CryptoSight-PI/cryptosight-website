
var express = require("express");
var router = express.Router();

var nomeMaquinaController =
    require("../controllers/nomeMaquinaController");

router.get("/buscar", function (req, res) {
    nomeMaquinaController.buscarNomes(req, res);
});

module.exports = router;
