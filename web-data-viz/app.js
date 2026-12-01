// environment selector
var ambiente_processo = 'desenvolvimento';
var caminho_env = ambiente_processo === 'producao' ? '.env' : '.env.dev';
require('dotenv').config({ path: caminho_env });

try {
  const fs = require('fs');
  const dotenv = require('dotenv');
  if (!process.env.CHAVE_GEMINI || process.env.CHAVE_GEMINI.trim() === '') {
    const prodPath = '.env';
    if (fs.existsSync(prodPath)) {
      const prodEnv = dotenv.parse(fs.readFileSync(prodPath));
      if (prodEnv.CHAVE_GEMINI && prodEnv.CHAVE_GEMINI.trim() !== '') {
        process.env.CHAVE_GEMINI = prodEnv.CHAVE_GEMINI;
      }
    }
  }
} catch (e) { }

var express = require('express');
var cors = require('cors');
var path = require('path');

var PORTA_APP = process.env.APP_PORT;
var HOST_APP = process.env.APP_HOST;

var app = express();

var indexRouter = require('./src/routes/index');
var usuarioRouter = require('./src/routes/usuarios');
var empresasRouter = require('./src/routes/empresas');
var ufsRouter = require('./src/routes/ufs');
var dispositivosRouter = require('./src/routes/dispositivos');
var farmsRouter = require('./src/routes/farms');
var sessoesRouter = require('./src/routes/sessoes');
var nocRouter = require('./src/routes/noc');
var bobIARouter = require('./src/routes/bobAIRoute');

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(cors());

app.use('/', indexRouter);
app.use('/usuarios', usuarioRouter);
app.use('/empresas', empresasRouter);
app.use('/ufs', ufsRouter);
app.use('/dispositivos', dispositivosRouter);
app.use('/farms', farmsRouter);
app.use('/sessoes', sessoesRouter);
app.use('/noc', nocRouter);
app.use('/bobIA', bobIARouter);

app.listen(PORTA_APP, function () {
  console.log(`Servidor rodando: http://${HOST_APP}:${PORTA_APP} (AMBIENTE=${process.env.AMBIENTE_PROCESSO})`);
});

// optional WebSocket server (disabled by default)
