import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Mayusculas } from './mayusculas';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, Mayusculas],
  template: `<input [formControl]="control" appMayusculas />`,
})
class Anfitrion {
  control = new FormControl('');
}

describe('Mayusculas', () => {
  it('pasa a mayúsculas el campo y el control', () => {
    const fixture = TestBed.createComponent(Anfitrion);
    fixture.detectChanges();
    const campo = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    campo.value = 'juan pérez';
    campo.dispatchEvent(new Event('input'));
    expect(campo.value).toBe('JUAN PÉREZ');
    expect(fixture.componentInstance.control.value).toBe('JUAN PÉREZ');
  });
});
