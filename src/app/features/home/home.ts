import { Component, computed, inject } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';
import { BuscadorServidores } from './buscador-servidores/buscador-servidores';

function saludoDe(hora: number): string {
  if (hora >= 5 && hora < 12) return 'Buenos días';
  return hora >= 12 && hora < 19 ? 'Buenas tardes' : 'Buenas noches';
}

function conMayuscula(texto: string): string {
  return texto.charAt(0).toLocaleUpperCase('es-MX') + texto.slice(1);
}

/** Portada: saludo, fecha y buscador de servidores públicos. */
@Component({
  selector: 'app-home',
  standalone: true,
  imports: [BuscadorServidores],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  private readonly user = inject(AuthService).currentUser;
  private readonly ahora = new Date();

  protected readonly saludo = saludoDe(this.ahora.getHours());

  /** «Jueves 10 de diciembre de 2026». */
  protected readonly fecha = conMayuscula(
    new Intl.DateTimeFormat('es-MX', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
      .format(this.ahora)
      .replace(',', ''),
  );

  /** Primer nombre, con mayúscula inicial (en la base viene todo en mayúsculas). */
  protected readonly nombre = computed(() => {
    const [primero = ''] = (this.user()?.nombre ?? '').trim().split(/\s+/);
    return conMayuscula(primero.toLocaleLowerCase('es-MX'));
  });
}
