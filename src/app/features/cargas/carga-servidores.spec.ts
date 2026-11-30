import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import Swal from 'sweetalert2';
import { of, throwError } from 'rxjs';
import {
  CampoCarga,
  CargasService,
  EquivalenciaCarga,
  PrevisualizacionServidores,
} from '../../core/services/cargas.service';
import { ToastService } from '../../core/services/toast.service';
import { CargaServidores } from './carga-servidores';

const campo = (
  clave: string,
  indice: number | null,
  sugerencia: number | null = null,
): CampoCarga => ({
  clave,
  etiqueta: clave,
  requerido: true,
  indice,
  automatico: indice !== null,
  sugerencia,
});

const base = {
  formato: 'xlsx' as const,
  listo: true,
  faltantes: [] as string[],
  columnas: [
    { indice: 0, titulo: 'NOMBRE' },
    { indice: 1, titulo: 'CURP' },
  ],
  campos: [campo('nombre', 0), campo('curp', 1)],
  equivalencias: [] as EquivalenciaCarga[],
  resumenEquivalencias: { automaticas: 0, confirmadas: 0, porConfirmar: 0 },
};

const equivalencia = (sobre: Partial<EquivalenciaCarga> = {}): EquivalenciaCarga => ({
  nivel: 'direccion',
  clave: '20001',
  nombre: 'DIR DE FINANZA',
  contexto: 'LEGISLATURA',
  padre: 'LEGISLATURA',
  renglones: 1,
  estado: 'sugerida',
  catalogoId: 70,
  opciones: [
    { id: 70, nombre: 'DIRECCION DE FINANZAS' },
    { id: 71, nombre: 'DIRECCION DE FINANCIAMIENTO' },
  ],
  ...sobre,
});

const vista: PrevisualizacionServidores = {
  ...base,
  total: 3,
  validas: 2,
  conErrores: 1,
  filas: [
    { renglon: 2, curp: 'A', nombre: 'Ana', errores: [] },
    { renglon: 3, curp: 'B', nombre: 'Beto', errores: ['CURP inválida'] },
    { renglon: 4, curp: 'C', nombre: 'Cira', errores: [] },
  ],
};

describe('CargaServidores', () => {
  const servicio = {
    descargarLayoutServidores: vi.fn(),
    previsualizarServidores: vi.fn(),
    confirmarServidores: vi.fn(),
  };
  const toast = { success: vi.fn(), error: vi.fn() };
  const archivo = new File(['x'], 'datos.csv');

  // Las propiedades protegidas se leen vía any: el template está vacío en estas pruebas.
  const crear = (): any => {
    TestBed.overrideComponent(CargaServidores, { set: { template: '', imports: [] } });
    return TestBed.createComponent(CargaServidores).componentInstance;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true } as never);
    servicio.previsualizarServidores.mockReturnValue(of(vista));
    servicio.confirmarServidores.mockReturnValue(of({ insertados: 2, omitidos: 1 }));
    TestBed.configureTestingModule({
      providers: [
        { provide: CargasService, useValue: servicio },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  it('no importa sin archivo', () => {
    const c = crear();
    c.importar();
    expect(servicio.previsualizarServidores).not.toHaveBeenCalled();
  });

  it('previsualiza y filtra solo con errores', () => {
    const c = crear();
    c.alCambiarArchivo(archivo);
    c.importar();
    expect(servicio.previsualizarServidores).toHaveBeenCalledWith(archivo, undefined);
    expect(c.filasVisibles().length).toBe(3);
    c.alternarSoloErrores({ target: { checked: true } } as unknown as Event);
    expect(c.filasVisibles().map((f: { renglon: number }) => f.renglon)).toEqual([3]);
  });

  it('cambiar el archivo limpia la previsualización', () => {
    const c = crear();
    c.alCambiarArchivo(archivo);
    c.importar();
    c.alCambiarArchivo(new File(['y'], 'otro.csv'));
    expect(c.vista()).toBeNull();
  });

  it('importa de inmediato cuando todos los renglones son válidos', async () => {
    servicio.previsualizarServidores.mockReturnValue(
      of({ ...base, total: 1, validas: 1, conErrores: 0, filas: [] }),
    );
    const c = crear();
    c.alCambiarArchivo(archivo);
    c.importar();
    await vi.waitFor(() =>
      expect(servicio.confirmarServidores).toHaveBeenCalledWith(archivo, undefined),
    );
  });

  it('con errores no importa solo: espera la confirmación', () => {
    const c = crear();
    c.alCambiarArchivo(archivo);
    c.importar();
    expect(servicio.confirmarServidores).not.toHaveBeenCalled();
    expect(c.vista()).toEqual(vista);
  });

  it('confirma con el mismo archivo, avisa y reinicia', async () => {
    const c = crear();
    c.alCambiarArchivo(archivo);
    c.importar();
    c.confirmar();
    await vi.waitFor(() =>
      expect(servicio.confirmarServidores).toHaveBeenCalledWith(archivo, expect.any(Object)),
    );
    expect(toast.success).toHaveBeenCalledWith('Se cargaron 2 servidores (1 omitidos).');
    expect(c.archivo()).toBeNull();
    expect(c.vista()).toBeNull();
    expect(c.cargando()).toBe(false);
  });

  it('no confirma si no hay renglones válidos', () => {
    servicio.previsualizarServidores.mockReturnValue(
      of({ ...base, total: 1, validas: 0, conErrores: 1, filas: [] }),
    );
    const c = crear();
    c.alCambiarArchivo(archivo);
    c.importar();
    c.confirmar();
    expect(servicio.confirmarServidores).not.toHaveBeenCalled();
  });

  it('muestra el mensaje del backend (arreglo) al fallar la previsualización', () => {
    servicio.previsualizarServidores.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 400, error: { message: ['a', 'b'] } })),
    );
    const c = crear();
    c.alCambiarArchivo(archivo);
    c.importar();
    expect(toast.error).toHaveBeenCalledWith('a b');
    expect(c.cargando()).toBe(false);
  });

  it('indica volver a previsualizar ante un 409', async () => {
    servicio.confirmarServidores.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409 })),
    );
    const c = crear();
    c.alCambiarArchivo(archivo);
    c.importar();
    c.confirmar();
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.error.mock.calls[0][0]).toContain('previsualizar');
  });
  describe('columnas y equivalencias', () => {
    const conEquivalencias = (sobre: Partial<PrevisualizacionServidores> = {}) => ({
      ...vista,
      equivalencias: [equivalencia()],
      resumenEquivalencias: { automaticas: 2, confirmadas: 0, porConfirmar: 1 },
      ...sobre,
    });

    it('la sugerencia queda preseleccionada pero exige actualizar antes de importar', () => {
      servicio.previsualizarServidores.mockReturnValue(of(conEquivalencias()));
      const c = crear();
      c.alCambiarArchivo(archivo);
      c.importar();
      expect(c.eleccion(c.equivalenciasVisibles()[0])).toBe(70);
      expect(c.cambiosPendientes()).toBe(true);

      c.confirmar();
      expect(Swal.fire).not.toHaveBeenCalled();
    });

    it('al actualizar envía las equivalencias elegidas y el mapeo de columnas', () => {
      servicio.previsualizarServidores.mockReturnValue(of(conEquivalencias()));
      const c = crear();
      c.alCambiarArchivo(archivo);
      c.importar();
      c.elegirOpcion(c.equivalenciasVisibles()[0], { target: { value: '71' } } as unknown as Event);
      c.elegirColumna('curp', { target: { value: '' } } as unknown as Event);
      c.actualizar();

      expect(servicio.previsualizarServidores).toHaveBeenLastCalledWith(archivo, {
        mapeo: { nombre: 0, curp: null },
        equivalencias: [
          {
            nivel: 'direccion',
            clave: '20001',
            nombre: 'DIR DE FINANZA',
            contexto: 'LEGISLATURA',
            catalogoId: 71,
          },
        ],
      });
    });

    it('sin elegir opción no se envía la equivalencia y cuenta como pendiente', () => {
      servicio.previsualizarServidores.mockReturnValue(
        of(
          conEquivalencias({
            equivalencias: [equivalencia({ estado: 'sin_coincidencia', catalogoId: null })],
          }),
        ),
      );
      const c = crear();
      c.alCambiarArchivo(archivo);
      c.importar();
      expect(c.pendientes()).toBe(1);
      c.actualizar();
      expect(servicio.previsualizarServidores).toHaveBeenLastCalledWith(archivo, {
        mapeo: { nombre: 0, curp: 1 },
        equivalencias: [],
      });
    });

    it('si falta una columna obligatoria preselecciona la sugerida y no importa solo', () => {
      servicio.previsualizarServidores.mockReturnValue(
        of({
          ...base,
          listo: false,
          faltantes: ['primer_apellido'],
          columnas: [{ indice: 0, titulo: 'APELIDO 1' }],
          campos: [campo('primer_apellido', null, 0)],
          total: 0,
          validas: 0,
          conErrores: 0,
          filas: [],
        }),
      );
      const c = crear();
      c.alCambiarArchivo(archivo);
      c.importar();
      expect(c.mapeo()).toEqual({ primer_apellido: 0 });
      expect(c.faltantes().map((f: CampoCarga) => f.clave)).toEqual(['primer_apellido']);
      expect(c.cambiosPendientes()).toBe(true);
      expect(servicio.confirmarServidores).not.toHaveBeenCalled();
    });

    it('las equivalencias exactas y guardadas no se piden al usuario', () => {
      servicio.previsualizarServidores.mockReturnValue(
        of(
          conEquivalencias({
            equivalencias: [
              equivalencia({ estado: 'exacta' }),
              equivalencia({ estado: 'guardada', nombre: 'OTRA' }),
              equivalencia({ estado: 'confirmada', nombre: 'TERCERA' }),
            ],
          }),
        ),
      );
      const c = crear();
      c.alCambiarArchivo(archivo);
      c.importar();
      expect(c.equivalenciasVisibles().map((e: EquivalenciaCarga) => e.nombre)).toEqual([
        'TERCERA',
      ]);
      expect(c.cambiosPendientes()).toBe(false);
    });
  });
});
