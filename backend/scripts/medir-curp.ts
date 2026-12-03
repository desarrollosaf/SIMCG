// Solo lectura: mide cuántas CURP de servidores públicos no concuerdan con sus nombres.
// Uso (dentro del contenedor): npx ts-node --transpile-only scripts/medir-curp.ts
import * as mysql from 'mysql2/promise';
import { validarCurpContraDatos } from '../src/common/curp-nombre';

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
  });
  const [rows] = await conn.query<any[]>(
    `SELECT id, curp, nombre, primer_apellido, segundo_apellido
       FROM servidores_publicos
      WHERE deleted_at IS NULL AND curp IS NOT NULL AND TRIM(curp) <> ''`,
  );
  await conn.end();

  let fallaIniciales = 0;
  let fallaSoloConsonantes = 0;
  const ejemplos: string[] = [];
  for (const r of rows) {
    const v = validarCurpContraDatos({
      curp: r.curp,
      nombre: r.nombre,
      primerApellido: r.primer_apellido,
      segundoApellido: r.segundo_apellido,
    });
    if (!v.okIniciales) fallaIniciales++;
    else if (!v.okConsonantes) fallaSoloConsonantes++;
    else continue;
    if (ejemplos.length < 30) {
      const completo = [r.nombre, r.primer_apellido, r.segundo_apellido]
        .filter(Boolean)
        .join(' ');
      ejemplos.push(
        `${r.curp} | ${completo} | esperado ${v.iniciales}...${v.consonantes}`,
      );
    }
  }
  console.log(`Total con CURP: ${rows.length}`);
  console.log(`Fallan pos 1-4: ${fallaIniciales}`);
  console.log(`Fallan solo pos 14-16: ${fallaSoloConsonantes}`);
  console.log('Ejemplos:');
  ejemplos.forEach((e) => console.log('  ' + e));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
