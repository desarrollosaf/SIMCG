export interface FilaReporte {
  /** Id de la declaración. */
  id: number;
  servidorId: number;
  nombre: string;
  primerApellido: string;
  segundoApellido: string | null;
  curp: string | null;
  cargo: string;
  dependencia: string;
  direccion: string;
  departamento: string;
  tipoMovimientoId: number;
  tipoMovimiento: string;
  fechaDeclaracion: string;
  fechaEnvio: string | null;
  estatus: string;
}
