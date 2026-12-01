package back.model;

public class IdsMaquinaFarm {
    private Integer idMaquina;
    private Integer idFarm;

    public IdsMaquinaFarm(Integer idMaquina, Integer idFarm) {
        this.idMaquina = idMaquina;
        this.idFarm = idFarm;
    }

    public Integer getIdMaquina() {
        return idMaquina;
    }

    public Integer getIdFarm() {
        return idFarm;
    }

}
