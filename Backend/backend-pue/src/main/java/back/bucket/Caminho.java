package back.bucket;
import java.time.LocalDate;

public class Caminho {

    public String montarCaminho(Integer idEmpresa, String nomeEmpresa) {
        LocalDate dataAtual = LocalDate.now();
        int ano = dataAtual.getYear();
        int mes = dataAtual.getMonthValue();
        int dia = dataAtual.getDayOfMonth();

        String caminho = idEmpresa + "/" + nomeEmpresa + "/financeiro/" + ano + "/" + mes + "/" + dia;

        return caminho;

    }




}
