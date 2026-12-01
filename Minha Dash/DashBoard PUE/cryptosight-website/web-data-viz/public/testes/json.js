// "fs" é um módulo que já vem com o Node e serve para ler e gravar arquivos
const fs = require('fs');

// Lê o arquivo CSV inteiro como texto
const texto = fs.readFileSync('data.csv', 'utf-8');

// Separa o texto em linhas (cada linha do arquivo vira um item da lista)
const linhas = texto.trim().split('\n');

// A primeira linha tem os nomes das colunas; split(',') separa por vírgula
const cabecalho = linhas[0].split(';');

// Lista que vai guardar os objetos finais
const resultado = [];

// Percorre as linhas de dados (começa em 1 para pular o cabeçalho)
for (let i = 1; i < linhas.length; i++) {
    // Separa os valores da linha por vírgula
    const valores = linhas[i].split(';');

    // Objeto vazio que vai representar essa linha
    const objeto = {};

    // Percorre cada coluna
    for (let j = 0; j < cabecalho.length; j++) {
        // Usa o nome da coluna como chave e o valor da linha como conteúdo
        objeto[cabecalho[j].trim()] = valores[j].trim();
    }

    // Coloca o objeto na lista final
    resultado.push(objeto);
}

// Converte a lista em texto JSON (o 2 deixa a saída identada e legível)
const json = JSON.stringify(resultado, null, 2);

// Grava o JSON em um novo arquivo
fs.writeFileSync('dados.json', json);

// Avisa que terminou
console.log('Pronto! Arquivo dados.json criado.');