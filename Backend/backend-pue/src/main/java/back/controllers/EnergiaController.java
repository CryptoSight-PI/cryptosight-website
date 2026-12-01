
package back.controllers;

import back.banco.BuscarEnergiaPue;
import back.model.EnergiaMaquina;

import org.springframework.web.bind.annotation.*;

import java.util.List;

@CrossOrigin(origins = "http://localhost:3333")
@RestController
@RequestMapping("/energia")
public class EnergiaController {

    @GetMapping
    public List<EnergiaMaquina> buscarEnergia(
            @RequestParam Integer idEmpresa) {

        return new BuscarEnergiaPue().buscarPorEmpresa(idEmpresa);
    }

    @GetMapping("/pue-geral")
    public double buscarPueGeral(@RequestParam Integer idEmpresa) {
        return new BuscarEnergiaPue().calcularPueGeral(idEmpresa);
    }
}

