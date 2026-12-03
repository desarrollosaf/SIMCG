import {
  AdscripcionActual,
  Catalogos,
  EntradaFila,
  ResolutorAdscripcion,
  formaComparable,
  llaveEquivalencia,
  puntaje,
} from './adscripcion';

const catalogos: Catalogos = {
  dependencias: [
    { id: 1, nombre: 'Secretaría de Asuntos Parlamentarios' },
    { id: 8, nombre: 'Legislatura' },
    { id: 7, nombre: 'U. de Información' },
  ],
  direcciones: [
    { id: 10, nombre: 'DIRECCION DE RECURSOS MATERIALES', dependenciaId: 8 },
    { id: 11, nombre: 'DIRECCION DE RECURSOS MATERIALES', dependenciaId: 1 },
    { id: 54, nombre: 'GRUPO PARLAMENTARIO DEL P. T.', dependenciaId: 8 },
    { id: 51, nombre: 'GRUPO PARLAMENTARIO DEL P.A.N', dependenciaId: 8 },
    { id: 70, nombre: 'DIRECCION DE FINANZAS', dependenciaId: 8 },
    { id: 71, nombre: 'DIRECCION DE FINANCIAMIENTO', dependenciaId: 8 },
  ],
  departamentos: [
    {
      id: 200,
      nombre: 'COORDINACION DE SECRETARIOS TECNICOS',
      dependenciaId: 1,
      direccionId: 11,
    },
    {
      id: 125,
      nombre: 'GRUPO PARLAMENTARIO DEL P. T.',
      dependenciaId: 8,
      direccionId: 54,
    },
  ],
};

const fila = (sobre: Partial<EntradaFila>): EntradaFila => ({
  idDependencia: '',
  idDireccion: '',
  idDepartamento: '',
  cveDependencia: '',
  dependencia: '',
  cveDireccion: '',
  direccion: '',
  cveDepartamento: '',
  departamento: '',
  ...sobre,
});

const resolutor = (guardadas: [string, number][] = []) =>
  new ResolutorAdscripcion(catalogos, new Map(guardadas));

const actual = (
  dependenciaId: number | null,
  direccionId: number | null = null,
  departamentoId: number | null = null,
): AdscripcionActual => ({ dependenciaId, direccionId, departamentoId });

describe('nombres de catálogo', () => {
  it('expande abreviaturas y ignora acentos, puntos y artículos', () => {
    expect(formaComparable('COORD DE SECRETARIOS TECNICOS')).toBe(
      formaComparable('Coordinación de Secretarios Técnicos'),
    );
    expect(
      puntaje('DIR DE RECURSOS MATERIALES', 'DIRECCION DE RECURSOS MATERIALES'),
    ).toBe(1);
    expect(
      puntaje('DEPTO DE AUDIT INTERNA', 'Departamento de Auditoría Interna'),
    ).toBe(1);
    expect(
      puntaje(
        'GRUPO PARLAMENTARIO DEL P. A. N.',
        'GRUPO PARLAMENTARIO DEL P.A.N',
      ),
    ).toBe(1);
    expect(puntaje('UNIDAD DE INFORMACION', 'U. de Información')).toBe(1);
  });

  it('distingue nombres distintos', () => {
    expect(
      puntaje('DIRECCION DE FINANZAS', 'DIRECCION DE JURIDICO'),
    ).toBeLessThan(0.8);
    expect(puntaje('CONTRALORIA', 'LEGISLATURA')).toBeLessThan(0.6);
  });
});

describe('ResolutorAdscripcion', () => {
  it('resuelve por nombre exacto (con abreviaturas) dentro de la jerarquía, sin avisos', () => {
    const s = resolutor().resolverFila(
      fila({
        cveDependencia: '2',
        dependencia: 'SECRETARÍA DE ASUNTOS PARLAMENTARIOS',
        direccion: 'DIR DE RECURSOS MATERIALES',
        departamento: 'COORD DE SECRETARIOS TECNICOS',
      }),
      null,
    );
    expect(s).toMatchObject({
      dependenciaId: 1,
      direccionId: 11,
      departamentoId: 200,
      dependencia: 'resuelta',
      avisos: [],
    });
  });

  it('la misma dirección en otra dependencia se resuelve dentro de su dependencia', () => {
    const s = resolutor().resolverFila(
      fila({
        dependencia: 'LEGISLATURA',
        direccion: 'DIRECCION DE RECURSOS MATERIALES',
      }),
      null,
    );
    expect(s).toMatchObject({ dependenciaId: 8, direccionId: 10 });
  });

  it('departamento igual a la dirección: usa el del catálogo si existe', () => {
    const s = resolutor().resolverFila(
      fila({
        dependencia: 'LEGISLATURA',
        direccion: 'GRUPO PARLAMENTARIO DEL P. T.',
        departamento: 'GRUPO PARLAMENTARIO DEL P. T.',
      }),
      null,
    );
    expect(s).toMatchObject({ direccionId: 54, departamentoId: 125 });
  });

  it('departamento igual a la dirección y sin departamentos en el catálogo: queda vacío sin aviso', () => {
    const s = resolutor().resolverFila(
      fila({
        dependencia: 'LEGISLATURA',
        direccion: 'GRUPO PARLAMENTARIO DEL P. A. N.',
        departamento: 'GRUPO PARLAMENTARIO DEL P. A. N.',
      }),
      null,
    );
    expect(s).toMatchObject({
      direccionId: 51,
      departamentoId: null,
      avisos: [],
    });
  });

  it('un nombre parecido se toma solo y deja un aviso de aproximación', () => {
    const s = resolutor().resolverFila(
      fila({ dependencia: 'LEGISLATURA', direccion: 'DIR DE FINANZA' }),
      null,
    );
    expect(s.direccionId).toBe(70);
    expect(s.avisos).toEqual([
      'Dirección aproximada: «DIR DE FINANZA» → «DIRECCION DE FINANZAS»',
    ]);
  });

  it('el aviso de un departamento aproximado usa el nombre del catálogo', () => {
    const s = resolutor().resolverFila(
      fila({
        dependencia: 'SECRETARÍA DE ASUNTOS PARLAMENTARIOS',
        direccion: 'DIR DE RECURSOS MATERIALES',
        departamento: 'COORD DE SECRETARIOS TECNICO',
      }),
      null,
    );
    expect(s.departamentoId).toBe(200);
    expect(s.avisos).toEqual([
      'Departamento aproximado: «COORD DE SECRETARIOS TECNICO» → «COORDINACION DE SECRETARIOS TECNICOS»',
    ]);
  });

  it('alta con dependencia que no existe: queda no encontrada y no resuelve lo demás', () => {
    const s = resolutor().resolverFila(
      fila({ dependencia: 'MARCIANOS UNIDOS', direccion: 'DIRECCION X' }),
      null,
    );
    expect(s).toMatchObject({
      dependencia: 'no_encontrada',
      textoDependencia: 'MARCIANOS UNIDOS',
      dependenciaId: null,
      direccionId: null,
    });
  });

  it('alta sin dato de dependencia', () => {
    expect(resolutor().resolverFila(fila({}), null).dependencia).toBe(
      'sin_dato',
    );
  });

  it('alta con dirección o departamento desconocidos: aviso y se guardan vacíos', () => {
    const s = resolutor().resolverFila(
      fila({
        dependencia: 'LEGISLATURA',
        direccion: 'DIRECCION INEXISTENTE DE MARTE',
        departamento: 'OFICINA RARA',
      }),
      null,
    );
    expect(s).toMatchObject({
      dependenciaId: 8,
      direccionId: null,
      departamentoId: null,
    });
    expect(s.avisos).toEqual([
      'No se encontró la dirección «DIRECCION INEXISTENTE DE MARTE» en el catálogo; se guardará sin dirección',
      'No se encontró el departamento «OFICINA RARA» en el catálogo; se guardará sin departamento',
    ]);
  });

  it('movimiento: departamento desconocido conserva el actual con aviso', () => {
    const s = resolutor().resolverFila(
      fila({
        dependencia: 'SECRETARÍA DE ASUNTOS PARLAMENTARIOS',
        direccion: 'DIR DE RECURSOS MATERIALES',
        departamento: 'OFICINA RARA',
      }),
      actual(1, 11, 200),
    );
    expect(s).toMatchObject({
      dependenciaId: 1,
      direccionId: 11,
      departamentoId: 200,
    });
    expect(s.avisos).toEqual([
      'No se encontró el departamento «OFICINA RARA» en el catálogo; se conserva la adscripción actual',
    ]);
  });

  it('movimiento: dependencia desconocida conserva toda la adscripción actual', () => {
    const s = resolutor().resolverFila(
      fila({
        dependencia: 'MARCIANOS UNIDOS',
        direccion: 'DIRECCION DE FINANZAS',
      }),
      actual(8, 70, null),
    );
    expect(s).toMatchObject({
      dependenciaId: 8,
      direccionId: 70,
      departamentoId: null,
    });
    expect(s.avisos).toEqual([
      'No se encontró la dependencia «MARCIANOS UNIDOS» en el catálogo; se conserva la adscripción actual',
    ]);
  });

  it('movimiento sin datos de adscripción en el archivo conserva la actual', () => {
    const s = resolutor().resolverFila(fila({}), actual(8, 70, null));
    expect(s).toMatchObject({
      dependenciaId: 8,
      direccionId: 70,
      avisos: [],
    });
  });

  it('movimiento a otra dependencia sin dirección: la dirección actual ya no es coherente', () => {
    const s = resolutor().resolverFila(
      fila({ dependencia: 'SECRETARÍA DE ASUNTOS PARLAMENTARIOS' }),
      actual(8, 70, null),
    );
    expect(s).toMatchObject({
      dependenciaId: 1,
      direccionId: null,
      departamentoId: null,
    });
    expect(s.avisos[0]).toContain('no pertenece a la dependencia');
  });

  it('usa las equivalencias guardadas (clave + nombre)', () => {
    const llave = llaveEquivalencia(
      'dependencia',
      '77',
      'MARCIANOS UNIDOS',
      '',
    );
    const r = resolutor([[llave, 8]]);
    const s = r.resolverFila(
      fila({ cveDependencia: '77', dependencia: 'MARCIANOS UNIDOS' }),
      null,
    );
    expect(s).toMatchObject({ dependenciaId: 8, avisos: [] });
    // Con otra clave ya no coincide.
    expect(
      r.resolverFila(
        fila({ cveDependencia: '78', dependencia: 'MARCIANOS UNIDOS' }),
        null,
      ).dependencia,
    ).toBe('no_encontrada');
  });

  it('una equivalencia guardada puede ser "sin departamento" (0)', () => {
    const llave = llaveEquivalencia(
      'departamento',
      '',
      'OFICINA X',
      'LEGISLATURA>GRUPO PARLAMENTARIO DEL P. T.',
    );
    const s = resolutor([[llave, 0]]).resolverFila(
      fila({
        dependencia: 'LEGISLATURA',
        direccion: 'GRUPO PARLAMENTARIO DEL P. T.',
        departamento: 'OFICINA X',
      }),
      null,
    );
    expect(s).toMatchObject({
      direccionId: 54,
      departamentoId: null,
      avisos: [],
    });
  });

  it('descarta una equivalencia guardada cuyo id ya no existe en el catálogo', () => {
    const llave = llaveEquivalencia('dependencia', '', 'LEGISLATURA', '');
    const s = resolutor([[llave, 999]]).resolverFila(
      fila({ dependencia: 'LEGISLATURA' }),
      null,
    );
    expect(s.dependenciaId).toBe(8);
  });

  it('dos opciones iguales en el catálogo son ambiguas: no se encuentra', () => {
    const cat: Catalogos = {
      ...catalogos,
      dependencias: [
        { id: 1, nombre: 'Contraloría' },
        { id: 2, nombre: 'CONTRALORIA' },
      ],
    };
    const s = new ResolutorAdscripcion(cat).resolverFila(
      fila({ dependencia: 'Contraloría' }),
      null,
    );
    expect(s.dependencia).toBe('no_encontrada');
  });

  it('un empate entre candidatos parecidos no se resuelve', () => {
    const cat: Catalogos = {
      dependencias: [
        { id: 1, nombre: 'COMISION DE FINANZAS PUBLICAS' },
        { id: 2, nombre: 'COMISION DE FINANZAS PUBLICAN' },
      ],
      direcciones: [],
      departamentos: [],
    };
    const s = new ResolutorAdscripcion(cat).resolverFila(
      fila({ dependencia: 'COMISION DE FINANZAS PUBLICA' }),
      null,
    );
    expect(s.dependencia).toBe('no_encontrada');
  });

  it('con ids del catálogo no consulta nombres; un id que no existe no se encuentra', () => {
    const s = resolutor().resolverFila(
      fila({ idDependencia: '8', idDireccion: '54' }),
      null,
    );
    expect(s).toMatchObject({
      dependenciaId: 8,
      direccionId: 54,
      departamentoId: null,
      avisos: [],
    });
    expect(
      resolutor().resolverFila(fila({ idDependencia: '999' }), null)
        .dependencia,
    ).toBe('no_encontrada');
  });

  it('un id de dirección de otra dependencia se descarta con aviso', () => {
    const s = resolutor().resolverFila(
      fila({ idDependencia: '8', idDireccion: '11' }),
      null,
    );
    expect(s).toMatchObject({ dependenciaId: 8, direccionId: null });
    expect(s.avisos[0]).toContain('no pertenece a la dependencia');
  });

  describe('departamento de otra dirección y nombres cortados', () => {
    const cat: Catalogos = {
      dependencias: [{ id: 1, nombre: 'Secretaría de Asuntos Parlamentarios' }],
      direcciones: [
        {
          id: 11,
          nombre: 'DIRECCION DE RECURSOS MATERIALES',
          dependenciaId: 1,
        },
        { id: 12, nombre: 'DIRECCION JURIDICA', dependenciaId: 1 },
        {
          id: 13,
          nombre: 'DIRECCION DE ADMINISTRACION Y DESARROLLO DE PERSONAL',
          dependenciaId: 1,
        },
      ],
      departamentos: [
        {
          id: 201,
          nombre: 'DEPTO DE LEGISLACION',
          dependenciaId: 1,
          direccionId: 12,
        },
      ],
    };

    it('si el catálogo lo tiene en otra dirección manda el departamento', () => {
      const s = new ResolutorAdscripcion(cat).resolverFila(
        fila({
          dependencia: 'SECRETARIA DE ASUNTOS PARLAMENTARIOS',
          direccion: 'DIR DE RECURSOS MATERIALES',
          departamento: 'DEPARTAMENTO DE LEGISLACION',
        }),
        null,
      );
      expect(s).toMatchObject({ direccionId: 12, departamentoId: 201 });
    });

    it('un nombre cortado por el límite de caracteres se toma como aproximado', () => {
      expect(
        puntaje(
          'DIR DE ADMINISTRACION Y DESARR DE PERSON',
          'DIRECCION DE ADMINISTRACION Y DESARROLLO DE PERSONAL',
        ),
      ).toBeGreaterThanOrEqual(0.9);
      const s = new ResolutorAdscripcion(cat).resolverFila(
        fila({
          dependencia: 'SECRETARIA DE ASUNTOS PARLAMENTARIOS',
          direccion: 'DIR DE ADMINISTRACION Y DESARR DE PERSON',
        }),
        null,
      );
      expect(s.direccionId).toBe(13);
      expect(s.avisos[0]).toContain('Dirección aproximada');
    });
  });
});
