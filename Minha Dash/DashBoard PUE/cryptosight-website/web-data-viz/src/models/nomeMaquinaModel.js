
var database = require("../database/config");

function buscarNomes(idEmpresa) {

    var instrucaoSql = `
        SELECT
            m.id AS id_maquina,
            f.nome AS nome_farm
        FROM maquina m
        INNER JOIN sessao s ON m.id_sessao = s.id
        INNER JOIN farm f ON s.id_farm = f.id
        WHERE f.id_empresa = ${idEmpresa}
        ORDER BY m.id;
    `;

    return database.executar(instrucaoSql);
}

module.exports = {
    buscarNomes
};
