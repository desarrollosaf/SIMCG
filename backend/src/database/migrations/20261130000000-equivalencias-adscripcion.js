'use strict';

// Equivalencias confirmadas por el usuario entre lo que dice un archivo de carga
// (clave + nombre de dependencia, dirección o departamento) y el catálogo.
// La próxima carga con los mismos textos se resuelve sola.
// catalogo_id = 0 significa "sin dirección / sin departamento".
const TABLA = 'equivalencias_adscripcion';
const INDICE = 'equivalencias_adscripcion_llave_unique';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(TABLA, {
      id: {
        type: Sequelize.BIGINT.UNSIGNED,
        primaryKey: true,
        autoIncrement: true,
      },
      nivel: { type: Sequelize.STRING(20), allowNull: false },
      clave_archivo: {
        type: Sequelize.STRING(60),
        allowNull: false,
        defaultValue: '',
      },
      nombre_archivo: { type: Sequelize.STRING(191), allowNull: false },
      contexto: {
        type: Sequelize.STRING(191),
        allowNull: false,
        defaultValue: '',
      },
      catalogo_id: {
        type: Sequelize.BIGINT.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
      },
      created_at: { type: Sequelize.DATE, allowNull: true },
      updated_at: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex(
      TABLA,
      ['nivel', 'clave_archivo', 'nombre_archivo', 'contexto'],
      { name: INDICE, unique: true },
    );
  },

  async down(queryInterface) {
    await queryInterface.dropTable(TABLA);
  },
};
