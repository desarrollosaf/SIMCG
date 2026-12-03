'use strict';

// Catálogo de lugares de conexión (IP exacta o rango CIDR IPv4) para la pantalla
// «Movimientos de usuarios». La carga inicial la hace la aplicación al arrancar,
// a partir de AUDITORIA_IPS_SAF y AUDITORIA_IPS_CONTRALORIA del .env, solo si la tabla está vacía.
const TABLA = 'lugares_ip';
const INDICE = 'lugares_ip_ip_o_rango_index';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(TABLA, {
      id: {
        type: Sequelize.BIGINT.UNSIGNED,
        primaryKey: true,
        autoIncrement: true,
      },
      nombre: { type: Sequelize.STRING(100), allowNull: false },
      ip_o_rango: { type: Sequelize.STRING(45), allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: true },
      updated_at: { type: Sequelize.DATE, allowNull: true },
      deleted_at: { type: Sequelize.DATE, allowNull: true },
    });
    await queryInterface.addIndex(TABLA, ['ip_o_rango'], { name: INDICE });
  },

  async down(queryInterface) {
    await queryInterface.dropTable(TABLA);
  },
};
