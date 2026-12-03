import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ReportesService, ServidorSituacion } from '../../../core/services/reportes.service';
import { ToastService } from '../../../core/services/toast.service';
import { PdfIndividualModal, nombreServidor } from './pdf-individual-modal';

const servidor: ServidorSituacion = {
  id: 7,
  nombre: 'Ana',
  primerApellido: 'Ruiz',
  segundoApellido: null,
  curp: 'X',
  dependencia: 'Dep',
  direccion: null,
  departamento: null,
};

describe('PdfIndividualModal', () => {
  const servicio = { pdfSituacionServidor: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), errorHttp: vi.fn() };

  const crear = (): any => {
    TestBed.overrideComponent(PdfIndividualModal, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(PdfIndividualModal);
    fixture.componentRef.setInput('servidor', servidor);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => 'blob:prueba');
    URL.revokeObjectURL = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: ReportesService, useValue: servicio },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  it('el nombre omite el apellido materno vacío', () => {
    expect(nombreServidor(servidor)).toBe('Ana Ruiz');
  });

  it('no genera con la documentación soporte vacía o en blanco', () => {
    const c = crear();
    c.guardar();
    c.form.patchValue({ observaciones: '   ' });
    c.guardar();
    expect(servicio.pdfSituacionServidor).not.toHaveBeenCalled();
    expect(c.invalido()).toBe(true);
  });

  it('manda el texto recortado, abre el PDF en pestaña nueva y cierra', () => {
    servicio.pdfSituacionServidor.mockReturnValue(of(new Blob(['%PDF'])));
    const abrir = vi.spyOn(window, 'open').mockReturnValue(null);
    const c = crear();
    const cerrado = vi.fn();
    c.cerrar.subscribe(cerrado);
    c.form.patchValue({ observaciones: '  Oficio 1  ' });
    c.guardar();
    expect(servicio.pdfSituacionServidor).toHaveBeenCalledWith(7, 'Oficio 1');
    expect(abrir).toHaveBeenCalledWith('blob:prueba', '_blank');
    expect(cerrado).toHaveBeenCalled();
  });

  it('si falla muestra el error y no cierra', () => {
    const error = { status: 404 };
    servicio.pdfSituacionServidor.mockReturnValue(throwError(() => error));
    const c = crear();
    const cerrado = vi.fn();
    c.cerrar.subscribe(cerrado);
    c.form.patchValue({ observaciones: 'S' });
    c.guardar();
    expect(toast.errorHttp).toHaveBeenCalledWith(error, expect.any(String));
    expect(cerrado).not.toHaveBeenCalled();
    expect(c.guardando()).toBe(false);
  });
});
