import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ReportesService, ServidorSituacion } from '../../../core/services/reportes.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  filtrarServidores,
  ordenarServidores,
  ReportesSituacionServidor,
} from './situacion-servidor';

const servidor = (id: number, extra: Partial<ServidorSituacion> = {}): ServidorSituacion => ({
  id,
  nombre: 'Ana',
  primerApellido: 'Ruiz',
  segundoApellido: 'Gómez',
  curp: 'RUGA800101MMCXXX01',
  dependencia: 'Secretaría de Asuntos Parlamentarios',
  direccion: 'Dirección de Apoyo',
  departamento: 'Departamento de Enlace',
  ...extra,
});

describe('ReportesSituacionServidor', () => {
  const servicio = { servidoresSituacion: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), errorHttp: vi.fn() };

  const crear = (): any => {
    TestBed.overrideComponent(ReportesSituacionServidor, { set: { template: '', imports: [] } });
    return TestBed.createComponent(ReportesSituacionServidor).componentInstance;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    servicio.servidoresSituacion.mockReturnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        { provide: ReportesService, useValue: servicio },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  it('muestra el botón Ayuda y al abrirlo explica la página', () => {
    const fixture = TestBed.createComponent(ReportesSituacionServidor);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const boton = el.querySelector('.ayuda__boton') as HTMLButtonElement;
    expect(boton.textContent).toContain('Ayuda');
    boton.click();
    fixture.detectChanges();
    expect(el.querySelector('.ayuda__titulo')?.textContent).toContain(
      'Ayuda: consulta por servidor público',
    );
    expect(el.querySelector('.ayuda__panel')?.textContent).toContain(
      'Busca al servidor público por nombre, CURP, dependencia, dirección o departamento',
    );
  });

  it('carga la lista al abrir', () => {
    servicio.servidoresSituacion.mockReturnValue(of([servidor(1), servidor(2)]));
    const c = crear();
    expect(c.filas().length).toBe(2);
    expect(c.yaCargo()).toBe(true);
    expect(c.cargando()).toBe(false);
  });

  it('si falla muestra el error y permite reintentar', () => {
    const error = { status: 500 };
    servicio.servidoresSituacion.mockReturnValue(throwError(() => error));
    const c = crear();
    expect(c.conError()).toBe(true);
    expect(toast.errorHttp).toHaveBeenCalledWith(error, expect.any(String));
    servicio.servidoresSituacion.mockReturnValue(of([servidor(1)]));
    c.cargar();
    expect(c.conError()).toBe(false);
    expect(c.filas().length).toBe(1);
  });

  it('pagina de 10 en 10 y busca por palabras', () => {
    servicio.servidoresSituacion.mockReturnValue(
      of(
        Array.from({ length: 25 }, (_, i) =>
          servidor(i + 1, { nombre: `N${String(i).padStart(2, '0')}` }),
        ),
      ),
    );
    const c = crear();
    expect(c.tabla.total()).toBe(25);
    expect(c.tabla.filasPagina().length).toBe(10);
    c.tabla.pagina.set(2);
    expect(c.tabla.filasPagina().length).toBe(5);
    vi.useFakeTimers();
    c.tabla.alEscribir({ target: { value: 'n07 asuntos' } } as unknown as Event);
    vi.advanceTimersByTime(300);
    vi.useRealTimers();
    expect(c.tabla.total()).toBe(1);
    expect(c.tabla.pagina()).toBe(0);
  });

  it('las columnas son de dos niveles y solo «Servidor público» ordena', () => {
    const c = crear();
    expect(c.columnas.map((x: { headerName: string }) => x.headerName)).toEqual([
      'Servidor público',
      'Dependencia / dirección',
      'Situación (PDF)',
    ]);
    expect(
      c.columnas
        .filter((x: { sortable?: boolean }) => x.sortable)
        .map((x: { colId: string }) => x.colId),
    ).toEqual(['nombre']);
  });

  it('la dirección sin dato se muestra como «Sin registro»', () => {
    const c = crear();
    const dep = c.columnas.find((x: { colId: string }) => x.colId === 'dependencia');
    const sec = dep.cellRendererParams.secundario;
    expect(sec(servidor(1, { direccion: null, departamento: null }))).toBe('Sin registro');
    expect(sec(servidor(1))).toBe('Dirección de Apoyo · Departamento de Enlace');
  });

  it('abrir el PDF de un servidor muestra el modal con ese servidor', () => {
    const c = crear();
    const s = servidor(9);
    c.abrirPdf(s);
    expect(c.servidorPdf()).toBe(s);
  });

  it('en tarjetas móviles la dirección vacía dice Sin registro', () => {
    const c = crear();
    expect(c.detalleTarjeta(servidor(1, { direccion: null }))).toContain('Sin registro');
  });
});

describe('filtrarServidores / ordenarServidores', () => {
  const lista = [
    servidor(1, { nombre: 'Zoe', primerApellido: 'Alba', curp: 'ZZ' }),
    servidor(2, { nombre: 'Ángel', primerApellido: 'Núñez', curp: 'AA', direccion: null }),
  ];

  it('busca sin importar acentos ni mayúsculas, también en dirección y dependencia', () => {
    expect(filtrarServidores(lista, 'angel nunez').map((s) => s.id)).toEqual([2]);
    expect(filtrarServidores(lista, 'DIRECCION apoyo').map((s) => s.id)).toEqual([1]);
    expect(filtrarServidores(lista, 'ENLACE').map((s) => s.id)).toEqual([1, 2]);
    expect(filtrarServidores(lista, '  ')).toBe(lista);
  });

  it('ordena por nombre', () => {
    expect(
      ordenarServidores(lista, { clave: 'nombre', direccion: 'asc' }).map((s) => s.id),
    ).toEqual([2, 1]);
    expect(
      ordenarServidores(lista, { clave: 'nombre', direccion: 'desc' }).map((s) => s.id),
    ).toEqual([1, 2]);
    expect(ordenarServidores(lista, null)).toBe(lista);
  });
});
