import type { Entity } from './home-assistant';

export const demoServers = ['binary_sensor.nas', 'binary_sensor.mini_pc', 'binary_sensor.copias', 'button.copias_wake'];

export const demoEntities: Entity[] = [
  { entity_id: 'binary_sensor.nas', state: 'on', attributes: { friendly_name: 'NAS principal' } },
  { entity_id: 'binary_sensor.mini_pc', state: 'on', attributes: { friendly_name: 'Mini PC' } },
  { entity_id: 'binary_sensor.copias', state: 'off', attributes: { friendly_name: 'Servidor de copias' } },
  { entity_id: 'button.copias_wake', state: '2026-10-12T20:20:00Z', attributes: { friendly_name: 'Encender servidor de copias' } },
  { entity_id: 'light.salon', state: 'on', attributes: { friendly_name: 'Luz del salón' } },
  { entity_id: 'switch.enchufe', state: 'on', attributes: { friendly_name: 'Enchufe del escritorio' } },
  { entity_id: 'light.habitacion', state: 'off', attributes: { friendly_name: 'Luz del dormitorio' } },
  { entity_id: 'sensor.temperatura', state: '22.4', attributes: { friendly_name: 'Temperatura interior', unit_of_measurement: '°C' } },
];
