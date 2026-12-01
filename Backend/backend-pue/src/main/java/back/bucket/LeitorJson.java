
package back.bucket;

public class LeitorJson {

    public double somarCpu(String conteudo) {

        double somaCpu = 0;

        String[] registros = conteudo.split("\\{");

        for (String registro : registros) {

            if (registro.contains("cpu_percent")) {

                String valor = registro.split("\"cpu_percent\"\\s*:\\s*")[1]
                        .split("[,}\\s]")[0];

                somaCpu += Double.parseDouble(valor);
            }
        }

        return somaCpu;
    }

    public String obterMac(String conteudo) {

        String[] partes = conteudo.split("\"user\"\\s*:\\s*\"");

        if (partes.length > 1) {
            return partes[1].split("\"")[0];
        }

        return "";
    }
}
