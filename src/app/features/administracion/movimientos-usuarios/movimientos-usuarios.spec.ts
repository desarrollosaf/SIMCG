import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import {
  MovimientosUsuariosService,
  FilaAuditoria,
} from '../../../core/services/movimientos-usuarios.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { MovimientosUsuarios } from './movimientos-usuarios';
import {
  estadoEvento,
  fechaMovimiento,
  fraseMovimiento,
  horaMovimiento,
  lugarConIp,
  textoCambio,
  textoCambios,
} from './movimientos-usuarios-presentacion';
import { MovimientoDetalle } from './movimiento-detalle';

const fila = (id: number, extra: Partial<FilaAuditoria> = {}): FilaAuditoria => ({
  id,
  ids: [id],
  fecha: '2026-11-18T12:23:06.000Z',
  evento: 'updated',
  accion: 'cambios',
  usuarioId: 8,
  usuario: 'ANA PÉREZ',
  nombre: 'ANA',
  primerApellido: 'PÉREZ',
  frase: 'Ana Pérez cambió 2 datos de JUAN LÓPEZ GARCÍA',
  sujeto: { id: 30, nombre: 'JUAN LÓPEZ GARCÍA', curp: 'LOGJ800101HMCPRN01' },
  cambios: [
    { campo: 'Nivel del cargo', antes: '01-1', despues: '02-3' },
    { campo: 'Dependencia', antes: 'FINANZAS', despues: 'SALUD' },
  ],
  motivo: null,
  ip: '187.190.144.83',
  lugar: 'SAF',
  ...extra,
});

describe('presentación de la bitácora', () => {
  it('traduce la acción al español con el color de etiqueta', () => {
    expect(estadoEvento('created')).toEqual({ texto: 'Alta', tono: 'ok' });
    expect(estadoEvento('updated')).toEqual({ texto: 'Cambio', tono: 'info' });
    expect(estadoEvento('deleted')).toEqual({ texto: 'Baja', tono: 'error' });
    expect(estadoEvento('login').texto).toBe('Inicio de sesión');
    expect(estadoEvento('login_failed').tono).toBe('aviso');
    expect(estadoEvento('role_changed').texto).toBe('Cambio de rol');
    expect(estadoEvento('acta_uploaded').texto).toBe('Acta de cierre');
    expect(estadoEvento('raro').texto).toBe('raro');
  });

  it('la frase sale del servidor; sin ella, el usuario', () => {
    expect(fraseMovimiento(fila(1))).toBe('Ana Pérez cambió 2 datos de JUAN LÓPEZ GARCÍA');
    expect(fraseMovimiento(fila(1, { frase: '' }))).toBe('ANA PÉREZ');
  });

  it('cada cambio se lee «Campo: antes → después»; altas y bajas solo el valor', () => {
    expect(textoCambio({ campo: 'Nivel del cargo', antes: '01-1', despues: '02-3' })).toBe(
      'Nivel del cargo: 01-1 → 02-3',
    );
    expect(textoCambio({ campo: 'Cargo', antes: null, despues: 'AUDITOR' })).toBe('Cargo: AUDITOR');
    expect(textoCambio({ campo: 'RFC', antes: 'X', despues: null })).toBe('RFC: X');
    expect(textoCambios(fila(1))).toBe(
      'Nivel del cargo: 01-1 → 02-3\nDependencia: FINANZAS → SALUD',
    );
  });

  it('el lugar siempre va con su IP', () => {
    expect(lugarConIp(fila(1))).toBe('SAF · 187.190.144.83');
    expect(lugarConIp(fila(1, { ip: null, lugar: 'Desconocido' }))).toBe('Desconocido');
  });

  it('fecha y hora salen de la fecha del movimiento', () => {
    const f = fila(1, { fecha: '2026-11-18T12:23:06' });
    expect(fechaMovimiento(f)).toBe('18 nov 2026');
    expect(horaMovimiento(f)).toBe('12:23:06');
    expect(fechaMovimiento(fila(1, { fecha: null }))).toBe('');
  });
});

describe('MovimientoDetalle', () => {
  const montar = (f: FilaAuditoria): HTMLElement => {
    const fixture = TestBed.createComponent(MovimientoDetalle);
    fixture.componentRef.setInput('fila', f);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('muestra la frase, la CURP y cada cambio completo', () => {
    const el = montar(fila(1, { motivo: 'Corrección de nivel' }));
    expect(el.querySelector('.frase')?.textContent).toContain(
      'Ana Pérez cambió 2 datos de JUAN LÓPEZ GARCÍA',
    );
    expect(el.querySelector('.curp')?.textContent).toContain('LOGJ800101HMCPRN01');
    const cambios = [...el.querySelectorAll('.cambios li')].map((li) => li.textContent);
    expect(cambios).toEqual(['Nivel del cargo: 01-1 → 02-3', 'Dependencia: FINANZAS → SALUD']);
    expect(el.querySelector('.motivo')?.textContent).toContain('Corrección de nivel');
    expect(el.textContent).not.toContain('…');
  });

  it('un movimiento sin cambios ni servidor público solo lleva la frase', () => {
    const el = montar(fila(2, { frase: 'Ana Pérez inició sesión', sujeto: null, cambios: [] }));
    expect(el.querySelector('.frase')?.textContent).toContain('inició sesión');
    expect(el.querySelector('.curp')).toBeNull();
    expect(el.querySelector('.cambios')).toBeNull();
  });
});

describe('MovimientosUsuarios', () => {
  const servicio = { listar: vi.fn(), usuarios: vi.fn(), excel: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), errorHttp: vi.fn() };
  const usuarioActual = signal<{ roles: string[] } | null>({ roles: ['Administrador'] });

  const crear = (): any => {
    TestBed.overrideComponent(MovimientosUsuarios, { set: { template: '', imports: [] } });
    return TestBed.createComponent(MovimientosUsuarios).componentInstance;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    usuarioActual.set({ roles: ['Administrador'] });
    servicio.listar.mockReturnValue(of({ total: 0, filas: [] }));
    servicio.usuarios.mockReturnValue(of([{ id: 8, nombre: 'ANA PÉREZ' }]));
    TestBed.configureTestingModule({
      providers: [
        { provide: MovimientosUsuariosService, useValue: servicio },
        { provide: ToastService, useValue: toast },
        { provide: AuthService, useValue: { currentUser: usuarioActual } },
      ],
    });
  });

  it('al abrir carga la primera página y la lista de usuarios', () => {
    servicio.listar.mockReturnValue(of({ total: 25, filas: [fila(1), fila(2)] }));
    const c = crear();
    expect(servicio.listar).toHaveBeenCalledWith(
      expect.objectContaining({ inicio: 0, limite: 10, buscar: '' }),
    );
    expect(c.total()).toBe(25);
    expect(c.filas().length).toBe(2);
    expect(c.yaCargo()).toBe(true);
    expect(c.usuarios()).toEqual([{ id: 8, nombre: 'ANA PÉREZ' }]);
  });

  it('si falla muestra el error del servidor y permite reintentar', () => {
    const error = { status: 500 };
    servicio.listar.mockReturnValue(throwError(() => error));
    const c = crear();
    expect(c.conError()).toBe(true);
    expect(toast.errorHttp).toHaveBeenCalledWith(error, expect.any(String));
    servicio.listar.mockReturnValue(of({ total: 1, filas: [fila(1)] }));
    c.cargar();
    expect(c.conError()).toBe(false);
    expect(c.filas().length).toBe(1);
  });

  it('paginar y cambiar el tamaño consultan al servidor', () => {
    const c = crear();
    c.irAPagina(2);
    expect(servicio.listar).toHaveBeenLastCalledWith(expect.objectContaining({ inicio: 20 }));
    c.cambiarLimite(50);
    expect(c.pagina()).toBe(0);
    expect(servicio.listar).toHaveBeenLastCalledWith(
      expect.objectContaining({ inicio: 0, limite: 50 }),
    );
  });

  it('los filtros (periodo, acción, usuario) se mandan al servidor y regresan a la primera página', () => {
    const c = crear();
    c.irAPagina(3);
    c.cambiarRango({ inicio: '2026-11-01', fin: '2026-11-30' });
    c.cambiarAccion({ target: { value: 'accesos' } } as unknown as Event);
    c.cambiarUsuario({ target: { value: '8' } } as unknown as Event);
    expect(c.pagina()).toBe(0);
    expect(c.filtros()).toBe(3);
    expect(servicio.listar).toHaveBeenLastCalledWith(
      expect.objectContaining({
        inicio: 0,
        desde: '2026-11-01',
        hasta: '2026-11-30',
        accion: 'accesos',
        usuarioId: 8,
      }),
    );
  });

  it('el servidor público afectado espera a que termine de escribir', () => {
    vi.useFakeTimers();
    try {
      const c = crear();
      servicio.listar.mockClear();
      c.escribirServidor({ target: { value: ' LOGJ8001 ' } } as unknown as Event);
      expect(servicio.listar).not.toHaveBeenCalled();
      vi.advanceTimersByTime(400);
      expect(servicio.listar).toHaveBeenCalledWith(
        expect.objectContaining({ servidor: 'LOGJ8001' }),
      );
      expect(c.filtros()).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('la búsqueda espera a que termine de escribir', () => {
    vi.useFakeTimers();
    try {
      const c = crear();
      servicio.listar.mockClear();
      c.alEscribir({ target: { value: ' ana ' } } as unknown as Event);
      expect(servicio.listar).not.toHaveBeenCalled();
      vi.advanceTimersByTime(400);
      expect(servicio.listar).toHaveBeenCalledWith(expect.objectContaining({ buscar: 'ana' }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('limpiar filtros quita búsqueda y filtros, incluido el servidor público', () => {
    vi.useFakeTimers();
    try {
      const c = crear();
      c.cambiarAccion({ target: { value: 'altas' } } as unknown as Event);
      c.escribirServidor({ target: { value: 'ana' } } as unknown as Event);
      vi.advanceTimersByTime(400);
      c.limpiarFiltros();
      expect(c.filtros()).toBe(0);
      expect(c.hayFiltros()).toBe(false);
      expect(c.textoServidor()).toBe('');
      expect(servicio.listar).toHaveBeenLastCalledWith(
        expect.objectContaining({ accion: '', servidor: '' }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('una respuesta vieja no pisa a la más reciente', () => {
    const c = crear();
    let viejo: (v: unknown) => void = () => undefined;
    servicio.listar.mockReturnValueOnce({
      subscribe: (o: { next: (v: unknown) => void }) => {
        viejo = o.next;
      },
    });
    c.cargar();
    servicio.listar.mockReturnValue(of({ total: 1, filas: [fila(9)] }));
    c.cargar();
    viejo({ total: 99, filas: [fila(1)] });
    expect(c.total()).toBe(1);
  });

  describe('Excel', () => {
    it('exporta con los mismos filtros de la pantalla y descarga el archivo', () => {
      URL.createObjectURL = vi.fn(() => 'blob:prueba');
      URL.revokeObjectURL = vi.fn();
      let nombre = '';
      const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        nombre = this.download;
      });
      servicio.excel.mockReturnValue(of(new HttpResponse({ body: new Blob(['x']) })));
      const c = crear();
      c.cambiarAccion({ target: { value: 'documentos' } } as unknown as Event);
      c.cambiarRango({ inicio: '2026-11-01', fin: '2026-11-30' });
      c.exportar();
      expect(servicio.excel).toHaveBeenCalledWith(
        expect.objectContaining({
          accion: 'documentos',
          desde: '2026-11-01',
          hasta: '2026-11-30',
        }),
      );
      expect(clic).toHaveBeenCalled();
      expect(nombre).toBe('movimientos-de-usuarios.xlsx');
      expect(c.exportando()).toBe(false);
    });

    it('si falla avisa y deja volver a intentar', () => {
      const error = { status: 500 };
      servicio.excel.mockReturnValue(throwError(() => error));
      const c = crear();
      c.exportar();
      expect(toast.errorHttp).toHaveBeenCalledWith(error, expect.any(String));
      expect(c.exportando()).toBe(false);
    });
  });

  describe('Lugares', () => {
    it('solo el Administrador ve la sección', () => {
      expect(crear().esAdministrador()).toBe(true);
    });

    it.each([['Registro'], ['Consulta'], ['Estadistica'], ['Estadistica2']])(
      'el rol %s no la ve',
      (rol) => {
        usuarioActual.set({ roles: [rol] });
        expect(crear().esAdministrador()).toBe(false);
      },
    );

    it('sin sesión tampoco', () => {
      usuarioActual.set(null);
      expect(crear().esAdministrador()).toBe(false);
    });

    it('se abre y se cierra', () => {
      const c = crear();
      c.abrirLugares();
      expect(c.lugaresAbierto()).toBe(true);
      c.cerrarLugares();
      expect(c.lugaresAbierto()).toBe(false);
    });
  });
});
