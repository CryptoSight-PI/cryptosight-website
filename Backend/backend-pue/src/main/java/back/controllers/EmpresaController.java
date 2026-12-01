
package back.controllers;

import back.banco.NomeporId;
import back.bucket.Caminho;
import back.bucket.ConexaoBucket;
import back.bucket.PercorrerBucket;
import back.model.Empresa;
import org.springframework.web.bind.annotation.*;
import software.amazon.awssdk.services.s3.S3Client;

import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

@CrossOrigin(origins = "http://localhost:3333")
@RestController
@RequestMapping("/empresa")
public class EmpresaController {

    @PostMapping
    public List<String> receberEmpresa(@RequestBody Empresa empresa) throws SQLException { // agora devolve a lista

        Integer empresaId = empresa.getEmpresaId();

        String nomeEmpresa = new NomeporId().buscarNomeEmpresa(empresaId); // nome vem do MySQL

        if (nomeEmpresa == null) {          // empresa não existe no banco
            return new ArrayList<>();       // devolve lista vazia
        }

        String caminho = new Caminho().montarCaminho(empresaId, nomeEmpresa);
        System.out.println("Caminho do bucket: " + caminho);

        S3Client s3 = ConexaoBucket.conectar();

        PercorrerBucket percorrer = new PercorrerBucket(s3, "bucket-gold-teste-sp3");
        return percorrer.percorrer(caminho); // devolve as máquinas encontradas
    }
}
