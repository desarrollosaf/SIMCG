import {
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

const titulos = {
  dependencia: 'DEPENDENCIA',
  direccion: 'DIRECCIÓN',
  departamento: 'DEPARTAMENTO',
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

const resolutor = (
  guardadas: [string, number][] = [],
  confirmadas: [string, number][] = [],
) =>
  new ResolutorAdscripcion(catalogos, new Map(guardadas), new Map(confirmadas));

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
  it('resuelve por nombre exacto (con abreviaturas) dentro de la jerarquía', () => {
    const r = resolutor();
    const s = r.resolverFila(
      fila({
        cveDependencia: '2',
        dependencia: 'SECRETARÍA DE ASUNTOS PARLAMENTARIOS',
        direccion: 'DIR DE RECURSOS MATERIALES',
        departamento: 'COORD DE SECRETARIOS TECNICOS',
      }),
      titulos,
    );
    expect(s).toMatchObject({
      dependenciaId: '1',
      direccionId: '11',
      departamentoId: '200',
      errores: [],
    });
    expect(r.equivalencias().every((e) => e.estado === 'exacta')).toBe(true);
  });

  it('la misma dirección en otra dependencia se resuelve dentro de su dependencia', () => {
    const s = resolutor().resolverFila(
      fila({
        dependencia: 'LEGISLATURA',
        direccion: 'DIRECCION DE RECURSOS MATERIALES',
      }),
      titulos,
    );
    expect(s).toMatchObject({ dependenciaId: '8', direccionId: '10' });
  });

  it('departamento igual a la dirección: usa el del catálogo si existe', () => {
    const s = resolutor().resolverFila(
      fila({
        dependencia: 'LEGISLATURA',
        direccion: 'GRUPO PARLAMENTARIO DEL P. T.',
        departamento: 'GRUPO PARLAMENTARIO DEL P. T.',
      }),
      titulos,
    );
    expect(s).toMatchObject({ direccionId: '54', departamentoId: '125' });
  });

  it('departamento igual a la dirección y sin departamentos en el catálogo: queda vacío', () => {
    const s = resolutor().resolverFila(
      fila({
        dependencia: 'LEGISLATURA',
        direccion: 'GRUPO PARLAMENTARIO DEL P. A. N.',
        departamento: 'GRUPO PARLAMENTARIO DEL P. A. N.',
      }),
      titulos,
    );
    expect(s).toMatchObject({
      direccionId: '51',
      departamentoId: '',
      errores: [],
    });
  });

  it('un nombre parecido queda por confirmar, con sugerencia, y marca el renglón con error', () => {
    const r = resolutor();
    const s = r.resolverFila(
      fila({ dependencia: 'LEGISLATURA', direccion: 'DIR DE FINANZA' }),
      titulos,
    );
    expect(s.errores).toEqual([
      expect.stringContaining('DIRECCIÓN "DIR DE FINANZA" no coincide'),
    ]);
    const eq = r.equivalencias().find((e) => e.nivel === 'direccion')!;
    expect(eq.estado).toBe('sugerida');
    expect(eq.catalogoId).toBe(70);
    expect(eq.opciones.map((o) => o.id)).toContain(71);
  });

  it('sin nada parecido queda sin coincidencia y sin sugerencia', () => {
    const r = resolutor();
    r.resolverFila(fila({ dependencia: 'MARCIANOS UNIDOS' }), titulos);
    const [eq] = r.equivalencias();
    expect(eq.estado).toBe('sin_coincidencia');
    expect(eq.catalogoId).toBeNull();
  });

  it('usa la equivalencia que confirmó el usuario en esta carga', () => {
    const llave = llaveEquivalencia('dependencia', '', 'MARCIANOS UNIDOS', '');
    const r = resolutor([], [[llave, 8]]);
    const s = r.resolverFila(
      fila({ dependencia: 'Marcianos Unidos' }),
      titulos,
    );
    expect(s).toMatchObject({ dependenciaId: '8', errores: [] });
    expect(r.equivalencias()[0].estado).toBe('confirmada');
    expect(r.paraGuardar(new Set([llave]))).toEqual([
      expect.objectContaining({ nivel: 'dependencia', catalogoId: 8 }),
    ]);
    expect(r.paraGuardar(new Set())).toEqual([]);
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
      titulos,
    );
    expect(s.dependenciaId).toBe('8');
    expect(r.equivalencias()[0].estado).toBe('guardada');
    // Con otra clave ya no coincide.
    const otra = resolutor([[llave, 8]]);
    expect(
      otra.resolverFila(
        fila({ cveDependencia: '78', dependencia: 'MARCIANOS UNIDOS' }),
        titulos,
      ).errores,
    ).toHaveLength(1);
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
      titulos,
    );
    expect(s).toMatchObject({
      direccionId: '54',
      departamentoId: '',
      errores: [],
    });
  });

  it('descarta una equivalencia guardada cuyo id ya no existe en el catálogo', () => {
    const llave = llaveEquivalencia('dependencia', '', 'LEGISLATURA', '');
    const r = resolutor([[llave, 999]]);
    const s = r.resolverFila(fila({ dependencia: 'LEGISLATURA' }), titulos);
    expect(s.dependenciaId).toBe('8');
    expect(r.equivalencias()[0].estado).toBe('exacta');
  });

  it('dos opciones iguales en el catálogo son ambiguas', () => {
    const cat: Catalogos = {
      ...catalogos,
      dependencias: [
        { id: 1, nombre: 'Contraloría' },
        { id: 2, nombre: 'CONTRALORIA' },
      ],
    };
    const r = new ResolutorAdscripcion(cat, new Map(), new Map());
    r.resolverFila(fila({ dependencia: 'Contraloría' }), titulos);
    expect(r.equivalencias()[0].estado).toBe('ambigua');
    expect(r.equivalencias()[0].opciones).toHaveLength(2);
  });

  it('con ids del catálogo no consulta nombres', () => {
    const r = resolutor();
    const s = r.resolverFila(
      fila({ idDependencia: '8', idDireccion: '54' }),
      titulos,
    );
    expect(s).toMatchObject({
      dependenciaId: '8',
      direccionId: '54',
      departamentoId: '',
    });
    expect(r.equivalencias()).toEqual([]);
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
    const entrada = fila({
      dependencia: 'SECRETARIA DE ASUNTOS PARLAMENTARIOS',
      direccion: 'DIR DE RECURSOS MATERIALES',
      departamento: 'DEPARTAMENTO DE LEGISLACION',
    });

    it('si el catálogo lo tiene en otra dirección lo sugiere y, al confirmarlo, manda el departamento', () => {
      const pendiente = new ResolutorAdscripcion(cat, new Map(), new Map());
      const s = pendiente.resolverFila(entrada, titulos);
      expect(s.errores).toHaveLength(1);
      const eq = pendiente
        .equivalencias()
        .find((e) => e.nivel === 'departamento')!;
      expect(eq).toMatchObject({ estado: 'sugerida', catalogoId: 201 });

      const llave = llaveEquivalencia(
        'departamento',
        '',
        'DEPARTAMENTO DE LEGISLACION',
        eq.contexto,
      );
      const confirmado = new ResolutorAdscripcion(
        cat,
        new Map(),
        new Map([[llave, 201]]),
      );
      expect(confirmado.resolverFila(entrada, titulos)).toMatchObject({
        direccionId: '12',
        departamentoId: '201',
        errores: [],
      });
    });

    it('un nombre cortado por el límite de caracteres se sugiere, no se da por exacto', () => {
      expect(
        puntaje(
          'DIR DE ADMINISTRACION Y DESARR DE PERSON',
          'DIRECCION DE ADMINISTRACION Y DESARROLLO DE PERSONAL',
        ),
      ).toBeGreaterThanOrEqual(0.9);
      const r = new ResolutorAdscripcion(cat, new Map(), new Map());
      r.resolverFila(
        fila({
          dependencia: 'SECRETARIA DE ASUNTOS PARLAMENTARIOS',
          direccion: 'DIR DE ADMINISTRACION Y DESARR DE PERSON',
        }),
        titulos,
      );
      expect(
        r.equivalencias().find((e) => e.nivel === 'direccion'),
      ).toMatchObject({ estado: 'sugerida', catalogoId: 13 });
    });
  });
});
