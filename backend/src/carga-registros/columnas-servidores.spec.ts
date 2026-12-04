import { normalizarTitulo } from '../common/texto';
import {
  CAMPOS_SERVIDORES,
  camposFaltantes,
  campoDeTitulo,
  detectarMapeo,
  sugerirColumna,
} from './columnas-servidores';

const TITULOS_REALES = [
  'FECHA DE MOVIMIENTO',
  'FECHA DE INICIO',
  'R.F.C.',
  'HOMCVE',
  'C.U.R.P',
  'NOMBRE',
  'PRIMER APELLIDO',
  'SEGUNDO APELLIDO',
  'CARGO',
  'NIVEL DEL EMPLEO',
  'CVE. DEPENDENCIA',
  'DEPENDENCIA',
  'CVE. DIRECCIÓN',
  'DIRECCIÓN',
  'CVE. DEPARTAMENTO',
  'DEPARTAMENTO',
  'ESTA CONTRATADO POR HONORARIOS',
  'CVE. ISSEMYM',
  'TIPO MOV',
  'DTO',
];

describe('títulos de columna', () => {
  it('normaliza acentos, puntos, guiones bajos y espacios', () => {
    expect(normalizarTitulo(' C.U.R.P ')).toBe('CURP');
    expect(normalizarTitulo('CVE.  DIRECCIÓN')).toBe('CVE DIRECCION');
    expect(normalizarTitulo('nivel_empleo')).toBe('NIVEL EMPLEO');
  });

  it('reconoce los títulos del Excel real, en cualquier orden', () => {
    const m = detectarMapeo(TITULOS_REALES);
    expect(m.fecha_movimiento).toBe(0);
    expect(m.rfc).toBe(2);
    expect(m.homoclave).toBe(3);
    expect(m.curp).toBe(4);
    expect(m.nivel_cargo).toBe(9);
    expect(m.cve_dependencia).toBe(10);
    expect(m.dependencia).toBe(11);
    expect(m.direccion).toBe(13);
    expect(m.departamento).toBe(15);
    expect(m.honorarios).toBe(16);
    expect(m.cve_issemym).toBe(17);
    expect(m.tipo_movimiento).toBe(18);
    expect(camposFaltantes(m)).toEqual([]);

    const revuelto = detectarMapeo([...TITULOS_REALES].reverse());
    expect(revuelto.curp).toBe(TITULOS_REALES.length - 1 - 4);
    expect(camposFaltantes(revuelto)).toEqual([]);
  });

  it('reconoce los nombres del layout anterior y los alias viejos', () => {
    const m = detectarMapeo([
      'nombre',
      'primer_apellido',
      'curp',
      'rfc',
      'homcve',
      'fecha_de_inicio',
      'cargo',
      'nivel_empleo',
      'dependencia_id',
      'honorarios',
      'tipo_movimiento',
      'fecha_de_movimiento',
    ]);
    expect(m.dependencia_id).toBe(8);
    expect(m.homoclave).toBe(4);
    expect(m.fecha_movimiento).toBe(11);
    expect(camposFaltantes(m)).toEqual([]);
  });

  it('ignora columnas desconocidas y reporta las obligatorias que faltan', () => {
    expect(campoDeTitulo('DTO')).toBeNull();
    const m = detectarMapeo(['NOMBRE', 'DTO']);
    // Solo CURP, tipo y fecha del movimiento son obligatorios para todos los renglones.
    expect(camposFaltantes(m)).toEqual([
      'curp',
      'tipo_movimiento',
      'fecha_movimiento',
    ]);
    expect(camposFaltantes(m)).not.toContain('nombre');
    expect(camposFaltantes(m)).not.toContain('segundo_apellido');
  });

  it('sugiere la columna parecida para un campo faltante', () => {
    const campo = CAMPOS_SERVIDORES.find((c) => c.clave === 'primer_apellido')!;
    expect(
      sugerirColumna(campo, ['NOMBRE', 'PRIMER APELIDO', 'DTO'], new Set([0])),
    ).toBe(1);
    expect(sugerirColumna(campo, ['NOMBRE', 'DTO'], new Set([0]))).toBeNull();
  });
});
