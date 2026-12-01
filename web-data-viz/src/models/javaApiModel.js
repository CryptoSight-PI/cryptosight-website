var JAVA_URL = process.env.JAVA_URL || "http://localhost:8080";

async function chamarJava(caminho, opcoes) {
    var resposta = await fetch(JAVA_URL + caminho, opcoes);
    var corpo = await resposta.text();
    return { status: resposta.status, corpo: corpo };
}

function enviarEmpresa(empresaId) {
    return chamarJava("/empresa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ empresaId: empresaId })
    });
}

function buscarEnergia(idEmpresa) {
    return chamarJava("/energia?idEmpresa=" + idEmpresa);
}

function buscarPueGeral(idEmpresa) {
    return chamarJava("/energia/pue-geral?idEmpresa=" + idEmpresa);
}

module.exports = { enviarEmpresa, buscarEnergia, buscarPueGeral };