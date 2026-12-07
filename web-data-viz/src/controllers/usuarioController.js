// Controller Usuário: autenticação e gerenciamento de usuários
var usuarioModel = require("../models/usuarioModel");
var bcrypt = require("bcryptjs");
var database = require("../database/config");


async function validarAdmin(idSolicitante) {
    if (!idSolicitante) return null;
    var r = await usuarioModel.buscarPorId(idSolicitante);
    if (r.length == 0) return null;
    if (r[0].cargo != "SuperAdmin" && r[0].cargo != "Administrador") return null;
    return r[0];
}


async function buscarAlvo(id, admin) {
    var r = await usuarioModel.buscarPorId(id);
    if (r.length == 0 || r[0].idEmpresa != admin.idEmpresa) return null;
    return r[0];
}

function normalizarCargo(cargo) {
    var c = String(cargo || "").trim();
    if (c.length == 0 || c.length > 30) return null;
    var semEspaco = c.toLowerCase().replace(/\s/g, "");
    if (semEspaco == "superadmin") return "SuperAdmin";
    if (semEspaco == "administrador") return "Administrador";
    return c;
}

function erro(res, e) {
    console.log(e);
    if (e && e.code == "ER_DUP_ENTRY") {
        return res.status(409).send("CPF ou e-mail já cadastrado");
    }
    return res.status(500).send("Erro interno do servidor");
}

function autenticar(req, res) {
    var email = req.body.emailServer;
    var senha = req.body.senhaServer;

    if (!email || !senha) {
        return res.status(400).send("Preencha todos os campos");
    }

    usuarioModel.autenticar(email)
        .then(async function (resultado) {
            if (resultado.length != 1 || !resultado[0].senha) {
                return res.status(403).send("Email e/ou senha inválido(s)");
            }

            var usuario = resultado[0];
            var confere = false;

            if (usuario.senha.startsWith("$2")) {
                confere = bcrypt.compareSync(senha, usuario.senha);
            } else if (usuario.senha == senha) {
                // conta antiga: aceita e converte para hash
                confere = true;
                await database.executar("update usuario set senha = ? where id = ?",
                    [bcrypt.hashSync(senha, 10), usuario.id]);
            }

            if (!confere) {
                return res.status(403).send("Email e/ou senha inválido(s)");
            }

            delete usuario.senha;
            res.json(usuario);
        })
        .catch(function (e) { erro(res, e); });
}

// cria o SuperAdmin inicial da empresa
async function cadastrarSuperAdmin(req, res) {
    var { nome, cpf, email, senha, idEmpresa } = req.body;

    if (!nome || !cpf || !email || !senha || !idEmpresa) {
        return res.status(400).send("Preencha todos os campos");
    }
    if (String(cpf).length != 11) {
        return res.status(400).send("CPF precisa ter 11 caracteres");
    }
    if (isNaN(idEmpresa)) {
        return res.status(400).send("Empresa inválida. Cadastre a empresa novamente.");
    }

    try {
        var r = await usuarioModel.contarSuperAdmin(idEmpresa);
        if (r[0].total > 1) {
            return res.status(403).send("Essa empresa já possui um Super Admin");
        }
        var hash = bcrypt.hashSync(senha, 10);
        await usuarioModel.cadastrarSuperAdmin(nome, cpf, email, hash , idEmpresa);
        res.json({ ok: true });
    } catch (e) { erro(res, e); }
}

// admin insere usuário pendente (sem senha)
async function cadastrarPendente(req, res) {
    var { nome, cpf, cargo, email, idSolicitante } = req.body;

    if (!nome || !cpf || !cargo || !email) {
        return res.status(400).send("Preencha todos os campos");
    }
    if (String(cpf).length != 11) {
        return res.status(400).send("CPF precisa ter 11 caracteres");
    }
    var cargoFinal = normalizarCargo(cargo);
    if (!cargoFinal) {
        return res.status(400).send("Cargo inválido");
    }

    try {
        var admin = await validarAdmin(idSolicitante);
        if (!admin) {
            return res.status(403).send("Sem permissão para cadastrar usuários");
        }
        await usuarioModel.cadastrarPendente(nome, cargoFinal, cpf, email, admin.idEmpresa);
        res.json({ ok: true });
    } catch (e) { erro(res, e); }
}

// funcionário consulta dados pendentes por CPF
async function buscarPorCpf(req, res) {
    var cpf = req.params.cpf;

    if (String(cpf).length != 11 || isNaN(cpf)) {
        return res.status(400).send("CPF precisa ter 11 números");
    }

    try {
        var r = await usuarioModel.buscarPendentePorCpf(cpf);
        if (r.length == 0) {
            return res.status(404).send("CPF não encontrado ou cadastro já finalizado");
        }
        res.json(r[0]);
    } catch (e) { erro(res, e); }
}


async function finalizarCadastro(req, res) {
    var { cpf, senha } = req.body;

    if (!cpf || !senha) {
        return res.status(400).send("Preencha todos os campos");
    }
    if (senha.length < 6) {
        return res.status(400).send("A senha precisa ter pelo menos 6 caracteres");
    }

    try {
        var hash = bcrypt.hashSync(senha, 10);
        var r = await usuarioModel.finalizarCadastro(cpf, hash);
        if (r.affectedRows == 0) {
            return res.status(404).send("Cadastro não encontrado ou já finalizado");
        }
        res.json({ ok: true });
    } catch (e) { erro(res, e); }
}

async function listar(req, res) {
    try {
        var admin = await validarAdmin(req.params.idSolicitante);
        if (!admin) {
            return res.status(403).send("Sem permissão");
        }
        var usuarios = await usuarioModel.listar(admin.idEmpresa);
        res.json(usuarios);
    } catch (e) { erro(res, e); }
}

async function editar(req, res) {
    var { nome, cpf, cargo, email, idSolicitante } = req.body;

    if (!nome || !cpf || !cargo || !email) {
        return res.status(400).send("Preencha todos os campos");
    }
    if (String(cpf).length != 11) {
        return res.status(400).send("CPF precisa ter 11 caracteres");
    }
    var cargoFinal = normalizarCargo(cargo);
    if (!cargoFinal) {
        return res.status(400).send("Cargo inválido");
    }

    try {
        var admin = await validarAdmin(idSolicitante);
        if (!admin) return res.status(403).send("Sem permissão");

        var alvo = await buscarAlvo(req.params.id, admin);
        if (!alvo) return res.status(404).send("Usuário não encontrado");
        if (alvo.cargo == "SuperAdmin") {
            return res.status(403).send("O Super Admin não pode ser alterado");
        }

        await usuarioModel.editar(alvo.id, nome, cargoFinal, cpf, email);
        res.json({ ok: true });
    } catch (e) { erro(res, e); }
}

async function excluir(req, res) {
    try {
        var admin = await validarAdmin(req.query.idSolicitante);
        if (!admin) return res.status(403).send("Sem permissão");

        var alvo = await buscarAlvo(req.params.id, admin);
        if (!alvo) return res.status(404).send("Usuário não encontrado");
        if (alvo.cargo == "SuperAdmin" && admin.cargo != "SuperAdmin" ) {
            return res.status(403).send("Você não tem permissão de excluir (Super Admin)");
        }
        if (alvo.id == admin.id) {
            return res.status(403).send("Você não pode excluir a si mesmo");
        }

        await usuarioModel.excluirVinculos(alvo.id);
        await usuarioModel.excluir(alvo.id);
        res.json({ ok: true });
    } catch (e) { erro(res, e); }
}


function buscarFarmsDoUsuario(req, res) {
    var idUsuario = req.params.idUsuario;

    usuarioModel.buscarFarmsDoUsuario(idUsuario)
        .then( (resultado) => {
            res.status(200).json(resultado);
        })
        .catch( (erro) => {
            console.log(erro);
            res.status(500).json(erro);
        });
}


async function salvarFarmsUsuario(req, res) {
    var idUsuario = req.params.idUsuario;
    var listaFarms = req.body.farms;

    try {
        await usuarioModel.deletarFarmsDoUsuario(idUsuario);

        if (!listaFarms || listaFarms.length == 0) {
            return res.status(200).json({ ok: true });
        }

        for (let i = 0; i < listaFarms.length; i++) {
            await usuarioModel.inserirFarmUsuario(idUsuario, listaFarms[i]);
        }

        res.status(200).json({ ok: true });

    } catch (erro) {
        console.log(erro);
        res.status(500).send("Erro ao salvar farms");
    }
}

function sanitizarNome(nome) {
    return String(nome).replace(/[<>:"/\\|?*]/g, "_").replace(/^[ .]+|[ .]+$/g, "");
}

async function montarChaveFoto(idUsuario) {
    var r = await usuarioModel.buscarEmpresa(idUsuario);
    if (r.length == 0) return null;

    var empresa = r[0];
    var nomeEmpresa = sanitizarNome(empresa.nome_fantasia || empresa.razao_social);

    return `${empresa.id}/${nomeEmpresa}/fotos/usuarios/${idUsuario}`;
}

async function atualizarFoto(req, res) {
    var idUsuario = Number(req.params.idUsuario);
    var imagem = req.body.imagem;

    if (!idUsuario || !imagem) {
        return res.status(400).send("Envie a imagem no campo 'imagem'");
    }

    var partes = imagem.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
    if (!partes) {
        return res.status(400).send("Formato inválido. Use JPG, PNG ou WEBP");
    }

    var tipo = partes[1];
    var buffer = Buffer.from(partes[2], "base64");

    if (buffer.length > 2 * 1024 * 1024) {
        return res.status(400).send("A imagem deve ter até 2MB");
    }

    try {
        var chave = await montarChaveFoto(idUsuario);
        if (!chave) return res.status(404).send("Usuário não encontrado");

        var { enviarArquivo } = await import("../S3config.js");

        await enviarArquivo(chave, buffer, tipo);

        // url da rota do backend, com ?v= para o navegador nao usar cache da foto antiga
        res.json({ foto: `/usuarios/foto/${idUsuario}?v=${Date.now()}` });
    } catch (e) { erro(res, e); }
}

async function buscarFoto(req, res) {
    var idUsuario = Number(req.params.idUsuario);

    if (!idUsuario) {
        return res.status(400).send("Usuário inválido");
    }

    try {
        var chave = await montarChaveFoto(idUsuario);
        if (!chave) return res.status(404).send("Usuário não encontrado");

        var { lerArquivo } = await import("../S3config.js");

        var arquivo = await lerArquivo(chave);

        res.setHeader("Content-Type", arquivo.ContentType || "image/jpeg");
        res.setHeader("Cache-Control", "private, max-age=300");
        arquivo.Body.pipe(res);
    } catch (e) {
        if (e.name == "NoSuchKey" || e.name == "NotFound") {
            return res.status(404).send("Usuário sem foto");
        }
        erro(res, e);
    }
}



module.exports = {
    autenticar,
    cadastrarSuperAdmin,
    cadastrarPendente,
    finalizarCadastro,
    buscarPorCpf,
    listar,
    editar,
    excluir, 
    buscarFarmsDoUsuario,
    salvarFarmsUsuario,
    atualizarFoto,
    buscarFoto
};
