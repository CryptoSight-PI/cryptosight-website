// Controller Empresa: operações de cadastro, busca e autenticação
var empresaModel = require("../models/empresaModel");
var bcrypt = require("bcryptjs");
var database = require("../database/config");

function buscarPorCnpj(req, res) {
  var cnpj = req.query.cnpj;
  empresaModel.buscarPorCnpj(cnpj)
    .then(function (resultado) {
      res.status(200).json(resultado);
    })
    .catch(function (erro) {
      console.log(erro);
      res.status(500).json(erro.sqlMessage);
    });
}

function buscarPorId(req, res) {
  var id = req.params.id;
  empresaModel.buscarPorId(id)
    .then(function (resultado) {
      res.status(200).json(resultado);
    })
    .catch(function (erro) {
      console.log(erro);
      res.status(500).json(erro.sqlMessage);
    });
}

function cadastrar(req, res) {
  var razaoSocial = req.body.razaoSocial;
  var telefone = req.body.telefone;
  var email = req.body.email;
  var nomeFantasia = req.body.nomeFantasia;
  var cnpj = req.body.cnpj;
  var senha = req.body.senha;

  var cep = req.body.cep;
  var uf = req.body.uf;
  var cidade = req.body.cidade;
  var bairro = req.body.bairro;
  var logradouro = req.body.logradouro;
  var numero = req.body.numero;
  var complemento = req.body.complemento;
  var sede = req.body.sede;

  empresaModel.buscarPorCnpj(cnpj)
    .then(function (resultadoCNPJ) {
      if (resultadoCNPJ.length > 0) {
        res.status(409).json({ mensagem: `A empresa com o CNPJ ${cnpj} já existe` });
      } else {
        empresaModel.buscarPorEmail(email)
          .then(function (resultadoEmail) {
            if (resultadoEmail.length > 0) {
              res.status(409).json({ mensagem: `A empresa com o email ${email} já existe` });
            } else {
              empresaModel.cadastrarEndereco(cep, uf, cidade, bairro, logradouro, numero, complemento, sede)
                .then(function (resultadoEndereco) {
                  var idEndereco = resultadoEndereco.insertId;
                  empresaModel.cadastrar(razaoSocial, telefone, email, nomeFantasia, cnpj, bcrypt.hashSync(senha, 10), idEndereco)
                    .then(function (resultadoEmpresa) {
                      res.status(201).json({ idEmpresa: resultadoEmpresa.insertId });
                    })
                    .catch(function (erro) {
                      console.log(erro);
                      res.status(500).json(erro.sqlMessage);
                    });
                })
                .catch(function (erro) {
                  console.log(erro);
                  res.status(500).json(erro.sqlMessage);
                });
            }
          })
          .catch(function (erro) {
            console.log(erro);
            res.status(500).json(erro.sqlMessage);
          });
      }
    })
    .catch(function (erro) {
      console.log(erro);
      res.status(500).json(erro.sqlMessage);
    });
}

function autenticarEmpresa(req, res) {
    var cnpj = req.body.cnpjServer;
    var senha = req.body.senhaServer;

    if (cnpj == undefined) {
        res.status(400).send("Seu CNPJ está undefined!");
    } else if (senha == undefined) {
        res.status(400).send("Sua senha está indefinida!");
    } else {

        empresaModel.autenticarEmpresa(cnpj).then(async function (resultadoAutenticar) {
            if (resultadoAutenticar.length != 1) {
                return res.status(403).send("CNPJ e/ou senha inválido(s)");
            }

            var empresa = resultadoAutenticar[0];
            var confere = false;

            if (empresa.senha && empresa.senha.startsWith("$2")) {
                confere = bcrypt.compareSync(senha, empresa.senha);
            } else if (empresa.senha == senha) {
                confere = true;
                await database.executar("update empresa set senha = ? where id = ?",
                    [bcrypt.hashSync(senha, 10), empresa.id]);
            }

            if (!confere) {
                return res.status(403).send("CNPJ e/ou senha inválido(s)");
            }

            res.json({
                id: empresa.id,
                cnpj: empresa.cnpj,
                nomeFantasia: empresa.nome_fantasia
            });
        })
        .catch(function (erro) {
            console.log(erro);
            res.status(500).json(erro.sqlMessage);
        });
          }
}

function salvarjira(req , res){
     var idempresa = req.body.idempresa;
    var urlJira = req.body.url_jira;
    var tokenJira = req.body.token_jira;
    

    if (idempresa == undefined) {
        res.status(400).send("idempresa está undefined!");
    } else if (urlJira == undefined) {
        res.status(400).send("urljira está undefined!");
    } else if (tokenJira == undefined) {
        res.status(400).send("tokenjira esta undefined")
    }else {



        empresaModel.salvarjira(idempresa , urlJira , tokenJira).then((resultado) => {
            res.status(201).json(resultado);
        }).catch((erro) => {
            res.status(400).send(erro.sqlMessage)
        })

    }
}

module.exports = {
  buscarPorCnpj,
  buscarPorId,
  cadastrar,
  autenticarEmpresa,
  salvarjira
};
